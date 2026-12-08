package token

import (
	"errors"
	"testing"
	"time"
)

var secret = []byte("test-import-secret")
var now = time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)

func TestRoundTrip(t *testing.T) {
	c := Claims{ImportID: "imp_1", SiteID: "site_1", Expires: now.Add(time.Hour)}
	got, err := Verify(secret, Make(secret, c), now)
	if err != nil || got.ImportID != "imp_1" || got.SiteID != "site_1" || !got.Expires.Equal(c.Expires) {
		t.Fatalf("got %+v, %v", got, err)
	}
}

// The web app signs in TypeScript; this fixed vector keeps both sides in step (apps/web/lib/imports has the same one).
func TestKnownVector(t *testing.T) {
	tok := Make(secret, Claims{ImportID: "imp_1", SiteID: "site_1", Expires: time.Unix(1796745600, 0)})
	if tok != "v1.imp_1.site_1.1796745600."+sign(secret, "imp_1", "site_1", "1796745600") {
		t.Fatal("layout changed")
	}
	if got := sign(secret, "imp_1", "site_1", "1796745600"); got != "WEaoWGBqsYtY2ZJIG8UHcMAaVct_FJewtsy9StK7mxE" {
		t.Fatalf("signature changed: %s", got)
	}
}

func TestRejects(t *testing.T) {
	good := Make(secret, Claims{ImportID: "imp_1", SiteID: "site_1", Expires: now.Add(time.Hour)})
	cases := map[string]struct {
		tok  string
		at   time.Time
		want error
	}{
		"other secret":  {Make([]byte("other"), Claims{ImportID: "imp_1", SiteID: "site_1", Expires: now.Add(time.Hour)}), now, ErrSignature},
		"other site":    {"v1.imp_1.site_2" + good[len("v1.imp_1.site_1"):], now, ErrSignature},
		"expired":       {good, now.Add(time.Hour), ErrExpired},
		"wrong version": {"v2" + good[2:], now, ErrMalformed},
		"bad id":        {"v1.imp/1.site_1.1.x", now, ErrMalformed},
		"bad expiry":    {"v1.imp_1.site_1.soon.x", now, ErrMalformed},
		"empty":         {"", now, ErrMalformed},
	}
	for name, c := range cases {
		if _, err := Verify(secret, c.tok, c.at); !errors.Is(err, c.want) {
			t.Errorf("%s: got %v, want %v", name, err, c.want)
		}
	}
}
