package daily

import (
	"context"
	"errors"
	"io"
	"testing"
	"time"

	"github.com/Tusharjolly21/logbeam/services/importd/internal/importer"
	"github.com/Tusharjolly21/logbeam/services/importd/internal/sources"
)

type line struct {
	cells []sources.DailyCell
	ok    bool
}

type fakeReader struct {
	first, last string
	lines       []line
	i           int
	err         error
}

func (f *fakeReader) Span() (string, string, bool, error) { return f.first, f.last, f.first != "", nil }
func (f *fakeReader) Next() ([]sources.DailyCell, bool, error) {
	if f.i == len(f.lines) {
		if f.err != nil {
			return nil, false, f.err
		}
		return nil, false, io.EOF
	}
	l := f.lines[f.i]
	f.i++
	return l.cells, l.ok, nil
}

type fakeSink struct {
	covered  map[string]bool
	asked    []string
	batches  [][]Row
	failWith error
}

func (f *fakeSink) InsertDaily(_ context.Context, rows []Row) error {
	if f.failWith != nil {
		return f.failWith
	}
	f.batches = append(f.batches, append([]Row(nil), rows...))
	return nil
}
func (f *fakeSink) CoveredDays(_ context.Context, site, tz, first, last string) (map[string]bool, error) {
	f.asked = append(f.asked, site+"|"+tz+"|"+first+"|"+last)
	return f.covered, nil
}

type reports struct{ n int }

func (r *reports) Report(context.Context, string, importer.Counts) error { r.n++; return nil }

func total(date string, visitors uint64) sources.DailyCell {
	return sources.DailyCell{Date: date, Dimension: "total", Visitors: visitors, Pageviews: visitors * 2}
}

var job = Job{ImportID: "imp_1", SiteID: "s1", TimeZone: "Asia/Kolkata"}
var opts = importer.Options{BatchSize: 2, Now: func() time.Time { return time.Date(2026, 12, 8, 20, 0, 0, 0, time.UTC) }}

func TestRunLeavesOutDaysTheSiteHas(t *testing.T) {
	r := &fakeReader{first: "2026-11-01", last: "2026-12-10", lines: []line{
		{[]sources.DailyCell{total("2026-11-01", 5)}, true},
		{[]sources.DailyCell{total("2026-11-02", 7)}, true},
		{nil, false}, // unreadable line
		{[]sources.DailyCell{total("2026-11-03", 1)}, true},
		{[]sources.DailyCell{total("2026-12-09", 1)}, true}, // the site's today, a day ahead of UTC: kept
		{[]sources.DailyCell{total("2026-12-10", 1)}, true}, // not a day yet anywhere
		{[]sources.DailyCell{
			{Date: "2026-11-01", Dimension: "source", Key: "google.com", Visitors: 3},
			{Date: "2026-11-02", Dimension: "source", Key: "google.com", Visitors: 4},
			{Date: "2026-10-31", Dimension: "source", Key: "google.com", Visitors: 4}, // outside the totals
		}, true},
		{[]sources.DailyCell{}, true}, // a line that feeds no dimension (an event name with nothing usable)
	}}
	sink := &fakeSink{covered: map[string]bool{"2026-11-02": true}}
	progress := &reports{}
	c, err := Run(context.Background(), job, r, sink, progress, opts)
	if err != nil {
		t.Fatal(err)
	}
	if sink.asked[0] != "s1|Asia/Kolkata|2026-11-01|2026-12-10" {
		t.Fatalf("asked %v", sink.asked)
	}
	var rows []Row
	for _, b := range sink.batches {
		if len(b) > 2 {
			t.Fatalf("batch of %d", len(b))
		}
		rows = append(rows, b...)
	}
	want := []string{"2026-11-01 total", "2026-11-03 total", "2026-12-09 total", "2026-11-01 source"}
	if len(rows) != len(want) {
		t.Fatalf("rows %+v", rows)
	}
	for i, w := range want {
		if got := rows[i].Date + " " + rows[i].Dimension; got != w || rows[i].ImportID != "imp_1" || rows[i].SiteID != "s1" {
			t.Errorf("row %d = %+v, want %s", i, rows[i], w)
		}
	}
	day := func(s string) time.Time { d, _ := time.Parse("2006-01-02", s); return d }
	if c.Read != 8 || c.Skipped != 1 || c.Imported != 3 || c.Overlap != 1 || !c.First.Equal(day("2026-11-01")) || !c.Last.Equal(day("2026-12-09")) {
		t.Fatalf("counts %+v", c)
	}
	if progress.n != len(sink.batches)+1 {
		t.Fatalf("reports %d for %d batches", progress.n, len(sink.batches))
	}
}

func TestRunWithNoDaysStoresNothing(t *testing.T) {
	sink := &fakeSink{}
	c, err := Run(context.Background(), job, &fakeReader{}, sink, &reports{}, opts)
	if err != nil || c != (importer.Counts{}) || len(sink.asked) != 0 {
		t.Fatalf("%+v %v %v", c, err, sink.asked)
	}
}

func TestRunStopsOnErrors(t *testing.T) {
	boom := errors.New("boom")
	r := &fakeReader{first: "2026-11-01", last: "2026-11-01", lines: []line{{[]sources.DailyCell{total("2026-11-01", 1)}, true}}, err: boom}
	if _, err := Run(context.Background(), job, r, &fakeSink{}, &reports{}, opts); !errors.Is(err, boom) {
		t.Fatalf("reader error: %v", err)
	}
	r = &fakeReader{first: "2026-11-01", last: "2026-11-01", lines: []line{{[]sources.DailyCell{total("2026-11-01", 1)}, true}}}
	if _, err := Run(context.Background(), job, r, &fakeSink{failWith: boom}, &reports{}, opts); !errors.Is(err, boom) {
		t.Fatalf("sink error: %v", err)
	}
	r = &fakeReader{first: "2026-11-01", last: "2026-11-01", lines: []line{{nil, false}, {nil, false}}}
	small := opts
	small.MaxRows = 1
	if _, err := Run(context.Background(), job, r, &fakeSink{}, &reports{}, small); !errors.Is(err, importer.ErrTooLarge) {
		t.Fatalf("too large: %v", err)
	}
}
