// Package ingest is the HTTP side of crawler tracking: a site's server reports requests it
// served, LogBeam keeps the ones made by known AI crawlers.
package ingest

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/Tusharjolly21/logbeam/services/crawlerd/internal/crawlers"
)

const (
	maxBodyBytes   = 1 << 20 // 1 MiB
	maxBatch       = 500
	maxPathLength  = 2048
	maxAge         = 7 * 24 * time.Hour
	maxFutureSkew  = 5 * time.Minute
	retryAfterSecs = "30"
)

// KeyPrefix starts every crawler key, so secret scanners can recognise a leaked one.
const KeyPrefix = "lb_crawl_"

var keyRE = regexp.MustCompile(`^lb_crawl_[A-Za-z0-9_-]{43}$`)

// ErrUnknownKey means no site has this key. Any other error from a KeyVerifier is treated as
// a temporary failure, so the caller retries instead of dropping data.
var ErrUnknownKey = errors.New("unknown crawler key")

// Site is what a key belongs to.
type Site struct {
	ID string
	// Domain is the site's domain without "www". Requests for any other host are ignored.
	Domain string
}

// KeyVerifier finds the site for a secret key.
type KeyVerifier interface {
	SiteForKey(ctx context.Context, key string) (Site, error)
}

// Row is one stored crawler request. Its JSON form is the ClickHouse JSONEachRow row.
type Row struct {
	EventID  string `json:"event_id"`
	SiteID   string `json:"site_id"`
	TS       string `json:"ts"` // "2006-01-02 15:04:05.000" UTC
	Host     string `json:"host"`
	Path     string `json:"path"`
	Provider string `json:"provider"`
	Crawler  string `json:"crawler"`
	Purpose  string `json:"purpose"`
	Status   uint16 `json:"status"`
}

// Sink stores rows. It must be safe for concurrent use and return an error when the rows were not stored.
type Sink interface {
	Insert(ctx context.Context, rows []Row) error
}

// Handler serves POST /v1/crawlers.
type Handler struct {
	Keys KeyVerifier
	Sink Sink
	Now  func() time.Time
}

type request struct {
	URL       string `json:"url"`
	UserAgent string `json:"user_agent"`
	Status    int    `json:"status"`
	TS        string `json:"ts"`
}

type body struct {
	Requests []request `json:"requests"`
}

type response struct {
	Accepted int `json:"accepted"`
	Ignored  int `json:"ignored"`
}

func (h *Handler) now() time.Time {
	if h.Now != nil {
		return h.Now()
	}
	return time.Now()
}

func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", http.MethodPost)
		writeError(w, http.StatusMethodNotAllowed, "Use POST.")
		return
	}
	key := bearer(r.Header.Get("Authorization"))
	if !keyRE.MatchString(key) {
		w.Header().Set("WWW-Authenticate", "Bearer")
		writeError(w, http.StatusUnauthorized, "Missing or invalid crawler key. Send it as 'Authorization: Bearer lb_crawl_...'.")
		return
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxBodyBytes))
	if err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			writeError(w, http.StatusRequestEntityTooLarge, "Body is larger than 1 MiB.")
			return
		}
		writeError(w, http.StatusBadRequest, "Could not read the body.")
		return
	}
	var b body
	if err := json.Unmarshal(raw, &b); err != nil {
		writeError(w, http.StatusBadRequest, "Body must be JSON: {\"requests\":[{\"url\":...,\"user_agent\":...}]}.")
		return
	}
	if len(b.Requests) == 0 || len(b.Requests) > maxBatch {
		writeError(w, http.StatusBadRequest, fmt.Sprintf("Send between 1 and %d requests per call.", maxBatch))
		return
	}

	// Most reports hold no AI crawler (sites send everything that looks like a bot). Those are answered without
	// looking the key up, so they never wake the database.
	if !anyCrawler(b.Requests) {
		writeJSON(w, http.StatusAccepted, response{Ignored: len(b.Requests)})
		return
	}
	site, err := h.Keys.SiteForKey(r.Context(), key)
	switch {
	case errors.Is(err, ErrUnknownKey):
		w.Header().Set("WWW-Authenticate", "Bearer")
		writeError(w, http.StatusUnauthorized, "Unknown or revoked crawler key.")
		return
	case err != nil:
		temporary(w)
		return
	}

	now := h.now()
	rows := make([]Row, 0, len(b.Requests))
	for _, q := range b.Requests {
		if row, ok := toRow(site, q, now); ok {
			rows = append(rows, row)
		}
	}
	if len(rows) > 0 {
		if err := h.Sink.Insert(r.Context(), rows); err != nil {
			temporary(w)
			return
		}
	}
	writeJSON(w, http.StatusAccepted, response{Accepted: len(rows), Ignored: len(b.Requests) - len(rows)})
}

