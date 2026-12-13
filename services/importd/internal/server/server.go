// Package server is importd's HTTP side: the browser uploads an export file for an import the web app
// created, with the upload token the web app signed.
package server

import (
	"bufio"
	"compress/gzip"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"path"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/Tusharjolly21/logbeam/services/importd/internal/daily"
	"github.com/Tusharjolly21/logbeam/services/importd/internal/importer"
	"github.com/Tusharjolly21/logbeam/services/importd/internal/sources"
	"github.com/Tusharjolly21/logbeam/services/importd/internal/store"
	"github.com/Tusharjolly21/logbeam/services/importd/internal/token"
)

// Jobs is the import bookkeeping (Postgres in production).
type Jobs interface {
	Claim(ctx context.Context, importID, siteID, fileName string) (store.Claimed, error)
	SetCutoff(ctx context.Context, importID string, cutoff time.Time) error
	Finish(ctx context.Context, importID string, c importer.Counts, errMsg string) error
	importer.Progress
}

// Events is where rows go and where the site's own data starts (ClickHouse in production).
type Events interface {
	importer.Sink
	Cutoff(ctx context.Context, siteID string) (time.Time, error)
}

// Handler serves POST /v1/imports/{id}.
// DefaultMaxBytes is 95 MiB: Cloudflare refuses request bodies over 100 MB on the Workers Paid plan,
// so a larger cap could never be reached there. A gzip file of this size holds far more events.
const DefaultMaxBytes int64 = 95 << 20

type Handler struct {
	Secret []byte
	Jobs   Jobs
	Events Events
	// Daily stores daily totals from aggregate exports (Plausible). Nil turns those imports off.
	Daily daily.Sink
	// Origins may call from a browser (the dashboard's address, e.g. https://logbeam.io).
	Origins []string
	// MaxBytes caps the upload as sent (compressed or not). Default DefaultMaxBytes.
	MaxBytes int64
	Options  importer.Options
	Now      func() time.Time
}

func (h *Handler) now() time.Time {
	if h.Now != nil {
		return h.Now()
	}
	return time.Now()
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func (h *Handler) cors(w http.ResponseWriter, r *http.Request) bool {
	origin := r.Header.Get("Origin")
	for _, o := range h.Origins {
		if origin == o {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-File-Name")
			w.Header().Set("Access-Control-Max-Age", "600")
			w.Header().Add("Vary", "Origin")
			return true
		}
	}
	return origin == ""
}

// Result is the answer to an upload, and what the page shows when it finishes.
type Result struct {
	Status   string `json:"status"`
	Error    string `json:"error,omitempty"`
	Read     int64  `json:"rows_read"`
	Imported int64  `json:"rows_imported"`
	Skipped  int64  `json:"rows_skipped"`
	Overlap  int64  `json:"rows_overlap"`
}

func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	allowed := h.cors(w, r)
	if r.Method == http.MethodOptions {
		if !allowed {
			w.WriteHeader(http.StatusForbidden)
			return
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", "POST")
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method_not_allowed"})
		return
	}
	id := path.Base(r.URL.Path)
	tok := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
	if tok == "" {
		tok = r.URL.Query().Get("token")
	}
	claims, err := token.Verify(h.Secret, tok, h.now())
	if err != nil || claims.ImportID != id {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid_token"})
		return
	}

	ctx := r.Context()
	fileName := sanitizeName(r.Header.Get("X-File-Name"))
	job, err := h.Jobs.Claim(ctx, claims.ImportID, claims.SiteID, fileName)
	switch {
	case errors.Is(err, store.ErrNotWaiting):
		writeJSON(w, http.StatusConflict, map[string]string{"error": "import_not_waiting"})
		return
	case errors.Is(err, store.ErrBusy):
		writeJSON(w, http.StatusConflict, map[string]string{"error": "import_running"})
		return
	case err != nil:
		log.Printf("importd: claim %s: %v", claims.ImportID, err)
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "unavailable"})
		return
	}

	// From here the import is ours: whatever happens, it ends as done or failed. Bookkeeping uses a context
	// that outlives a dropped connection.
	bg, cancel := context.WithTimeout(context.WithoutCancel(ctx), 30*time.Second)
	defer cancel()
	finish := func(status int, c importer.Counts, msg string) {
		if err := h.Jobs.Finish(bg, claims.ImportID, c, msg); err != nil {
			log.Printf("importd: finish %s: %v", claims.ImportID, err)
		}
		res := Result{Status: "done", Error: msg, Read: c.Read, Imported: c.Imported, Skipped: c.Skipped, Overlap: c.Overlap}
		if msg != "" {
			res.Status = "failed"
		}
		writeJSON(w, status, res)
	}

	maxBytes := h.MaxBytes
	if maxBytes <= 0 {
		maxBytes = DefaultMaxBytes
	}
	upload := http.MaxBytesReader(w, r.Body, maxBytes)
	if job.Source == "plausible" {
		counts, err := h.importDaily(ctx, claims, job, upload)
		if err != nil {
			if !sources.IsFormat(err) && !tooLarge(err) {
				log.Printf("importd: import %s: %v", claims.ImportID, err)
			}
			finish(statusFor(err), counts, userMessage(err))
			return
		}
		finish(http.StatusOK, counts, "")
		return
	}

	cutoff, err := h.Events.Cutoff(ctx, claims.SiteID)
	if err != nil {
		log.Printf("importd: cutoff %s: %v", claims.SiteID, err)
		finish(http.StatusServiceUnavailable, importer.Counts{}, "We couldn't reach the analytics database. Nothing was imported. Please try again.")
		return
	}
	if err := h.Jobs.SetCutoff(ctx, claims.ImportID, cutoff); err != nil {
		log.Printf("importd: set cutoff %s: %v", claims.ImportID, err)
	}

	body, err := maybeGunzip(upload)
	if err != nil {
		finish(http.StatusUnprocessableEntity, importer.Counts{}, "The file looks compressed but could not be opened. Upload the .csv, .jsonl or .gz file as exported.")
		return
	}
	reader, err := readerFor(job, body)
	if err != nil {
		finish(statusFor(err), importer.Counts{}, userMessage(err))
		return
	}
	counts, err := importer.Run(ctx, importer.Job{ImportID: claims.ImportID, SiteID: claims.SiteID, Source: job.Source, Cutoff: cutoff}, reader, h.Events, h.Jobs, h.Options)
	if err != nil {
		if !sources.IsFormat(err) && !tooLarge(err) {
			log.Printf("importd: import %s: %v", claims.ImportID, err)
		}
		finish(statusFor(err), counts, userMessage(err))
		return
	}
	finish(http.StatusOK, counts, "")
}

