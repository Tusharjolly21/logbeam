package store

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/Tusharjolly21/logbeam/services/crawlerd/internal/ingest"
)

type countingKeys struct {
	calls int
	site  ingest.Site
	err   error
}

func (c *countingKeys) SiteForKey(context.Context, string) (ingest.Site, error) {
	c.calls++
	return c.site, c.err
}

func TestCacheKeepsFoundKeysForTheTTL(t *testing.T) {
	now := time.Date(2026, 12, 5, 10, 0, 0, 0, time.UTC)
	inner := &countingKeys{site: ingest.Site{ID: "s", Domain: "example.com"}}
	c := &Cached{Inner: inner, Expiry: For(time.Minute), Now: func() time.Time { return now }}
	for i := 0; i < 3; i++ {
		if site, err := c.SiteForKey(context.Background(), "k"); err != nil || site.ID != "s" {
			t.Fatalf("%v %+v", err, site)
		}
	}
	if inner.calls != 1 {
		t.Fatalf("calls = %d", inner.calls)
	}
	now = now.Add(61 * time.Second)
	_, _ = c.SiteForKey(context.Background(), "k")
	if inner.calls != 2 {
		t.Fatalf("calls after expiry = %d", inner.calls)
	}
}

func TestCacheKeepsUnknownKeysForTheTTL(t *testing.T) {
	now := time.Date(2026, 12, 5, 10, 0, 0, 0, time.UTC)
	inner := &countingKeys{err: ingest.ErrUnknownKey}
	c := &Cached{Inner: inner, Expiry: For(time.Minute), Now: func() time.Time { return now }}
	for i := 0; i < 3; i++ {
		if _, err := c.SiteForKey(context.Background(), "k"); !errors.Is(err, ingest.ErrUnknownKey) {
			t.Fatalf("err = %v", err)
		}
	}
	if inner.calls != 1 {
		t.Fatalf("calls = %d", inner.calls)
	}
	now = now.Add(61 * time.Second)
	_, _ = c.SiteForKey(context.Background(), "k")
	if inner.calls != 2 {
		t.Fatalf("calls after expiry = %d", inner.calls)
	}
}

func TestCacheNeverStoresErrors(t *testing.T) {
	inner := &countingKeys{err: errors.New("db down")}
	c := &Cached{Inner: inner, Expiry: For(time.Minute)}
	for i := 0; i < 3; i++ {
		if _, err := c.SiteForKey(context.Background(), "k"); err == nil {
			t.Fatal("expected error")
		}
	}
	if inner.calls != 3 {
		t.Fatalf("calls = %d", inner.calls)
	}
}

func TestKnownKeysKeepWorkingWhileTheDatabaseIsDown(t *testing.T) {
	now := time.Date(2026, 12, 5, 10, 0, 0, 0, time.UTC)
	inner := &countingKeys{site: ingest.Site{ID: "s", Domain: "example.com"}}
	c := &Cached{Inner: inner, Expiry: For(time.Minute), Now: func() time.Time { return now }}
	_, _ = c.SiteForKey(context.Background(), "k")

	inner.err = errors.New("db down")
	now = now.Add(48 * time.Hour)
	if site, err := c.SiteForKey(context.Background(), "k"); err != nil || site.ID != "s" {
		t.Fatalf("%v %+v", err, site)
	}

	// Back up, and the key was revoked meanwhile: the next lookup says so.
	inner.err = ingest.ErrUnknownKey
	if _, err := c.SiteForKey(context.Background(), "k"); !errors.Is(err, ingest.ErrUnknownKey) {
		t.Fatalf("err = %v", err)
	}
	inner.err = errors.New("db down")
	now = now.Add(time.Hour)
	if _, err := c.SiteForKey(context.Background(), "k"); err == nil {
		t.Fatal("a revoked key must not come back when the database is down")
	}
}

func TestHourlyAt(t *testing.T) {
	at := HourlyAt(6)
	for now, want := range map[string]string{
		"2026-12-05T10:00:00Z":      "2026-12-05T10:06:00Z",
		"2026-12-05T10:06:00Z":      "2026-12-05T11:06:00Z",
		"2026-12-05T23:59:59Z":      "2026-12-06T00:06:00Z",
		"2026-12-05T15:45:00+05:30": "2026-12-05T11:06:00Z",
	} {
		n, _ := time.Parse(time.RFC3339, now)
		if got := at(n).Format(time.RFC3339); got != want {
			t.Errorf("%s: %s, want %s", now, got, want)
		}
	}
}
