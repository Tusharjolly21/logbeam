package store

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Tusharjolly21/logbeam/services/importd/internal/importer"
)

// Runs the real migrations in a throwaway schema. Needs TEST_DATABASE_URL (CI provides it).
func TestPostgresJobs(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	schema := fmt.Sprintf("importd_test_%d", time.Now().UnixNano())
	admin, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer admin.Close()
	if _, err := admin.Exec(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatal(err)
	}
	defer admin.Exec(ctx, "DROP SCHEMA "+schema+" CASCADE") //nolint:errcheck
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	cfg.ConnConfig.RuntimeParams["search_path"] = schema
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	for _, f := range []string{"001_auth.sql", "002_sites.sql", "009_site_timezone.sql", "024_site_imports.sql", "027_plausible_imports.sql"} {
		sql, err := os.ReadFile(filepath.Join("..", "..", "..", "..", "db", "postgres", f))
		if err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, string(sql)); err != nil {
			t.Fatalf("%s: %v", f, err)
		}
	}
	exec := func(q string) {
		t.Helper()
		if _, err := pool.Exec(ctx, q); err != nil {
			t.Fatal(err)
		}
	}
	exec(`INSERT INTO workspaces (id, name) VALUES ('w1', 'W')`)
	exec(`INSERT INTO sites (id, workspace_id, domain, name, public_key, allowed_origins) VALUES ('s1', 'w1', 'example.com', 'Example', 'lb_live_x', ARRAY['https://example.com'])`)
	exec(`INSERT INTO site_imports (id, site_id, source) VALUES ('imp_1', 's1', 'umami'), ('imp_2', 's1', 'posthog'), ('imp_3', 's1', 'plausible')`)

	p := &Postgres{Pool: pool}
	if _, err := p.Claim(ctx, "imp_1", "other-site", "f.csv"); !errors.Is(err, ErrNotWaiting) {
		t.Fatalf("claim for another site: %v", err)
	}
	got, err := p.Claim(ctx, "imp_1", "s1", "f.csv")
	if err != nil || got != (Claimed{Source: "umami", SiteHost: "example.com", TimeZone: "UTC"}) {
		t.Fatalf("claim: %+v %v", got, err)
	}
	if _, err := p.Claim(ctx, "imp_1", "s1", "f.csv"); !errors.Is(err, ErrNotWaiting) {
		t.Fatalf("second upload: %v", err)
	}
	if _, err := p.Claim(ctx, "imp_2", "s1", "g.jsonl"); !errors.Is(err, ErrBusy) {
		t.Fatalf("parallel import: %v", err)
	}

	first := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	cutoff := time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC)
	if err := p.SetCutoff(ctx, "imp_1", cutoff); err != nil {
		t.Fatal(err)
	}
	if err := p.Report(ctx, "imp_1", importer.Counts{Read: 10, Imported: 7, Skipped: 2, Overlap: 1, First: first, Last: first}); err != nil {
		t.Fatal(err)
	}
	if err := p.Finish(ctx, "imp_1", importer.Counts{Read: 12, Imported: 9, Skipped: 2, Overlap: 1, First: first, Last: first.Add(time.Hour)}, ""); err != nil {
		t.Fatal(err)
	}
	var status string
	var read, imported int64
	var gotCutoff, last time.Time
	if err := pool.QueryRow(ctx, `SELECT status, rows_read, rows_imported, cutoff, last_ts FROM site_imports WHERE id = 'imp_1'`).Scan(&status, &read, &imported, &gotCutoff, &last); err != nil {
		t.Fatal(err)
	}
	if status != "done" || read != 12 || imported != 9 || !gotCutoff.Equal(cutoff) || !last.Equal(first.Add(time.Hour)) {
		t.Fatalf("row: %s %d %d %v %v", status, read, imported, gotCutoff, last)
	}

	// The site is free again: the second import runs, and a stale one is failed on restart.
	if _, err := p.Claim(ctx, "imp_2", "s1", "g.jsonl"); err != nil {
		t.Fatal(err)
	}
	exec(`UPDATE site_imports SET started_at = now() - interval '7 hours' WHERE id = 'imp_2'`)
	if n, err := p.FailStale(ctx, 6*time.Hour); err != nil || n != 1 {
		t.Fatalf("fail stale: %d %v", n, err)
	}
	var msg string
	if err := pool.QueryRow(ctx, `SELECT status || ':' || error FROM site_imports WHERE id = 'imp_2'`).Scan(&msg); err != nil || msg != "failed:The import stopped before it finished." {
		t.Fatalf("stale: %q %v", msg, err)
	}
}
