package store

import (
	"context"
	"errors"
	"sync"
	"time"

	"github.com/Tusharjolly21/logbeam/services/crawlerd/internal/ingest"
)

// Cached remembers key lookups so a busy site does not cost a database query per request.
// Found keys are kept for TTL, unknown keys for a shorter NegativeTTL, and errors are never
// cached. A revoked key therefore stops working within TTL.
type Cached struct {
	Inner       ingest.KeyVerifier
	TTL         time.Duration
	NegativeTTL time.Duration
	Now         func() time.Time

	mu      sync.Mutex
	entries map[string]entry
}

type entry struct {
	site    ingest.Site
	unknown bool
	until   time.Time
}

const maxEntries = 10_000

func (c *Cached) now() time.Time {
	if c.Now != nil {
		return c.Now()
	}
	return time.Now()
}

// SiteForKey implements ingest.KeyVerifier.
func (c *Cached) SiteForKey(ctx context.Context, key string) (ingest.Site, error) {
	now := c.now()
	c.mu.Lock()
	e, ok := c.entries[key]
	c.mu.Unlock()
	if ok && now.Before(e.until) {
		if e.unknown {
			return ingest.Site{}, ingest.ErrUnknownKey
		}
		return e.site, nil
	}

	site, err := c.Inner.SiteForKey(ctx, key)
	switch {
	case err == nil:
		c.put(key, entry{site: site, until: now.Add(c.TTL)}, now)
	case errors.Is(err, ingest.ErrUnknownKey):
		c.put(key, entry{unknown: true, until: now.Add(c.NegativeTTL)}, now)
	}
	return site, err
}

func (c *Cached) put(key string, e entry, now time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.entries == nil {
		c.entries = make(map[string]entry)
	}
	if len(c.entries) >= maxEntries {
		for k, v := range c.entries {
			if !now.Before(v.until) {
				delete(c.entries, k)
			}
		}
		if len(c.entries) >= maxEntries { // still full: start over rather than grow without bound
			c.entries = make(map[string]entry)
		}
	}
	c.entries[key] = e
}
