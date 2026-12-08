// Package normalize turns another tool's labels and URLs into the values LogBeam stores, so imported
// rows group with collected ones. It mirrors packages/shared (sanitizeUrl, parseUserAgent's labels).
package normalize

import (
	"net/url"
	"strings"
)

// Browser labels LogBeam's collector produces. Anything else becomes "Other".
func Browser(raw string) string {
	s := strings.ToLower(strings.TrimSpace(raw))
	switch {
	case s == "":
		return ""
	case strings.Contains(s, "edge"):
		return "Edge"
	case strings.Contains(s, "opera") || s == "opr":
		return "Opera"
	case strings.Contains(s, "samsung"):
		return "Samsung Internet"
	case strings.Contains(s, "firefox") || s == "fxios":
		return "Firefox"
	case strings.Contains(s, "chrom") || s == "crios":
		return "Chrome"
	case strings.Contains(s, "safari") || s == "ios" || s == "ios-webview":
		return "Safari"
	default:
		return "Other"
	}
}

// OS labels LogBeam's collector produces. Anything else becomes "Other".
func OS(raw string) string {
	s := strings.ToLower(strings.TrimSpace(raw))
	switch {
	case s == "":
		return ""
	case strings.HasPrefix(s, "ios") || strings.Contains(s, "iphone") || strings.Contains(s, "ipad"):
		return "iOS"
	case strings.Contains(s, "android"):
		return "Android"
	case strings.Contains(s, "chrome os") || strings.Contains(s, "chromeos") || strings.Contains(s, "cros"):
		return "ChromeOS"
	case strings.Contains(s, "windows"):
		return "Windows"
	case strings.Contains(s, "mac"):
		return "macOS"
	case strings.Contains(s, "linux") || strings.Contains(s, "ubuntu") || strings.Contains(s, "fedora"):
		return "Linux"
	default:
		return "Other"
	}
}

// Device is "desktop", "mobile", "tablet" or "".
func Device(raw string) string {
	switch s := strings.ToLower(strings.TrimSpace(raw)); s {
	case "desktop", "laptop":
		return "desktop"
	case "mobile", "phone", "smartphone":
		return "mobile"
	case "tablet":
		return "tablet"
	default:
		return ""
	}
}

// Country is an upper-case ISO 3166 alpha-2 code, or "".
func Country(raw string) string {
	s := strings.ToUpper(strings.TrimSpace(raw))
	if len(s) != 2 || s[0] < 'A' || s[0] > 'Z' || s[1] < 'A' || s[1] > 'Z' {
		return ""
	}
	return s
}

// keep matches what the collector stores from packages/shared sanitizeUrl: the UTM tags. Every other query parameter is dropped.
var keep = map[string]bool{"utm_source": true, "utm_medium": true, "utm_campaign": true, "utm_term": true, "utm_content": true}

// Page is a cleaned page address.
type Page struct {
	Host string
	Path string
	UTM  map[string]string
}

// PageFromParts cleans a host, path and raw query (Umami stores them apart).
func PageFromParts(host, path, rawQuery string) Page {
	p := Page{Host: strings.ToLower(strings.TrimSpace(host)), Path: path, UTM: map[string]string{}}
	if p.Path == "" {
		p.Path = "/"
	}
	if i := strings.IndexAny(p.Path, "?#"); i >= 0 {
		if rawQuery == "" && p.Path[i] == '?' {
			rawQuery = p.Path[i+1:]
		}
		p.Path = p.Path[:i]
	}
	if i := strings.IndexByte(rawQuery, '#'); i >= 0 {
		rawQuery = rawQuery[:i]
	}
	if q, err := url.ParseQuery(strings.TrimPrefix(rawQuery, "?")); err == nil {
		for k, v := range q {
			if keep[k] && len(v) > 0 && v[0] != "" {
				p.UTM[k] = truncate(v[0], 200)
			}
		}
	}
	return p
}

// PageFromURL cleans a full address. ok is false for anything that is not an http(s) URL.
func PageFromURL(raw string) (Page, bool) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return Page{}, false
	}
	return PageFromParts(u.Hostname(), u.EscapedPath(), u.RawQuery), true
}

// ReferrerHost is the referring hostname as the collector stores it (with "www." if it had one), or "" for
// none, direct traffic and the site itself.
func ReferrerHost(raw, siteHost string) string {
	s := strings.ToLower(strings.TrimSpace(raw))
	if s == "" || s == "$direct" {
		return ""
	}
	if strings.Contains(s, "://") {
		u, err := url.Parse(s)
		if err != nil {
			return ""
		}
		s = u.Hostname()
	}
	if i := strings.IndexAny(s, "/:"); i >= 0 {
		s = s[:i]
	}
	if s == siteHost {
		return ""
	}
	return s
}

func truncate(s string, n int) string {
	if len(s) <= n {
		return s
	}
	// Cut on a rune boundary so the stored string stays valid UTF-8.
	for n > 0 && (s[n]&0xC0) == 0x80 {
		n--
	}
	return s[:n]
}
