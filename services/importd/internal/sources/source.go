// Package sources reads export files from other analytics tools and turns each line into an Event in
// LogBeam's terms. A reader never touches storage; the importer decides what is kept.
package sources

import (
	"errors"
	"regexp"
	"strings"
	"time"
)

// Event is one imported page view or custom event, already normalized.
type Event struct {
	// Key identifies the occurrence in the source (its event id, or a digest of the line), so importing
	// the same file twice stores each event once.
	Key       string
	TS        time.Time
	Type      string // "pageview" or "event"
	Name      string // "page_view" for page views
	Host      string
	Path      string
	UTM       map[string]string
	Referrer  string
	Country   string
	Device    string
	Browser   string
	OS        string
	VisitorID string
	SessionID string
	UserID    string
	Props     map[string]any
}

// Reader yields events. Next returns (event, true, nil) for a kept line, (zero, false, nil) for a line
// that has no LogBeam meaning (skipped and counted), and io.EOF at the end. Any other error stops the import.
type Reader interface {
	Next() (Event, bool, error)
}

// ErrFormat means the file is not what the chosen source exports; its message says what was expected.
type ErrFormat struct{ Msg string }

func (e *ErrFormat) Error() string { return e.Msg }

// IsFormat reports whether err is a file-format problem the person can fix by choosing another file.
func IsFormat(err error) bool {
	var f *ErrFormat
	return errors.As(err, &f)
}

var nameRE = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9._:-]{0,99}$`)
var badNameChars = regexp.MustCompile(`[^A-Za-z0-9._:-]+`)

// EventName turns a source's event name into one LogBeam accepts (packages/shared EVENT_NAME_RE):
// "Signed up!" becomes "Signed_up". Returns "" when nothing usable is left.
func EventName(raw string) string {
	s := strings.Trim(badNameChars.ReplaceAllString(strings.TrimSpace(raw), "_"), "_")
	if s == "" {
		return ""
	}
	if c := s[0]; !((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z')) {
		s = "e_" + s
	}
	if len(s) > 100 {
		s = s[:100]
	}
	if !nameRE.MatchString(s) || s == "page_view" || s == "identify" {
		return ""
	}
	return s
}

// Props keeps scalar properties within the collector's limits (packages/shared LIMITS): at most 100 keys,
// keys up to 128 characters, strings up to 1024. Nested values and the source's own "$" keys are dropped.
func Props(in map[string]any, skip func(key string) bool) map[string]any {
	out := map[string]any{}
	for k, v := range in {
		if len(out) == 100 {
			break
		}
		if k == "" || len(k) > 128 || (skip != nil && skip(k)) {
			continue
		}
		switch x := v.(type) {
		case string:
			if len(x) <= 1024 {
				out[k] = x
			}
		case float64, bool, int, int64:
			out[k] = x
		}
	}
	return out
}

var timeLayouts = []string{
	time.RFC3339Nano,
	"2006-01-02 15:04:05.999999999Z07:00",
	"2006-01-02 15:04:05.999999999Z07",
	"2006-01-02 15:04:05.999999999-07",
	"2006-01-02T15:04:05.999999999",
	"2006-01-02 15:04:05.999999999",
}

// ParseTime accepts ISO 8601 and the forms Postgres and ClickHouse print. A time without a zone is UTC.
func ParseTime(s string) (time.Time, bool) {
	s = strings.TrimSpace(s)
	for _, l := range timeLayouts {
		if t, err := time.Parse(l, s); err == nil {
			return t.UTC(), true
		}
	}
	return time.Time{}, false
}
