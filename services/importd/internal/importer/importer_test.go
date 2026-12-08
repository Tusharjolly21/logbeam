package importer

import (
	"context"
	"errors"
	"io"
	"regexp"
	"testing"
	"time"

	"github.com/Tusharjolly21/logbeam/services/importd/internal/sources"
)

type fakeReader struct {
	events []sources.Event
	oks    []bool
	err    error
	i      int
}

func (f *fakeReader) Next() (sources.Event, bool, error) {
	if f.i == len(f.events) {
		if f.err != nil {
			return sources.Event{}, false, f.err
		}
		return sources.Event{}, false, io.EOF
	}
	f.i++
	return f.events[f.i-1], f.oks[f.i-1], nil
}

type memSink struct {
	batches [][]Row
	failAt  int
}

func (m *memSink) Insert(_ context.Context, rows []Row) error {
	if m.failAt > 0 && len(m.batches)+1 == m.failAt {
		return errors.New("clickhouse down")
	}
	m.batches = append(m.batches, append([]Row(nil), rows...))
	return nil
}

type memProgress struct{ reports []Counts }

func (m *memProgress) Report(_ context.Context, _ string, c Counts) error {
	m.reports = append(m.reports, c)
	return nil
}

var now = time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)

func day(d int) time.Time { return time.Date(2026, 11, d, 9, 0, 0, 0, time.UTC) }

func reader(times ...time.Time) *fakeReader {
	r := &fakeReader{}
	for i, t := range times {
		r.events = append(r.events, sources.Event{Key: string(rune('a' + i)), TS: t, Type: "pageview", Name: "page_view", Path: "/", VisitorID: "v"})
		r.oks = append(r.oks, true)
	}
	return r
}

func TestRunBatchesTagsAndCounts(t *testing.T) {
	r := reader(day(3), day(1), day(2), day(4), now.Add(time.Hour))
	r.events = append(r.events, sources.Event{})
	r.oks = append(r.oks, false)
	sink, prog := &memSink{}, &memProgress{}
	job := Job{ImportID: "imp_1", SiteID: "s1", Source: "umami", Cutoff: time.Date(2026, 11, 4, 0, 0, 0, 0, time.UTC)}
	c, err := Run(context.Background(), job, r, sink, prog, Options{BatchSize: 2, Now: func() time.Time { return now }})
	if err != nil {
		t.Fatal(err)
	}
	want := Counts{Read: 6, Imported: 3, Skipped: 2, Overlap: 1, First: day(1), Last: day(3)}
	if c != want {
		t.Fatalf("counts %+v, want %+v", c, want)
	}
	if len(sink.batches) != 2 || len(sink.batches[0]) != 2 || len(sink.batches[1]) != 1 {
		t.Fatalf("batches %v", sink.batches)
	}
	row := sink.batches[0][0]
	if row.ImportID != "imp_1" || row.SiteID != "s1" || row.TS != "2026-11-03 09:00:00.000" || row.Props != "{}" || row.UTM == nil {
		t.Fatalf("row %+v", row)
	}
	if len(prog.reports) != 3 || prog.reports[len(prog.reports)-1] != want {
		t.Fatalf("reports %+v", prog.reports)
	}
}

func TestRunStopsOnStorageErrorsAndLimits(t *testing.T) {
	_, err := Run(context.Background(), Job{ImportID: "i", SiteID: "s"}, reader(day(1), day(2), day(3)), &memSink{failAt: 2}, &memProgress{}, Options{BatchSize: 1, Now: func() time.Time { return now }})
	if err == nil {
		t.Fatal("want a storage error")
	}
	_, err = Run(context.Background(), Job{ImportID: "i", SiteID: "s"}, reader(day(1), day(2), day(3)), &memSink{}, &memProgress{}, Options{MaxRows: 2, Now: func() time.Time { return now }})
	if !errors.Is(err, ErrTooLarge) {
		t.Fatalf("got %v", err)
	}
	bad := reader(day(1))
	bad.err = &sources.ErrFormat{Msg: "nope"}
	if _, err := Run(context.Background(), Job{}, bad, &memSink{}, &memProgress{}, Options{}); !sources.IsFormat(err) {
		t.Fatalf("got %v", err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := Run(ctx, Job{}, reader(day(1)), &memSink{}, &memProgress{}, Options{}); !errors.Is(err, context.Canceled) {
		t.Fatalf("got %v", err)
	}
}

func TestEventID(t *testing.T) {
	id := EventID("umami", "s1", "e1")
	if !regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`).MatchString(id) {
		t.Fatalf("shape %s", id)
	}
	if id != EventID("umami", "s1", "e1") || id == EventID("posthog", "s1", "e1") || id == EventID("umami", "s2", "e1") {
		t.Fatal("not stable or not scoped")
	}
}
