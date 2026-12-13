package sources

import (
	"errors"
	"io"
	"reflect"
	"strings"
	"testing"
	"time"
)

func drain(t *testing.T, r Reader) (kept []Event, skipped int) {
	t.Helper()
	for {
		ev, ok, err := r.Next()
		if errors.Is(err, io.EOF) {
			return
		}
		if err != nil {
			t.Fatalf("Next: %v", err)
		}
		if ok {
			kept = append(kept, ev)
		} else {
			skipped++
		}
	}
}

const umamiCSV = "\ufeffevent_id,website_id,session_id,visit_id,created_at,hostname,url_path,url_query,referrer_domain,utm_source,event_type,event_name,browser,os,device,country,distinct_id\n" +
	"e1,w,s1,v1,2026-11-02 10:15:00.123456+00,example.com,/pricing,utm_campaign=bf&token=x,www.google.com,,1,,chrome,Mac OS,laptop,de,\n" +
	"e2,w,s1,v1,2026-11-02T10:16:00Z,example.com,/signup,,,newsletter,2,Signed up!,chrome,Mac OS,laptop,de,user-7\n" +
	"e3,w,s1,v1,2026-11-02 10:17:00,example.com,/,,,,5,,chrome,Mac OS,laptop,de,\n" +
	"e4,w,,v1,2026-11-02 10:18:00,example.com,/,,,,1,,chrome,Mac OS,laptop,de,\n" +
	"e5,w,s2,v2,not a time,example.com,/,,,,1,,,,,,\n" +
	"e6,w,s2,v2,2026-11-02 11:00:00,,/about,,example.com,,1,,ios,iOS,mobile,US,\n"

func TestUmami(t *testing.T) {
	r, err := NewUmami(strings.NewReader(umamiCSV), "Example.com")
	if err != nil {
		t.Fatal(err)
	}
	kept, skipped := drain(t, r)
	if len(kept) != 3 || skipped != 3 {
		t.Fatalf("kept %d skipped %d", len(kept), skipped)
	}
	want := Event{
		Key: "e1", TS: time.Date(2026, 11, 2, 10, 15, 0, 123456000, time.UTC), Type: "pageview", Name: "page_view",
		Host: "example.com", Path: "/pricing", UTM: map[string]string{"utm_campaign": "bf"}, Referrer: "www.google.com",
		Country: "DE", Device: "desktop", Browser: "Chrome", OS: "macOS", VisitorID: "umami:s1", SessionID: "v1",
	}
	if !reflect.DeepEqual(kept[0], want) {
		t.Fatalf("got  %+v\nwant %+v", kept[0], want)
	}
	if e := kept[1]; e.Type != "event" || e.Name != "Signed_up" || e.UserID != "user-7" || e.UTM["utm_source"] != "newsletter" {
		t.Fatalf("custom event: %+v", e)
	}
	if e := kept[2]; e.Host != "example.com" || e.Referrer != "" || e.Browser != "Safari" || e.Device != "mobile" {
		t.Fatalf("fallback host and self-referral: %+v", e)
	}
}

func TestUmamiRejectsOtherFiles(t *testing.T) {
	for _, in := range []string{"", "x,y\n1,2\n", "date,visitors,pageviews\n2026-01-01,1,2\n"} {
		if _, err := NewUmami(strings.NewReader(in), "a.com"); !IsFormat(err) {
			t.Errorf("%q: got %v", in, err)
		}
	}
}

func TestUmamiKeysLinesWithoutEventID(t *testing.T) {
	in := "session_id,created_at,url_path,event_type\ns,2026-11-02 10:00:00,/,1\ns,2026-11-02 10:00:00,/,1\ns,2026-11-02 10:00:01,/,1\n"
	r, _ := NewUmami(strings.NewReader(in), "a.com")
	kept, _ := drain(t, r)
	if kept[0].Key != kept[1].Key || kept[0].Key == kept[2].Key || !strings.HasPrefix(kept[0].Key, "line:") {
		t.Fatalf("keys: %s %s %s", kept[0].Key, kept[1].Key, kept[2].Key)
	}
}

