package sources

import (
	"crypto/sha256"
	"encoding/csv"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"strings"

	"github.com/Tusharjolly21/logbeam/services/importd/internal/normalize"
)

// UmamiColumns are the website_event and session columns of Umami's database that the importer reads,
// by name, in any order. The export query in the services/importd README produces exactly these.
var UmamiColumns = []string{
	"event_id", "session_id", "visit_id", "created_at", "hostname", "url_path", "url_query", "referrer_domain",
	"utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "event_type", "event_name",
	"browser", "os", "device", "country", "distinct_id",
}

var umamiRequired = []string{"session_id", "created_at", "url_path", "event_type"}

// Umami event_type values (src/lib/constants.ts EVENT_TYPE). Link, pixel and performance events have no
// LogBeam meaning and are skipped.
const (
	umamiPageView    = "1"
	umamiCustomEvent = "2"
)

type umami struct {
	r        *csv.Reader
	col      map[string]int
	siteHost string
}

// NewUmami reads a CSV of Umami events with a header row. siteHost fills rows without a hostname.
func NewUmami(r io.Reader, siteHost string) (Reader, error) {
	cr := csv.NewReader(r)
	cr.ReuseRecord = true
	cr.FieldsPerRecord = -1
	header, err := cr.Read()
	var pe *csv.ParseError
	if errors.Is(err, io.EOF) || errors.As(err, &pe) {
		return nil, &ErrFormat{Msg: "the file is empty or not a CSV file"}
	}
	if err != nil {
		return nil, err // the upload itself failed; not the file's fault
	}
	col := map[string]int{}
	for i, h := range header {
		col[strings.ToLower(strings.TrimSpace(strings.TrimPrefix(h, "\ufeff")))] = i
	}
	var missing []string
	for _, c := range umamiRequired {
		if _, ok := col[c]; !ok {
			missing = append(missing, c)
		}
	}
	if len(missing) > 0 {
		return nil, &ErrFormat{Msg: fmt.Sprintf("this does not look like an Umami events export: missing columns %s", strings.Join(missing, ", "))}
	}
	return &umami{r: cr, col: col, siteHost: strings.ToLower(siteHost)}, nil
}

func (u *umami) Next() (Event, bool, error) {
	rec, err := u.r.Read()
	if errors.Is(err, io.EOF) {
		return Event{}, false, io.EOF
	}
	if err != nil {
		var pe *csv.ParseError
		if errors.As(err, &pe) {
			return Event{}, false, nil // one broken line is skipped, not fatal
		}
		return Event{}, false, err
	}
	get := func(name string) string {
		if i, ok := u.col[name]; ok && i < len(rec) {
			return strings.TrimSpace(rec[i])
		}
		return ""
	}
	ts, ok := ParseTime(get("created_at"))
	session := get("session_id")
	if !ok || session == "" {
		return Event{}, false, nil
	}
	ev := Event{TS: ts}
	switch get("event_type") {
	case umamiPageView:
		ev.Type, ev.Name = "pageview", "page_view"
	case umamiCustomEvent:
		ev.Type, ev.Name = "event", EventName(get("event_name"))
		if ev.Name == "" {
			return Event{}, false, nil
		}
	default:
		return Event{}, false, nil
	}
	host := get("hostname")
	if host == "" {
		host = u.siteHost
	}
	page := normalize.PageFromParts(host, get("url_path"), get("url_query"))
	for _, k := range []string{"utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"} {
		if v := get(k); v != "" {
			page.UTM[k] = v
		}
	}
	ev.Host, ev.Path, ev.UTM = page.Host, page.Path, page.UTM
	ev.Referrer = normalize.ReferrerHost(get("referrer_domain"), page.Host)
	ev.Country = normalize.Country(get("country"))
	ev.Device = normalize.Device(get("device"))
	ev.Browser = normalize.Browser(get("browser"))
	ev.OS = normalize.OS(get("os"))
	ev.VisitorID = "umami:" + session
	ev.SessionID = get("visit_id")
	ev.UserID = get("distinct_id")
	ev.Key = get("event_id")
	if ev.Key == "" {
		sum := sha256.Sum256([]byte(strings.Join(rec, "\x1f")))
		ev.Key = "line:" + hex.EncodeToString(sum[:16])
	}
	return ev, true, nil
}
