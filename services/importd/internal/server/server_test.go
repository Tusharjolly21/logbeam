package server

import (
	"archive/zip"
	"bytes"
	"compress/gzip"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/Tusharjolly21/logbeam/services/importd/internal/daily"
	"github.com/Tusharjolly21/logbeam/services/importd/internal/importer"
	"github.com/Tusharjolly21/logbeam/services/importd/internal/sources"
	"github.com/Tusharjolly21/logbeam/services/importd/internal/store"
	"github.com/Tusharjolly21/logbeam/services/importd/internal/token"
)

var secret = []byte("test-secret")
var now = time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)

type fakeJobs struct {
	source   string
	timeZone string
	claimErr error
	claimed  []string
	cutoff   time.Time
	finished []string
	final    importer.Counts
}

func (f *fakeJobs) Claim(_ context.Context, id, site, name string) (store.Claimed, error) {
	if f.claimErr != nil {
		return store.Claimed{}, f.claimErr
	}
	f.claimed = append(f.claimed, id+"|"+site+"|"+name)
	return store.Claimed{Source: f.source, SiteHost: "example.com", TimeZone: f.timeZone}, nil
}
func (f *fakeJobs) SetCutoff(_ context.Context, _ string, c time.Time) error {
	f.cutoff = c
	return nil
}
func (f *fakeJobs) Report(context.Context, string, importer.Counts) error { return nil }
func (f *fakeJobs) Finish(_ context.Context, _ string, c importer.Counts, msg string) error {
	f.final = c
	f.finished = append(f.finished, msg)
	return nil
}

type fakeEvents struct {
	rows      []importer.Row
	cutoff    time.Time
	cutoffErr error
}

func (f *fakeEvents) Insert(_ context.Context, rows []importer.Row) error {
	f.rows = append(f.rows, rows...)
	return nil
}
func (f *fakeEvents) Cutoff(context.Context, string) (time.Time, error) { return f.cutoff, f.cutoffErr }

const csv = "event_id,session_id,created_at,url_path,event_type\n" +
	"e1,s1,2026-11-01 10:00:00,/a,1\n" +
	"e2,s1,2026-11-20 10:00:00,/b,1\n" +
	"e3,s1,2026-11-21 10:00:00,/c,5\n"

func setup(source string) (*Handler, *fakeJobs, *fakeEvents) {
	jobs, events := &fakeJobs{source: source}, &fakeEvents{cutoff: time.Date(2026, 11, 15, 0, 0, 0, 0, time.UTC)}
	return &Handler{Secret: secret, Jobs: jobs, Events: events, Origins: []string{"https://logbeam.io"}, Now: func() time.Time { return now }}, jobs, events
}

