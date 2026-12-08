package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Tusharjolly21/logbeam/services/importd/internal/importer"
)

// Postgres keeps import jobs in site_imports (db/postgres/024_site_imports.sql).
type Postgres struct {
	Pool *pgxpool.Pool
}

var (
	// ErrNotWaiting means the import does not exist for that site, or its file was already uploaded.
	ErrNotWaiting = errors.New("import is not waiting for a file")
	// ErrBusy means another import of the same site is running.
	ErrBusy = errors.New("another import of this site is running")
)

// Claimed is what the importer needs to know about a job it took.
type Claimed struct {
	Source   string
	SiteHost string
	// TimeZone is the site's reporting time zone (sites.timezone), an IANA name.
	TimeZone string
}

// Claim moves a waiting import to running. Only one upload can claim it, and only one import per site runs.
func (p *Postgres) Claim(ctx context.Context, importID, siteID, fileName string) (Claimed, error) {
	var c Claimed
	err := p.Pool.QueryRow(ctx, `
		UPDATE site_imports i SET status = 'running', started_at = now(), file_name = $3
		FROM sites s
		WHERE i.id = $1 AND i.site_id = $2 AND i.status = 'awaiting_upload' AND s.id = i.site_id
		RETURNING i.source, s.domain, s.timezone`, importID, siteID, fileName).Scan(&c.Source, &c.SiteHost, &c.TimeZone)
	var pgErr *pgconn.PgError
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		return c, ErrNotWaiting
	case errors.As(err, &pgErr) && pgErr.Code == "23505":
		return c, ErrBusy
	}
	return c, err
}

// SetCutoff records where the site's own data starts, so the page can explain left-out rows.
func (p *Postgres) SetCutoff(ctx context.Context, importID string, cutoff time.Time) error {
	var v any
	if !cutoff.IsZero() {
		v = cutoff
	}
	_, err := p.Pool.Exec(ctx, `UPDATE site_imports SET cutoff = $2 WHERE id = $1`, importID, v)
	return err
}

func nullTime(t time.Time) any {
	if t.IsZero() {
		return nil
	}
	return t
}

// Report implements importer.Progress.
func (p *Postgres) Report(ctx context.Context, importID string, c importer.Counts) error {
	_, err := p.Pool.Exec(ctx, `
		UPDATE site_imports SET rows_read = $2, rows_imported = $3, rows_skipped = $4, rows_overlap = $5, first_ts = $6, last_ts = $7
		WHERE id = $1 AND status = 'running'`,
		importID, c.Read, c.Imported, c.Skipped, c.Overlap, nullTime(c.First), nullTime(c.Last))
	return err
}

// Finish ends a running import: done when errMsg is empty, failed with that message otherwise.
func (p *Postgres) Finish(ctx context.Context, importID string, c importer.Counts, errMsg string) error {
	status := "done"
	var msg any
	if errMsg != "" {
		status, msg = "failed", errMsg
	}
	_, err := p.Pool.Exec(ctx, `
		UPDATE site_imports SET status = $2, error = $3, finished_at = now(),
		  rows_read = $4, rows_imported = $5, rows_skipped = $6, rows_overlap = $7, first_ts = $8, last_ts = $9
		WHERE id = $1 AND status = 'running'`,
		importID, status, msg, c.Read, c.Imported, c.Skipped, c.Overlap, nullTime(c.First), nullTime(c.Last))
	return err
}

// FailStale marks imports stuck in running (the process died mid-import) as failed, so they can be undone.
func (p *Postgres) FailStale(ctx context.Context, olderThan time.Duration) (int64, error) {
	tag, err := p.Pool.Exec(ctx, `
		UPDATE site_imports SET status = 'failed', error = 'The import stopped before it finished.', finished_at = now()
		WHERE status = 'running' AND started_at < now() - make_interval(secs => $1)`, olderThan.Seconds())
	return tag.RowsAffected(), err
}
