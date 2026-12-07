package store

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Tusharjolly21/logbeam/services/crawlerd/internal/ingest"
)

// Postgres looks crawler keys up in site_crawler_keys (db/postgres/013_crawler_keys.sql).
// Only SHA-256 hashes of keys are stored; the key itself is never written anywhere.
type Postgres struct {
	Pool *pgxpool.Pool
}

// HashKey is the stored form of a key. The web app must produce the same digest.
func HashKey(key string) string {
	sum := sha256.Sum256([]byte(key))
	return hex.EncodeToString(sum[:])
}

// SiteForKey implements ingest.KeyVerifier.
func (p *Postgres) SiteForKey(ctx context.Context, key string) (ingest.Site, error) {
	var s ingest.Site
	err := p.Pool.QueryRow(ctx,
		`SELECT s.id, s.domain FROM site_crawler_keys k JOIN sites s ON s.id = k.site_id WHERE k.key_hash = $1`,
		HashKey(key)).Scan(&s.ID, &s.Domain)
	if errors.Is(err, pgx.ErrNoRows) {
		return ingest.Site{}, ingest.ErrUnknownKey
	}
	return s, err
}