func upload(h http.Handler, id string, body []byte, tok string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/v1/imports/"+id, bytes.NewReader(body))
	req.Header.Set("Authorization", "Bearer "+tok)
	req.Header.Set("X-File-Name", "../../umami\x00 export.csv")
	req.Header.Set("Origin", "https://logbeam.io")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func tok(id, site string) string {
	return token.Make(secret, token.Claims{ImportID: id, SiteID: site, Expires: now.Add(time.Hour)})
}

func result(t *testing.T, rec *httptest.ResponseRecorder) Result {
	t.Helper()
	var r Result
	if err := json.Unmarshal(rec.Body.Bytes(), &r); err != nil {
		t.Fatalf("body %q: %v", rec.Body.String(), err)
	}
	return r
}

func TestUploadImportsUpToTheSitesOwnData(t *testing.T) {
	h, jobs, events := setup("umami")
	rec := upload(h, "imp_1", []byte(csv), tok("imp_1", "s1"))
	if rec.Code != 200 {
		t.Fatalf("status %d %s", rec.Code, rec.Body)
	}
	if got := result(t, rec); got != (Result{Status: "done", Read: 3, Imported: 1, Skipped: 1, Overlap: 1}) {
		t.Fatalf("result %+v", got)
	}
	if len(events.rows) != 1 || events.rows[0].Path != "/a" || events.rows[0].ImportID != "imp_1" || events.rows[0].Host != "example.com" {
		t.Fatalf("rows %+v", events.rows)
	}
	if jobs.claimed[0] != "imp_1|s1|umami export.csv" || !jobs.cutoff.Equal(events.cutoff) || jobs.finished[0] != "" {
		t.Fatalf("jobs %+v", jobs)
	}
	if rec.Header().Get("Access-Control-Allow-Origin") != "https://logbeam.io" {
		t.Fatal("missing CORS header")
	}
}

func TestUploadOpensGzip(t *testing.T) {
	var gz bytes.Buffer
	w := gzip.NewWriter(&gz)
	w.Write([]byte(csv))
	w.Close()
	h, _, events := setup("umami")
	if rec := upload(h, "imp_1", gz.Bytes(), tok("imp_1", "s1")); rec.Code != 200 || len(events.rows) != 1 {
		t.Fatalf("status %d rows %d", rec.Code, len(events.rows))
	}
}

func TestGzipUnpacksOnlyUpToTheCap(t *testing.T) {
	// 1 MB of zeros compresses to about 1 KB: a small upload that unpacks far past its size.
	var gz bytes.Buffer
	w := gzip.NewWriter(&gz)
	w.Write(make([]byte, 1<<20))
	w.Close()
	r, err := maybeGunzipCapped(bytes.NewReader(gz.Bytes()), 64<<10)
	if err != nil {
		t.Fatal(err)
	}
	_, err = io.Copy(io.Discard, r)
	if !errors.Is(err, sources.ErrUnpackedTooLarge) {
		t.Fatalf("got %v", err)
	}
	if statusFor(err) != http.StatusRequestEntityTooLarge || !strings.Contains(userMessage(err), "larger than one import allows") {
		t.Fatalf("status %d message %q", statusFor(err), userMessage(err))
	}
	plain, _ := maybeGunzipCapped(strings.NewReader("a,b\n"), 1)
	if got, _ := io.ReadAll(plain); string(got) != "a,b\n" {
		t.Fatalf("plain files pass through: %q", got)
	}
}

func TestUploadRefusals(t *testing.T) {
	h, jobs, _ := setup("umami")
	if rec := upload(h, "imp_1", []byte(csv), tok("imp_2", "s1")); rec.Code != 401 {
		t.Fatalf("token for another import: %d", rec.Code)
	}
	if rec := upload(h, "imp_1", []byte(csv), "nope"); rec.Code != 401 {
		t.Fatalf("bad token: %d", rec.Code)
	}
	jobs.claimErr = store.ErrNotWaiting
	if rec := upload(h, "imp_1", []byte(csv), tok("imp_1", "s1")); rec.Code != 409 {
		t.Fatalf("already uploaded: %d", rec.Code)
	}
	jobs.claimErr = store.ErrBusy
	if rec := upload(h, "imp_1", []byte(csv), tok("imp_1", "s1")); rec.Code != 409 || !strings.Contains(rec.Body.String(), "import_running") {
		t.Fatalf("busy: %d", rec.Code)
	}
	if len(jobs.finished) != 0 {
		t.Fatal("an unclaimed import must not be finished")
	}
}

func TestUploadFailuresEndTheImport(t *testing.T) {
	h, jobs, _ := setup("umami")
	rec := upload(h, "imp_1", []byte("date,visitors\n2026-01-01,4\n"), tok("imp_1", "s1"))
	if rec.Code != 422 || !strings.HasPrefix(result(t, rec).Error, "This does not look like an Umami events export") {
		t.Fatalf("wrong file: %d %s", rec.Code, rec.Body)
	}
	if !strings.HasSuffix(jobs.finished[0], ".") {
		t.Fatalf("message %q", jobs.finished[0])
	}

	h, jobs, events := setup("posthog")
	events.cutoffErr = errors.New("down")
	if rec := upload(h, "imp_1", []byte(csv), tok("imp_1", "s1")); rec.Code != 503 || jobs.finished[0] == "" {
		t.Fatalf("clickhouse down: %d %v", rec.Code, jobs.finished)
	}

	h, _, _ = setup("umami")
	h.MaxBytes = 10
	if rec := upload(h, "imp_1", []byte(csv), tok("imp_1", "s1")); rec.Code != 413 {
		t.Fatalf("too big: %d %s", rec.Code, rec.Body)
	}
}

func TestPreflight(t *testing.T) {
	h, _, _ := setup("umami")
	for origin, want := range map[string]int{"https://logbeam.io": 204, "https://evil.example": 403} {
		req := httptest.NewRequest(http.MethodOptions, "/v1/imports/imp_1", nil)
		req.Header.Set("Origin", origin)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Errorf("%s: %d", origin, rec.Code)
		}
	}
}

