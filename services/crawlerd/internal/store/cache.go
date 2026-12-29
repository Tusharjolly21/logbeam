package store

import (
	"context"
	"errors"
	"sync"
	"time"

	"github.com/Tusharjolly21/logbeam/services/crawlerd/internal/ingest"
)

// Cached remembers key lookups, so reports from a busy site do not each cost a database query.
//
// Known and unknown keys are both reused until Expiry says so, and expiring at a set minute of the hour
// (see HourlyAt) lets every key be refreshed while the database is awake for the hourly jobs anyway. Unknown keys are
// kept as long as known ones: a server that keeps sending with a revoked key must not keep waking the database either.
//
// When the database cannot answer, a known key keeps working from its last answer, so a database outage loses no
// reports. Errors themselves are never remembered.
type Cached struct {
	Inner ingest.KeyVerifier
	// Expiry returns when an answer obtained at now must be looked up again.
	Expiry func(now time.Time) time.Time
	Now    func() time.Time

	mu      sync.Mutex
	entries map[string]entry
}

// For expires answers a fixed time after they were obtained.
func For(ttl time.Duration) func(time.Time) time.Time {
	return func(now time.Time) time.Time { return now.Add(ttl) }
}

// HourlyAt expires every answer at the same minute of the hour, so all lookups fall together.
func HourlyAt(minute int) func(time.Time) time.Time {
	return func(now time.Time) time.Time {
		next := now.UTC().Truncate(time.Hour).Add(time.Duration(minute) * time.Minute)
		if !next.After(now) {
			next = next.Add(time.Hour)
		}
		return next
	}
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
		c.put(key, entry{site: site, until: c.Expiry(now)}, now)
	case errors.Is(err, ingest.ErrUnknownKey):
		c.put(key, entry{unknown: true, until: c.Expiry(now)}, now)
	case ok && !e.unknown:
		return e.site, nil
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
