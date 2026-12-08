// Package token checks the short-lived upload tokens the web app gives the browser for one import.
//
// A token is "v1.<import id>.<site id>.<expiry unix seconds>.<signature>", where the signature is
// base64url (no padding) of HMAC-SHA256(secret, "v1|<import id>|<site id>|<expiry>"). The web app makes
// it with the same secret (LOGBEAM_IMPORT_SECRET), so importd needs no user session.
package token

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// Claims is what a valid token allows: uploading the file for one import of one site.
type Claims struct {
	ImportID string
	SiteID   string
	Expires  time.Time
}

var (
	ErrMalformed = errors.New("malformed token")
	ErrSignature = errors.New("bad token signature")
	ErrExpired   = errors.New("token expired")
)

var idRE = regexp.MustCompile(`^[A-Za-z0-9_-]{1,64}$`)

func sign(secret []byte, importID, siteID, exp string) string {
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte("v1|" + importID + "|" + siteID + "|" + exp))
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

// Make returns a token. Production tokens come from the web app; this is for tests and tools.
func Make(secret []byte, c Claims) string {
	exp := strconv.FormatInt(c.Expires.Unix(), 10)
	return strings.Join([]string{"v1", c.ImportID, c.SiteID, exp, sign(secret, c.ImportID, c.SiteID, exp)}, ".")
}

// Verify checks the signature in constant time, then the expiry.
func Verify(secret []byte, tok string, now time.Time) (Claims, error) {
	parts := strings.Split(tok, ".")
	if len(parts) != 5 || parts[0] != "v1" || !idRE.MatchString(parts[1]) || !idRE.MatchString(parts[2]) {
		return Claims{}, ErrMalformed
	}
	exp, err := strconv.ParseInt(parts[3], 10, 64)
	if err != nil {
		return Claims{}, ErrMalformed
	}
	want := sign(secret, parts[1], parts[2], parts[3])
	if !hmac.Equal([]byte(want), []byte(parts[4])) {
		return Claims{}, ErrSignature
	}
	c := Claims{ImportID: parts[1], SiteID: parts[2], Expires: time.Unix(exp, 0)}
	if !now.Before(c.Expires) {
		return Claims{}, ErrExpired
	}
	return c, nil
}
