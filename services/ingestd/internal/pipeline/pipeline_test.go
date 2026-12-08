package pipeline

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"testing"

	"github.com/Tusharjolly21/logbeam/services/ingestd/internal/clickhouse"
	"github.com/Tusharjolly21/logbeam/services/ingestd/internal/event"
)

// fakeSink stores rows, refuses any batch holding a row whose path is "/poison", and fails every call while down.
type fakeSink struct {
	down   bool
	calls  int
	stored []string
}

func (f *fakeSink) Insert(_ context.Context, rows []event.Row) error {
	f.calls++
	if f.down {
		return &clickhouse.InsertError{Detail: "connection refused"}
	}
	for _, r := range rows {
		if r.Path == "/poison" {
			return &clickhouse.InsertError{Status: 400, Detail: "Cannot parse input"}
		}
	}
	for _, r := range rows {
		f.stored = append(f.stored, r.EventID)
	}
	return nil
}

func row(id, path string) json.RawMessage {
	return json.RawMessage(fmt.Sprintf(`{"event_id":%q,"site_id":"s1","ts":"2026-12-08T10:00:00Z","type":"pageview","path":%q,"props":{}}`, id, path))
}

func msg(id string, rows ...json.RawMessage) Message { return Message{ID: id, Rows: rows} }

func statuses(vs []Verdict) string {
	var b strings.Builder
	for _, v := range vs {
		b.WriteString(v.ID + "=" + string(v.Status) + " ")
	}
	return strings.TrimSpace(b.String())
}

func TestAllGoodMessagesGoInOneInsert(t *testing.T) {
	sink := &fakeSink{}
	out := Process(context.Background(), sink, []Message{msg("m1", row("a", "/"), row("b", "/x")), msg("m2", row("c", "/y"))})
	if got := statuses(out); got != "m1=ok m2=ok" {
		t.Fatal(got)
	}
	if sink.calls != 1 || len(sink.stored) != 3 || out[0].Rows != 2 || out[1].Rows != 1 {
		t.Errorf("calls %d stored %v verdicts %+v", sink.calls, sink.stored, out)
	}
}

func TestInvalidMessagesAreRejectedWithoutAWrite(t *testing.T) {
	sink := &fakeSink{}
	bad := json.RawMessage(`{"event_id":"x","site_id":"s1","ts":"nope","type":"pageview"}`)
	notAnEvent := json.RawMessage(`{"event_id":42}`)
	out := Process(context.Background(), sink, []Message{msg("m1", row("a", "/")), msg("m2", row("b", "/"), bad), msg("m3", notAnEvent)})
	if got := statuses(out); got != "m1=ok m2=reject m3=reject" {
		t.Fatal(got)
	}
	if !strings.Contains(out[1].Error, "row 1") || !strings.Contains(out[2].Error, "not an event") {
		t.Errorf("errors: %q / %q", out[1].Error, out[2].Error)
	}
	if strings.Join(sink.stored, ",") != "a" {
		t.Errorf("stored %v", sink.stored)
	}
}

func TestRefusedBatchIsSplitToFindTheBadMessage(t *testing.T) {
	sink := &fakeSink{}
	var msgs []Message
	for i := range 8 {
		path := "/"
		if i == 5 {
			path = "/poison"
		}
		msgs = append(msgs, msg(fmt.Sprintf("m%d", i), row(fmt.Sprintf("r%d", i), path)))
	}
	out := Process(context.Background(), sink, msgs)
	if got := statuses(out); got != "m0=ok m1=ok m2=ok m3=ok m4=ok m5=reject m6=ok m7=ok" {
		t.Fatal(got)
	}
	if len(sink.stored) != 7 {
		t.Errorf("stored %v", sink.stored)
	}
	// 1 full attempt, then halves: a few calls, far fewer than one per message for a large batch.
	if sink.calls > 7 {
		t.Errorf("%d inserts", sink.calls)
	}
}

func TestUnreachableClickHouseRetriesEverything(t *testing.T) {
	sink := &fakeSink{down: true}
	out := Process(context.Background(), sink, []Message{msg("m1", row("a", "/")), msg("m2", row("b", "/"))})
	if got := statuses(out); got != "m1=retry m2=retry" {
		t.Fatal(got)
	}
	if sink.calls != 1 || out[0].Error == "" {
		t.Errorf("calls %d verdict %+v", sink.calls, out[0])
	}
}

// downAfterRefusal refuses the first (whole) batch, then is unreachable.
type downAfterRefusal struct{ calls int }

func (d *downAfterRefusal) Insert(context.Context, []event.Row) error {
	d.calls++
	if d.calls == 1 {
		return &clickhouse.InsertError{Status: 400, Detail: "bad value"}
	}
	return &clickhouse.InsertError{Detail: "timeout"}
}

func TestOutageWhileSplittingRetriesTheRestWithoutMoreCalls(t *testing.T) {
	sink := &downAfterRefusal{}
	out := Process(context.Background(), sink, []Message{msg("m1", row("a", "/")), msg("m2", row("b", "/")), msg("m3", row("c", "/")), msg("m4", row("d", "/"))})
	if got := statuses(out); got != "m1=retry m2=retry m3=retry m4=retry" {
		t.Fatal(got)
	}
	if sink.calls != 2 {
		t.Errorf("%d inserts", sink.calls)
	}
}

func TestEmptyBatch(t *testing.T) {
	sink := &fakeSink{}
	if out := Process(context.Background(), sink, nil); len(out) != 0 || sink.calls != 0 {
		t.Fatalf("out %v calls %d", out, sink.calls)
	}
}
