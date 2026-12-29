package ingest

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

var testKey = KeyPrefix + strings.Repeat("a", 43)
var fixedNow = time.Date(2026, 12, 5, 10, 0, 0, 0, time.UTC)

type fakeKeys struct {
	site Site
	err  error
}

func (f fakeKeys) SiteForKey(_ context.Context, key string) (Site, error) {
	if f.err != nil {
		return Site{}, f.err
	}
	if key != testKey {
		return Site{}, ErrUnknownKey
	}
	return f.site, nil
}

type fakeSink struct {
	mu   sync.Mutex
	rows []Row
	err  error
}

func (f *fakeSink) Insert(_ context.Context, rows []Row) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.err != nil {
		return f.err
	}
	f.rows = append(f.rows, rows...)
	return nil
}

func newHandler(keys fakeKeys, sink *fakeSink) *Handler {
	return &Handler{Keys: keys, Sink: sink, Now: func() time.Time { return fixedNow }}
}

var site = Site{ID: "site_1", Domain: "example.com"}

func post(h http.Handler, auth, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/v1/crawlers", strings.NewReader(body))
	if auth != "" {
		req.Header.Set("Authorization", auth)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

const gptUA = "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot"
const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"

func TestStoresOnlyKnownCrawlersForTheSite(t *testing.T) {
	sink := &fakeSink{}
	h := newHandler(fakeKeys{site: site}, sink)
	rec := post(h, "Bearer "+testKey, `{"requests":[
		{"url":"https://example.com/pricing?utm_source=x#top","user_agent":"`+gptUA+`","status":200},
		{"url":"https://www.example.com/","user_agent":"ClaudeBot/1.0"},
		{"url":"https://example.com/blog","user_agent":"`+chrome+`"},
		{"url":"https://other.com/","user_agent":"GPTBot/1.2"}
	]}`)
	if rec.Code != http.StatusAccepted {
		t.Fatalf("status = %d, body %s", rec.Code, rec.Body)
	}
	if got := strings.TrimSpace(rec.Body.String()); got != `{"accepted":2,"ignored":2}` {
		t.Fatalf("body = %s", got)
	}
	if len(sink.rows) != 2 {
		t.Fatalf("stored %d rows", len(sink.rows))
	}
	r := sink.rows[0]
	if r.SiteID != "site_1" || r.Host != "example.com" || r.Path != "/pricing" || r.Provider != "OpenAI" || r.Crawler != "GPTBot" || r.Purpose != "training" || r.Status != 200 {
		t.Fatalf("row = %+v", r)
	}
	if r.TS != "2026-12-05 10:00:00.000" {
		t.Fatalf("ts = %q", r.TS)
	}
	if sink.rows[1].Host != "www.example.com" || sink.rows[1].Path != "/" || sink.rows[1].Status != 0 {
		t.Fatalf("row 2 = %+v", sink.rows[1])
	}
}

func TestRetriesAreIdempotent(t *testing.T) {
	sink := &fakeSink{}
	h := newHandler(fakeKeys{site: site}, sink)
	body := `{"requests":[{"url":"https://example.com/docs","user_agent":"GPTBot/1.2","ts":"2026-12-05T09:59:00Z"}]}`
	post(h, "Bearer "+testKey, body)
	post(h, "Bearer "+testKey, body)
	if len(sink.rows) != 2 || sink.rows[0].EventID != sink.rows[1].EventID {
		t.Fatalf("event ids differ: %+v", sink.rows)
	}
	other := `{"requests":[{"url":"https://example.com/docs","user_agent":"GPTBot/1.2","ts":"2026-12-05T09:59:01Z"}]}`
	post(h, "Bearer "+testKey, other)
	if sink.rows[2].EventID == sink.rows[0].EventID {
		t.Fatal("a different time must be a different event")
	}
}

func TestTimestampWindow(t *testing.T) {
	cases := map[string]bool{
		"2026-12-05T09:00:00Z":       true,
		"2026-11-28T10:00:01Z":       true,
		"2026-11-28T09:59:59Z":       false, // older than 7 days
		"2026-12-05T10:04:00Z":       true,
		"2026-12-05T10:06:00Z":       false, // in the future
		"2026-12-05T15:30:00+05:30Z": false, // not RFC 3339
		"2026-12-05T15:30:00+05:30":  true,  // same instant as 10:00 UTC
		"yesterday":                  false,
	}
	for ts, want := range cases {
		sink := &fakeSink{}
		h := newHandler(fakeKeys{site: site}, sink)
		post(h, "Bearer "+testKey, `{"requests":[{"url":"https://example.com/","user_agent":"GPTBot/1.2","ts":"`+ts+`"}]}`)
		if got := len(sink.rows) == 1; got != want {
			t.Errorf("ts %q stored = %v, want %v", ts, got, want)
		}
	}
}

func TestAuth(t *testing.T) {
	h := newHandler(fakeKeys{site: site}, &fakeSink{})
	valid := `{"requests":[{"url":"https://example.com/","user_agent":"GPTBot/1.2"}]}`
	for name, auth := range map[string]string{
		"missing":       "",
		"wrong scheme":  "Basic abc",
		"malformed key": "Bearer lb_crawl_short",
		"public key":    "Bearer lb_live_" + strings.Repeat("a", 43),
	} {
		if rec := post(h, auth, valid); rec.Code != http.StatusUnauthorized {
			t.Errorf("%s: status %d", name, rec.Code)
		}
	}
	unknown := "Bearer " + KeyPrefix + strings.Repeat("b", 43)
	rec := post(h, unknown, valid)
	if rec.Code != http.StatusUnauthorized || rec.Header().Get("WWW-Authenticate") != "Bearer" {
		t.Errorf("unknown key: %d %v", rec.Code, rec.Header())
	}
}

func TestBadRequests(t *testing.T) {
	h := newHandler(fakeKeys{site: site}, &fakeSink{})
	auth := "Bearer " + testKey
	if rec := post(h, auth, `not json`); rec.Code != http.StatusBadRequest {
		t.Errorf("bad json: %d", rec.Code)
	}
	if rec := post(h, auth, `{"requests":[]}`); rec.Code != http.StatusBadRequest {
		t.Errorf("empty: %d", rec.Code)
	}
	many := `{"requests":[` + strings.TrimSuffix(strings.Repeat(`{"url":"https://example.com/","user_agent":"GPTBot"},`, maxBatch+1), ",") + `]}`
	if rec := post(h, auth, many); rec.Code != http.StatusBadRequest {
		t.Errorf("too many: %d", rec.Code)
	}
	big := `{"requests":[{"url":"https://example.com/` + strings.Repeat("a", maxBodyBytes) + `","user_agent":"GPTBot"}]}`
	if rec := post(h, auth, big); rec.Code != http.StatusRequestEntityTooLarge {
		t.Errorf("too large: %d", rec.Code)
	}
	get := httptest.NewRecorder()
	h.ServeHTTP(get, httptest.NewRequest(http.MethodGet, "/v1/crawlers", nil))
	if get.Code != http.StatusMethodNotAllowed || get.Header().Get("Allow") != "POST" {
		t.Errorf("get: %d", get.Code)
	}
}

func TestTemporaryFailuresAskForARetry(t *testing.T) {
	body := `{"requests":[{"url":"https://example.com/","user_agent":"GPTBot/1.2"}]}`
	rec := post(newHandler(fakeKeys{err: errors.New("db down")}, &fakeSink{}), "Bearer "+testKey, body)
	if rec.Code != http.StatusServiceUnavailable || rec.Header().Get("Retry-After") == "" {
		t.Errorf("lookup failure: %d %v", rec.Code, rec.Header())
	}
	rec = post(newHandler(fakeKeys{site: site}, &fakeSink{err: errors.New("clickhouse down")}), "Bearer "+testKey, body)
	if rec.Code != http.StatusServiceUnavailable || rec.Header().Get("Retry-After") == "" {
		t.Errorf("insert failure: %d %v", rec.Code, rec.Header())
	}
}

func TestNothingToStoreSkipsTheInsert(t *testing.T) {
	sink := &fakeSink{err: errors.New("must not be called")}
	rec := post(newHandler(fakeKeys{site: site}, sink), "Bearer "+testKey, `{"requests":[{"url":"https://example.com/","user_agent":"`+chrome+`"}]}`)
	if rec.Code != http.StatusAccepted || !strings.Contains(rec.Body.String(), `"accepted":0`) {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
}

func TestStatusOutOfRangeIsStoredAsUnknown(t *testing.T) {
	sink := &fakeSink{}
	post(newHandler(fakeKeys{site: site}, sink), "Bearer "+testKey, `{"requests":[{"url":"https://example.com/","user_agent":"GPTBot","status":99999}]}`)
	if len(sink.rows) != 1 || sink.rows[0].Status != 0 {
		t.Fatalf("%+v", sink.rows)
	}
}

func TestReportsWithoutAnAICrawlerNeverLookUpTheKey(t *testing.T) {
	keys := fakeKeys{err: errors.New("must not be asked")}
	sink := &fakeSink{err: errors.New("must not be called")}
	body := `{"requests":[{"url":"https://example.com/","user_agent":"Mozilla/5.0 (compatible; bingbot/2.0)"},{"url":"https://example.com/a","user_agent":"AhrefsBot/7.0"}]}`
	rec := post(newHandler(keys, sink), "Bearer "+testKey, body)
	if got := strings.TrimSpace(rec.Body.String()); rec.Code != http.StatusAccepted || got != `{"accepted":0,"ignored":2}` {
		t.Fatalf("%d %s", rec.Code, got)
	}
	// One AI crawler in the batch is enough to need the site.
	mixed := strings.Replace(body, "AhrefsBot/7.0", "GPTBot/1.2", 1)
	if rec := post(newHandler(keys, sink), "Bearer "+testKey, mixed); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("mixed batch: %d", rec.Code)
	}
}
