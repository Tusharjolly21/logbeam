package event

import (
	"encoding/json"
	"os"
	"reflect"
	"strings"
	"testing"
)

func valid() Event {
	return Event{
		EventID: "e1", SiteID: "s1", TS: "2026-12-08T10:15:30.123Z", Type: "pageview", Name: "page_view",
		Host: "example.com", Path: "/pricing", UTM: map[string]string{"source": "x"}, Country: "IN", Region: "Maharashtra", City: "Mumbai",
		VisitorID: "v1", Props: json.RawMessage(`{ "plan" : "pro" }`),
	}
}

func TestToRowConvertsTimeAndProps(t *testing.T) {
	r, err := valid().ToRow()
	if err != nil {
		t.Fatal(err)
	}
	if r.TS != "2026-12-08 10:15:30.123" {
		t.Errorf("ts = %q", r.TS)
	}
	if r.Props != `{"plan":"pro"}` {
		t.Errorf("props = %q", r.Props)
	}
	if r.UTM["source"] != "x" || r.Path != "/pricing" || r.Region != "Maharashtra" || r.City != "Mumbai" {
		t.Errorf("fields not copied: %+v", r)
	}
}

func TestToRowNormalizesZoneAndDefaults(t *testing.T) {
	e := valid()
	e.TS = "2026-12-08T15:45:30+05:30"
	e.Props = nil
	e.UTM = nil
	r, err := e.ToRow()
	if err != nil {
		t.Fatal(err)
	}
	if r.TS != "2026-12-08 10:15:30.000" || r.Props != "{}" || r.UTM == nil {
		t.Errorf("got ts %q props %q utm %v", r.TS, r.Props, r.UTM)
	}
	e.Props = json.RawMessage("null")
	if r, _ := e.ToRow(); r.Props != "{}" {
		t.Errorf("null props = %q", r.Props)
	}
}

func TestToRowRejectsBadEvents(t *testing.T) {
	cases := map[string]func(*Event){
		"no event id":    func(e *Event) { e.EventID = "" },
		"long event id":  func(e *Event) { e.EventID = strings.Repeat("x", 129) },
		"no site":        func(e *Event) { e.SiteID = "" },
		"unknown type":   func(e *Event) { e.Type = "click" },
		"bad time":       func(e *Event) { e.TS = "yesterday" },
		"long path":      func(e *Event) { e.Path = strings.Repeat("/", 2049) },
		"long user":      func(e *Event) { e.UserID = strings.Repeat("u", 2049) },
		"long city":      func(e *Event) { e.City = strings.Repeat("c", 2049) },
		"array props":    func(e *Event) { e.Props = json.RawMessage(`[1]`) },
		"broken props":   func(e *Event) { e.Props = json.RawMessage(`{"a":`) },
		"oversize props": func(e *Event) { e.Props = json.RawMessage(`{"a":"` + strings.Repeat("x", 70000) + `"}`) },
	}
	for name, mutate := range cases {
		e := valid()
		mutate(&e)
		if _, err := e.ToRow(); err == nil {
			t.Errorf("%s: want an error", name)
		}
	}
}

func TestEveryStoredTypeIsAccepted(t *testing.T) {
	for _, ty := range []string{"pageview", "event", "identify", "purchase", "refund", "vitals", "scroll", "problem"} {
		e := valid()
		e.Type = ty
		if _, err := e.ToRow(); err != nil {
			t.Errorf("%s: %v", ty, err)
		}
	}
}

// The collector (TypeScript) and ingestd (Go) share these fixtures: the collector's toClickHouseRow turns
// testdata/queued-row.json into testdata/clickhouse-row.json (apps/collector/src/clickhouse.test.ts), and
// so must ToRow, so both paths write identical rows.
func TestSameRowAsTheCollector(t *testing.T) {
	queued, err := os.ReadFile("testdata/queued-row.json")
	if err != nil {
		t.Fatal(err)
	}
	want, err := os.ReadFile("testdata/clickhouse-row.json")
	if err != nil {
		t.Fatal(err)
	}
	var e Event
	if err := json.Unmarshal(queued, &e); err != nil {
		t.Fatal(err)
	}
	r, err := e.ToRow()
	if err != nil {
		t.Fatal(err)
	}
	var got, expected map[string]any
	b, _ := json.Marshal(r)
	_ = json.Unmarshal(b, &got)
	_ = json.Unmarshal(want, &expected)
	if !reflect.DeepEqual(got, expected) {
		t.Errorf("row differs from the collector's:\n got %s\nwant %s", b, want)
	}
}