// anyCrawler reports whether a known AI crawler made at least one of the requests.
func anyCrawler(requests []request) bool {
	for _, q := range requests {
		if _, ok := crawlers.Classify(q.UserAgent); ok {
			return true
		}
	}
	return false
}

// toRow keeps a request only when a known AI crawler made it, for this site's own host, at a sensible time.
func toRow(site Site, q request, now time.Time) (Row, bool) {
	cr, ok := crawlers.Classify(q.UserAgent)
	if !ok {
		return Row{}, false
	}
	host, path, ok := hostAndPath(q.URL)
	if !ok || !sameSite(host, site.Domain) {
		return Row{}, false
	}
	ts := now
	if q.TS != "" {
		parsed, err := time.Parse(time.RFC3339, q.TS)
		if err != nil {
			return Row{}, false
		}
		ts = parsed
	}
	if ts.Before(now.Add(-maxAge)) || ts.After(now.Add(maxFutureSkew)) {
		return Row{}, false
	}
	ts = ts.UTC()
	status := 0
	if q.Status >= 100 && q.Status <= 599 {
		status = q.Status
	}
	return Row{
		EventID:  eventID(site.ID, ts, host, path, q.UserAgent),
		SiteID:   site.ID,
		TS:       ts.Format("2006-01-02 15:04:05.000"),
		Host:     host,
		Path:     path,
		Provider: cr.Provider,
		Crawler:  cr.Name,
		Purpose:  string(cr.Purpose),
		Status:   uint16(status),
	}, true
}

// hostAndPath reduces a URL to a lower-case host and a path. Query strings and fragments are dropped
// because they can carry personal data and never decide which page was read.
func hostAndPath(raw string) (host, path string, ok bool) {
	u, err := url.Parse(raw)
	if err != nil || u.Hostname() == "" {
		return "", "", false
	}
	path = u.EscapedPath()
	if path == "" {
		path = "/"
	}
	if len(path) > maxPathLength {
		path = path[:maxPathLength]
	}
	return strings.ToLower(u.Hostname()), path, true
}

// sameSite accepts the site's domain and its www form, matching how the collector treats allowed origins.
func sameSite(host, domain string) bool {
	d := strings.ToLower(domain)
	return host == d || host == "www."+d
}

// eventID makes retries idempotent: the same request reported twice has the same id.
func eventID(siteID string, ts time.Time, host, path, ua string) string {
	sum := sha256.Sum256([]byte(siteID + "\x00" + strconv.FormatInt(ts.UnixMilli(), 10) + "\x00" + host + "\x00" + path + "\x00" + ua))
	return hex.EncodeToString(sum[:16])
}

func bearer(header string) string {
	const p = "Bearer "
	if len(header) > len(p) && strings.EqualFold(header[:len(p)], p) {
		return strings.TrimSpace(header[len(p):])
	}
	return ""
}

func temporary(w http.ResponseWriter) {
	w.Header().Set("Retry-After", retryAfterSecs)
	writeError(w, http.StatusServiceUnavailable, "Temporarily unavailable. Retry shortly.")
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
