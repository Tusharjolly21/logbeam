// Package importer moves events from a source reader into storage in batches, tagged with the import's id,
// and keeps the import's counters current so the dashboard can show progress.
package importer

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"time"

	"github.com/Tusharjolly21/logbeam/services/importd/internal/sources"
)

// Row is one events row (db/clickhouse/001_events.sql plus 003's import_id). Its JSON form is the
// ClickHouse JSONEachRow row.
type Row struct {
	EventID   string            `json:"event_id"`
	SiteID    string            `json:"site_id"`
	TS        string            `json:"ts"`
	Type      string            `json:"type"`
	Name      string            `json:"name"`
	Host      string            `json:"host"`
	Path      string            `json:"path"`
	Referrer  string            `json:"referrer"`
	UTM       map[string]string `json:"utm"`
	Country   string            `json:"country"`
	Device    string            `json:"device"`
	Browser   string            `json:"browser"`
	OS        string            `json:"os"`
	VisitorID string            `json:"visitor_id"`
	SessionID string            `json:"session_id"`
	UserID    string            `json:"user_id"`
	Props     string            `json:"props"`
	ImportID  string            `json:"import_id"`
}

// Sink stores a batch, all or nothing as far as the caller can tell: an error means "retry or give up".
type Sink interface {
	Insert(ctx context.Context, rows []Row) error
}

// Counts is the import's progress.
type Counts struct {
	Read     int64
	Imported int64
	// Skipped lines have no LogBeam meaning (other event kinds, broken lines).
	Skipped int64
	// Overlap lines fall on or after the cutoff, where LogBeam has its own data.
	Overlap int64
	First   time.Time
	Last    time.Time
}

// Progress saves the counters. Called after every batch, and must be cheap.
type Progress interface {
	Report(ctx context.Context, importID string, c Counts) error
}

// Job describes one import.
type Job struct {
	ImportID string
	SiteID   string
	Source   string
	// Cutoff is the start of the first day with events LogBeam collected itself. Rows from then on are
	// left out so no day counts twice. Zero means the site has no data of its own yet.
	Cutoff time.Time
}

// Options tune a run. Zero values take the defaults.
type Options struct {
	BatchSize int   // default 10000
	MaxRows   int64 // default 50 million lines read
	Now       func() time.Time
}

// ErrTooLarge stops an import that read more lines than MaxRows.
var ErrTooLarge = errors.New("file has more rows than one import allows")

// Run reads every event and stores the kept ones. On error, rows already stored stay, tagged with the
// import's id, so undo removes them.
func Run(ctx context.Context, job Job, r sources.Reader, sink Sink, progress Progress, opt Options) (Counts, error) {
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
	latest := now().Add(5 * time.Minute)
	var c Counts
	batch := make([]Row, 0, opt.BatchSize)
	flush := func() error {
		if len(batch) == 0 {
			return nil
		}
		if err := sink.Insert(ctx, batch); err != nil {
			return fmt.Errorf("storing rows: %w", err)
		}
		c.Imported += int64(len(batch))
		batch = batch[:0]
		return progress.Report(ctx, job.ImportID, c)
	}
	for {
		if err := ctx.Err(); err != nil {
			return c, err
		}
		ev, ok, err := r.Next()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return c, err
		}
		c.Read++
		if c.Read > opt.MaxRows {
			return c, ErrTooLarge
		}
		switch {
		case !ok || ev.TS.After(latest):
			c.Skipped++
			continue
		case !job.Cutoff.IsZero() && !ev.TS.Before(job.Cutoff):
			c.Overlap++
			continue
		}
		if c.First.IsZero() || ev.TS.Before(c.First) {
			c.First = ev.TS
		}
		if ev.TS.After(c.Last) {
			c.Last = ev.TS
		}
		row, err := toRow(job, ev)
		if err != nil {
			c.Skipped++
			continue
		}
		batch = append(batch, row)
		if len(batch) == opt.BatchSize {
			if err := flush(); err != nil {
				return c, err
			}
		}
	}
	if err := flush(); err != nil {
		return c, err
	}
	return c, progress.Report(ctx, job.ImportID, c)
}

func toRow(job Job, ev sources.Event) (Row, error) {
	props := "{}"
	if len(ev.Props) > 0 {
		b, err := json.Marshal(ev.Props)
		if err != nil {
			return Row{}, err
		}
		props = string(b)
	}
	utm := ev.UTM
	if utm == nil {
		utm = map[string]string{}
	}
	return Row{
		EventID:   EventID(job.Source, job.SiteID, ev.Key),
		SiteID:    job.SiteID,
		TS:        ev.TS.UTC().Format("2006-01-02 15:04:05.000"),
		Type:      ev.Type,
		Name:      ev.Name,
		Host:      ev.Host,
		Path:      ev.Path,
		Referrer:  ev.Referrer,
		UTM:       utm,
		Country:   ev.Country,
		Device:    ev.Device,
		Browser:   ev.Browser,
		OS:        ev.OS,
		VisitorID: ev.VisitorID,
		SessionID: ev.SessionID,
		UserID:    ev.UserID,
		Props:     props,
		ImportID:  job.ImportID,
	}, nil
}

// EventID is a UUID-shaped digest of (source, site, the source's key): importing the same file again, or
// an overlapping one, gives each event the same id, so the dashboard (which counts distinct event ids)
// counts it once. Uses the version 4 layout like the other ids LogBeam stores.
func EventID(source, siteID, key string) string {
	sum := sha256.Sum256([]byte("import\x1f" + source + "\x1f" + siteID + "\x1f" + key))
	b := sum[:16]
	b[6] = (b[6] & 0x0f) | 0x40
	b[8] = (b[8] & 0x3f) | 0x80
	h := hex.EncodeToString(b)
	return h[0:8] + "-" + h[8:12] + "-" + h[12:16] + "-" + h[16:20] + "-" + h[20:32]
}