const posthogJSONL = `{"uuid":"u1","event":"$pageview","distinct_id":"d1","person_id":"p1","timestamp":"2026-11-03T08:00:00.000000Z","properties":{"$current_url":"https://example.com/docs?utm_source=x&session=secret","$referring_domain":"$direct","$browser":"Chrome","$os":"Mac OS X","$device_type":"Desktop","$geoip_country_code":"GB","$session_id":"sess1"}}
{"uuid":"u2","event":"signed up","distinct_id":"d1","timestamp":"2026-11-03T08:01:00Z","properties":"{\"$current_url\":\"https://example.com/signup\",\"plan\":\"pro\",\"seats\":3,\"nested\":{\"a\":1},\"$lib\":\"web\",\"utm_medium\":\"email\"}"}
{"uuid":"u3","event":"$autocapture","distinct_id":"d1","timestamp":"2026-11-03T08:02:00Z","properties":{}}

{"uuid":"u4","event":"$pageview","distinct_id":"d2","timestamp":"2026-11-03T08:03:00Z","properties":{}}
not json
`

func TestPostHog(t *testing.T) {
	r, _ := NewPostHog(strings.NewReader(posthogJSONL))
	kept, skipped := drain(t, r)
	// The blank line counts as a skipped line too, so a file of blank lines meets the row cap.
	if len(kept) != 2 || skipped != 4 {
		t.Fatalf("kept %d skipped %d", len(kept), skipped)
	}
	pv := kept[0]
	if pv.Key != "u1" || pv.Type != "pageview" || pv.Host != "example.com" || pv.Path != "/docs" || pv.UTM["utm_source"] != "x" ||
		pv.Referrer != "" || pv.Browser != "Chrome" || pv.OS != "macOS" || pv.Device != "desktop" || pv.Country != "GB" ||
		pv.VisitorID != "posthog:p1" || pv.SessionID != "sess1" {
		t.Fatalf("pageview: %+v", pv)
	}
	ev := kept[1]
	if ev.Name != "signed_up" || ev.VisitorID != "posthog:d1" || ev.UTM["utm_medium"] != "email" ||
		!reflect.DeepEqual(ev.Props, map[string]any{"plan": "pro", "seats": float64(3)}) {
		t.Fatalf("custom event: %+v", ev)
	}
}

func TestPostHogRejectsOtherFiles(t *testing.T) {
	for _, in := range []string{"", "a,b,c\n1,2,3\n", "\n\n"} {
		r, _ := NewPostHog(strings.NewReader(in))
		if _, _, err := r.Next(); !IsFormat(err) {
			t.Errorf("%q: got %v", in, err)
		}
	}
}

func TestEventName(t *testing.T) {
	cases := map[string]string{"Signed up!": "Signed_up", "checkout.started": "checkout.started", "1-click": "e_1-click", "page_view": "", "   ": "", "日本": ""}
	for in, want := range cases {
		if got := EventName(in); got != want {
			t.Errorf("EventName(%q) = %q, want %q", in, got, want)
		}
	}
	if got := EventName(strings.Repeat("a", 150)); len(got) != 100 {
		t.Errorf("long name kept %d chars", len(got))
	}
}

func TestParseTime(t *testing.T) {
	for _, s := range []string{"2026-11-02T10:00:00Z", "2026-11-02T12:00:00+02:00", "2026-11-02 10:00:00+00", "2026-11-02 10:00:00.5", "2026-11-02T10:00:00"} {
		if got, ok := ParseTime(s); !ok || got.Hour() != 10 {
			t.Errorf("ParseTime(%q) = %v %v", s, got, ok)
		}
	}
	if _, ok := ParseTime("02/11/2026"); ok {
		t.Error("accepted a US date")
	}
}
