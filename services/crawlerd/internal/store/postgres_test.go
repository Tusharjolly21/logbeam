package store

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Tusharjolly21/logbeam/services/crawlerd/internal/ingest"
)

// Runs the real migrations in a throwaway schema. Needs TEST_DATABASE_URL (CI provides it).
func TestPostgresSiteForKey(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	schema := fmt.Sprintf("crawlerd_test_%d", time.Now().UnixNano())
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

	for _, f := range []string{"001_auth.sql", "002_sites.sql", "013_crawler_keys.sql"} {
		sql, err := os.ReadFile(filepath.Join("..", "..", "..", "..", "db", "postgres", f))
		if err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, string(sql)); err != nil {
			t.Fatalf("%s: %v", f, err)
		}
	}
	if _, err := pool.Exec(ctx, `INSERT INTO workspaces (id, name) VALUES ('w1', 'W')`); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `INSERT INTO sites (id, workspace_id, domain, name, public_key, allowed_origins) VALUES ('s1', 'w1', 'example.com', 'Example', 'lb_live_x', ARRAY['https://example.com'])`); err != nil {
		t.Fatal(err)
	}
	key := ingest.KeyPrefix + strings.Repeat("k", 43)
	if _, err := pool.Exec(ctx, `INSERT INTO site_crawler_keys (site_id, key_hash, display_prefix) VALUES ('s1', $1, 'lb_crawl_kkkk')`, HashKey(key)); err != nil {
		t.Fatal(err)
	}

	pg := &Postgres{Pool: pool}
	site, err := pg.SiteForKey(ctx, key)
	if err != nil || site.ID != "s1" || site.Domain != "example.com" {
		t.Fatalf("site %+v err %v", site, err)
	}
	if _, err := pg.SiteForKey(ctx, ingest.KeyPrefix+strings.Repeat("z", 43)); !errors.Is(err, ingest.ErrUnknownKey) {
		t.Fatalf("err = %v", err)
	}
}

func TestHashKeyIsSHA256Hex(t *testing.T) {
	// The web app hashes keys the same way (sha256 hex), see packages/sites/src/revenue-keys.ts.
	const want = "b09953667e0d5771366180301e8c1a68b486094683ccec5ac1938396b0690cc4" // printf lb_crawl_test | sha256sum
	if got := HashKey("lb_crawl_test"); got != want {
		t.Fatalf("HashKey = %q", got)
	}
}