// importDaily reads an aggregate export. A ZIP needs random access, so the upload is first written to a
// temporary file (at most MaxBytes), which is removed when the import ends.
func (h *Handler) importDaily(ctx context.Context, claims token.Claims, job store.Claimed, body io.Reader) (importer.Counts, error) {
	if h.Daily == nil {
		return importer.Counts{}, &sources.ErrFormat{Msg: "this server does not take Plausible imports yet"}
	}
	f, err := os.CreateTemp("", "importd-*.zip")
	if err != nil {
		return importer.Counts{}, err
	}
	defer os.Remove(f.Name())
	defer f.Close()
	size, err := io.Copy(f, body)
	if err != nil {
		return importer.Counts{}, err
	}
	reader, err := sources.NewPlausible(f, size, job.SiteHost)
	if err != nil {
		return importer.Counts{}, err
	}
	return daily.Run(ctx, daily.Job{ImportID: claims.ImportID, SiteID: claims.SiteID, TimeZone: job.TimeZone}, reader, h.Daily, h.Jobs, h.Options)
}

func readerFor(job store.Claimed, body io.Reader) (sources.Reader, error) {
	switch job.Source {
	case "umami":
		return sources.NewUmami(body, job.SiteHost)
	case "posthog":
		return sources.NewPostHog(body)
	default:
		return nil, &sources.ErrFormat{Msg: "This import source is not supported."}
	}
}

// maybeGunzip opens .gz uploads (Umami Cloud sends its export gzip-compressed) and passes others through.
// What it unpacks is capped at sources.MaxUnpackedBytes, so a small upload can't unpack without end.
func maybeGunzip(r io.Reader) (io.Reader, error) {
	return maybeGunzipCapped(r, sources.MaxUnpackedBytes)
}

func maybeGunzipCapped(r io.Reader, max int64) (io.Reader, error) {
	br := bufio.NewReaderSize(r, 64<<10)
	magic, err := br.Peek(2)
	if err == nil && magic[0] == 0x1f && magic[1] == 0x8b {
		zr, err := gzip.NewReader(br)
		if err != nil {
			return nil, err
		}
		return sources.CapUnpacked(zr, max), nil
	}
	return br, nil
}

// tooLarge is every way an import can be bigger than one import allows.
func tooLarge(err error) bool {
	var tooBig *http.MaxBytesError
	return errors.Is(err, importer.ErrTooLarge) || errors.Is(err, sources.ErrUnpackedTooLarge) || errors.As(err, &tooBig)
}

func statusFor(err error) int {
	switch {
	case sources.IsFormat(err):
		return http.StatusUnprocessableEntity
	case tooLarge(err):
		return http.StatusRequestEntityTooLarge
	default:
		return http.StatusInternalServerError
	}
}

// userMessage is what the import page shows. It never includes internal details.
func userMessage(err error) string {
	switch {
	case sources.IsFormat(err):
		msg := err.Error()
		msg = strings.ToUpper(msg[:1]) + msg[1:]
		if !strings.HasSuffix(msg, ".") && !strings.HasSuffix(msg, "?") {
			msg += "."
		}
		return msg
	case tooLarge(err):
		return "The file is larger than one import allows. Split it by date range and import the parts one by one."
	case errors.Is(err, context.Canceled), errors.Is(err, io.ErrUnexpectedEOF):
		return "The upload stopped before the whole file arrived. Undo this import, then upload the file again."
	default:
		return "Something went wrong while storing the events. Undo this import, then try again."
	}
}

// sanitizeName keeps the base name of the uploaded file for the import list. The page sends it
// percent-encoded, because header values cannot carry most non-ASCII characters.
func sanitizeName(s string) string {
	if decoded, err := url.PathUnescape(s); err == nil {
		s = decoded
	}
	s = path.Base(strings.ReplaceAll(strings.TrimSpace(s), "\\", "/"))
	if s == "." || s == "/" {
		return ""
	}
	s = strings.ToValidUTF8(s, "")
	s = strings.Map(func(r rune) rune {
		if r < 0x20 || r == 0x7f {
			return -1
		}
		return r
	}, s)
	for len(s) > 200 {
		_, size := utf8.DecodeLastRuneInString(s)
		s = s[:len(s)-size]
	}
	return s
}
