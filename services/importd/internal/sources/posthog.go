package sources

import (
	"bufio"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"strings"

	"github.com/Tusharjolly21/logbeam/services/importd/internal/normalize"
)

// PostHog's events export (S3 batch export or file download export, JSON Lines): one object per line with
// uuid, event, distinct_id, person_id, properties and timestamp. properties is an object, or a JSON string
// in some exports; both are read.
type posthogLine struct {
	UUID       string          `json:"uuid"`
	Event      string          `json:"event"`
	DistinctID string          `json:"distinct_id"`
	PersonID   string          `json:"person_id"`
	Properties json.RawMessage `json:"properties"`
	Timestamp  string          `json:"timestamp"`
}

type posthog struct {
	s      *bufio.Scanner
	seen   bool
	sawAny bool
}

// maxLine is the longest JSON line read. PostHog events with large property bags stay well under it.
const maxLine = 4 << 20

// NewPostHog reads PostHog's events export in JSON Lines.
func NewPostHog(r io.Reader) (Reader, error) {
	s := bufio.NewScanner(r)
	s.Buffer(make([]byte, 64<<10), maxLine)
	return &posthog{s: s}, nil
}

func (p *posthog) Next() (Event, bool, error) {
	for {
		if !p.s.Scan() {
			if err := p.s.Err(); err != nil {
				if errors.Is(err, bufio.ErrTooLong) {
					return Event{}, false, &ErrFormat{Msg: "a line in the file is longer than 4 MB; is this a PostHog JSON Lines export?"}
				}
				return Event{}, false, err
			}
			if !p.sawAny {
				return Event{}, false, &ErrFormat{Msg: "the file has no PostHog events. Export events as JSON Lines (not Parquet or CSV)"}
			}
			return Event{}, false, io.EOF
		}
		line := strings.TrimSpace(p.s.Text())
		if line == "" && !p.seen {
			continue // before the first event; bounded by MaxUnpackedBytes
		}
		if line == "" {
			// Counted as a skipped line, so a file of endless blank lines meets the import's row cap.
			return Event{}, false, nil
		}
		var l posthogLine
		if err := json.Unmarshal([]byte(line), &l); err != nil || l.Event == "" {
			if !p.seen {
				return Event{}, false, &ErrFormat{Msg: "this does not look like a PostHog events export: each line should be a JSON object with event, distinct_id and timestamp"}
			}
			return Event{}, false, nil
		}
		p.seen, p.sawAny = true, true
		return p.convert(l, line)
	}
}

func (p *posthog) convert(l posthogLine, line string) (Event, bool, error) {
	ts, ok := ParseTime(l.Timestamp)
	if !ok {
		return Event{}, false, nil
	}
	props := map[string]any{}
	if len(l.Properties) > 0 {
		raw := l.Properties
		var asString string
		if json.Unmarshal(raw, &asString) == nil {
			raw = json.RawMessage(asString)
		}
		_ = json.Unmarshal(raw, &props)
	}
	str := func(k string) string {
		if v, ok := props[k].(string); ok {
			return strings.TrimSpace(v)
		}
		return ""
	}
	ev := Event{TS: ts}
	switch {
	case l.Event == "$pageview":
		ev.Type, ev.Name = "pageview", "page_view"
	case strings.HasPrefix(l.Event, "$"):
		// $autocapture, $pageleave, $identify, $feature_flag_called and other PostHog internals.
		return Event{}, false, nil
	default:
		ev.Type, ev.Name = "event", EventName(l.Event)
		if ev.Name == "" {
			return Event{}, false, nil
		}
		ev.Props = Props(props, func(k string) bool { return strings.HasPrefix(k, "$") || strings.HasPrefix(k, "utm_") || k == "token" })
	}
	page, ok := normalize.PageFromURL(str("$current_url"))
	if !ok {
		if ev.Type == "pageview" {
			return Event{}, false, nil
		}
		page = normalize.Page{UTM: map[string]string{}}
	}
	for _, k := range []string{"utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"} {
		if v := str(k); v != "" && page.UTM[k] == "" {
			page.UTM[k] = v
		}
	}
	ev.Host, ev.Path, ev.UTM = page.Host, page.Path, page.UTM
	ref := str("$referring_domain")
	if ref == "" {
		ref = str("$referrer")
	}
	ev.Referrer = normalize.ReferrerHost(ref, page.Host)
	ev.Country = normalize.Country(str("$geoip_country_code"))
	ev.Device = normalize.Device(str("$device_type"))
	ev.Browser = normalize.Browser(str("$browser"))
	ev.OS = normalize.OS(str("$os"))
	person := l.PersonID
	if person == "" {
		person = l.DistinctID
	}
	if person == "" {
		return Event{}, false, nil
	}
	ev.VisitorID = "posthog:" + person
	ev.SessionID = str("$session_id")
	ev.Key = l.UUID
	if ev.Key == "" {
		sum := sha256.Sum256([]byte(line))
		ev.Key = "line:" + hex.EncodeToString(sum[:16])
	}
	return ev, true, nil
}
