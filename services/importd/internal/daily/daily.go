// Package daily stores daily totals from tools that export aggregates instead of raw events (Plausible),
// in imported_daily (db/clickhouse/004_imported_daily.sql). A day that already has data in LogBeam,
// collected or imported, is left out whole, so no day counts twice.
package daily

import (
	"context"
	"errors"
	"fmt"
	"io"
	"time"

	"github.com/Tusharjolly21/logbeam/services/importd/internal/importer"
	"github.com/Tusharjolly21/logbeam/services/importd/internal/sources"
)

// Row is one imported_daily row; its JSON form is the ClickHouse JSONEachRow row.
type Row struct {
	SiteID        string `json:"site_id"`
	ImportID      string `json:"import_id"`
	Date          string `json:"date"`
	Dimension     string `json:"dimension"`
	Key           string `json:"key"`
	Visitors      uint64 `json:"visitors"`
	Pageviews     uint64 `json:"pageviews"`
	Visits        uint64 `json:"visits"`
	Bounces       uint64 `json:"bounces"`
	VisitDuration uint64 `json:"visit_duration"`
	Events        uint64 `json:"events"`
}

// Sink stores rows and knows which days a site already has.
type Sink interface {
	InsertDaily(ctx context.Context, rows []Row) error
	// CoveredDays are the days (YYYY-MM-DD, in the site's time zone) from first to last, inclusive, on which
	// the site has events or imported totals.
	CoveredDays(ctx context.Context, siteID, timeZone, first, last string) (map[string]bool, error)
}

// Job describes one import.
type Job struct {
	ImportID string
	SiteID   string
	// TimeZone is the site's (an IANA name). The export's days are taken to be the site's own days.
	TimeZone string
}

// Run stores the reader's totals. The counters count days: Imported is days stored, Overlap days left out
// because LogBeam already had them; Read and Skipped count CSV lines. First and Last are the first and last
// day stored, at midnight UTC. On error, rows already stored stay, tagged with the import's id, so undo
// removes them.
func Run(ctx context.Context, job Job, r sources.DailyReader, sink Sink, progress importer.Progress, opt importer.Options) (importer.Counts, error) {
	if opt.BatchSize <= 0 {
		opt.BatchSize = 10_000
	}
	if opt.MaxRows <= 0 {
		opt.MaxRows = 50_000_000
	}
	now := time.Now
	if opt.Now != nil {
		now = opt.Now
	}
	var c importer.Counts
	first, last, has, err := r.Span()
	if err != nil || !has {
		return c, err
	}
	covered, err := sink.CoveredDays(ctx, job.SiteID, job.TimeZone, first, last)
	if err != nil {
		return c, fmt.Errorf("finding days the site has: %w", err)
	}
	// The site's today may be a day ahead of UTC's; anything later is not a real day yet.
	latest := now().UTC().Add(24 * time.Hour).Format("2006-01-02")
	kept, overlap := map[string]bool{}, map[string]bool{}
	var minDay, maxDay string
	report := func() error {
		c.Imported, c.Overlap = int64(len(kept)), int64(len(overlap))
		if minDay != "" {
			c.First, _ = time.Parse("2006-01-02", minDay)
			c.Last, _ = time.Parse("2006-01-02", maxDay)
		}
		return progress.Report(ctx, job.ImportID, c)
	}

	batch := make([]Row, 0, opt.BatchSize)
	flush := func() error {
		if len(batch) == 0 {
			return nil
		}
		if err := sink.InsertDaily(ctx, batch); err != nil {
			return fmt.Errorf("storing rows: %w", err)
		}
		batch = batch[:0]
		return report()
	}
	for {
		if err := ctx.Err(); err != nil {
			return c, err
		}
		cells, ok, err := r.Next()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return c, err
		}
		c.Read++
		if c.Read > opt.MaxRows {
			return c, importer.ErrTooLarge
		}
		if !ok {
			c.Skipped++
			continue
		}
		for _, cell := range cells {
			switch {
			case cell.Date > latest, cell.Date < first, cell.Date > last:
				// Days without totals (a breakdown file reaching past imported_visitors) would not add up.
				continue
			case covered[cell.Date]:
				overlap[cell.Date] = true
				continue
			}
			if !kept[cell.Date] {
				kept[cell.Date] = true
				if minDay == "" || cell.Date < minDay {
					minDay = cell.Date
				}
				if cell.Date > maxDay {
					maxDay = cell.Date
				}
			}
			batch = append(batch, Row{
				SiteID: job.SiteID, ImportID: job.ImportID, Date: cell.Date, Dimension: cell.Dimension, Key: cell.Key,
				Visitors: cell.Visitors, Pageviews: cell.Pageviews, Visits: cell.Visits, Bounces: cell.Bounces,
				VisitDuration: cell.VisitDuration, Events: cell.Events,
			})
			if len(batch) == opt.BatchSize {
				if err := flush(); err != nil {
					return c, err
				}
			}
		}
	}
	if err := flush(); err != nil {
		return c, err
	}
	return c, report()
}