func TestSanitizeName(t *testing.T) {
	for in, want := range map[string]string{
		"events.csv":                      "events.csv",
		"caf%C3%A9-export.csv.gz":         "café-export.csv.gz",
		"..%2F..%2Fetc%2Fpasswd":          "passwd",
		`C:\Users\me\umami.csv`:           "umami.csv",
		"bad%zzname.csv":                  "bad%zzname.csv",
		"line%0Abreak.csv":                "linebreak.csv",
		"":                                "",
		strings.Repeat("é", 150) + ".csv": strings.Repeat("é", 100),
	} {
		if got := sanitizeName(in); got != want {
			t.Errorf("sanitizeName(%q) = %q, want %q", in, got, want)
		}
	}
}

type fakeDaily struct {
	rows    []daily.Row
	covered map[string]bool
	tz      string
}

func (f *fakeDaily) InsertDaily(_ context.Context, rows []daily.Row) error {
	f.rows = append(f.rows, rows...)
	return nil
}
func (f *fakeDaily) CoveredDays(_ context.Context, _, tz, _, _ string) (map[string]bool, error) {
	f.tz = tz
	return f.covered, nil
}

func plausibleExport(t *testing.T) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, _ := zw.Create("imported_visitors_20261101_20261102.csv")
	w.Write([]byte("date,visitors,pageviews,bounces,visits,visit_duration\n2026-11-01,5,9,2,6,120\n2026-11-02,3,3,3,3,0\n"))
	w, _ = zw.Create("imported_pages_20261101_20261102.csv")
	w.Write([]byte("date,hostname,page,visits,visitors,pageviews\n2026-11-01,example.com,/a,1,1,1\n"))
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func TestPlausibleUploadStoresDailyTotals(t *testing.T) {
	h, jobs, events := setup("plausible")
	jobs.timeZone = "Europe/Berlin"
	totals := &fakeDaily{covered: map[string]bool{"2026-11-02": true}}
	h.Daily = totals
	rec := upload(h, "imp_1", plausibleExport(t), tok("imp_1", "s1"))
	if rec.Code != 200 {
		t.Fatalf("status %d %s", rec.Code, rec.Body)
	}
	if got := result(t, rec); got != (Result{Status: "done", Read: 3, Imported: 1, Overlap: 1}) {
		t.Fatalf("result %+v", got)
	}
	if len(totals.rows) != 2 || totals.rows[0].Dimension != "total" || totals.rows[1].Key != "/a" || totals.tz != "Europe/Berlin" {
		t.Fatalf("rows %+v tz %q", totals.rows, totals.tz)
	}
	if len(events.rows) != 0 || !jobs.cutoff.IsZero() || jobs.finished[0] != "" {
		t.Fatalf("events %v jobs %+v", events.rows, jobs)
	}
}

func TestPlausibleUploadExplainsWrongFiles(t *testing.T) {
	h, jobs, _ := setup("plausible")
	h.Daily = &fakeDaily{}
	rec := upload(h, "imp_1", []byte(csv), tok("imp_1", "s1"))
	if rec.Code != http.StatusUnprocessableEntity || !strings.HasPrefix(result(t, rec).Error, "The file is not a ZIP file") || jobs.finished[0] == "" {
		t.Fatalf("status %d %s", rec.Code, rec.Body)
	}

	h, _, _ = setup("plausible") // no daily store configured
	rec = upload(h, "imp_1", plausibleExport(t), tok("imp_1", "s1"))
	if rec.Code != http.StatusUnprocessableEntity || !strings.Contains(result(t, rec).Error, "Plausible imports") {
		t.Fatalf("status %d %s", rec.Code, rec.Body)
	}
}
