package normalize

import (
	"reflect"
	"testing"
)

func TestLabels(t *testing.T) {
	browsers := map[string]string{
		"chrome": "Chrome", "crios": "Chrome", "chromium-webview": "Chrome", "Chrome iOS": "Chrome",
		"edge-chromium": "Edge", "Microsoft Edge": "Edge", "safari": "Safari", "ios": "Safari", "Mobile Safari": "Safari",
		"firefox": "Firefox", "fxios": "Firefox", "samsung": "Samsung Internet", "opera": "Opera", "yandexbrowser": "Other", "": "",
	}
	for in, want := range browsers {
		if got := Browser(in); got != want {
			t.Errorf("Browser(%q) = %q, want %q", in, got, want)
		}
	}
	oses := map[string]string{
		"Mac OS": "macOS", "Mac OS X": "macOS", "Windows 10": "Windows", "iOS": "iOS", "Android OS": "Android",
		"Chrome OS": "ChromeOS", "Linux": "Linux", "Ubuntu": "Linux", "BlackBerry OS": "Other", "": "",
	}
	for in, want := range oses {
		if got := OS(in); got != want {
			t.Errorf("OS(%q) = %q, want %q", in, got, want)
		}
	}
	for in, want := range map[string]string{"laptop": "desktop", "Desktop": "desktop", "Mobile": "mobile", "tablet": "tablet", "tv": ""} {
		if got := Device(in); got != want {
			t.Errorf("Device(%q) = %q, want %q", in, got, want)
		}
	}
	for in, want := range map[string]string{"de": "DE", "US": "US", "": "", "USA": "", "1A": ""} {
		if got := Country(in); got != want {
			t.Errorf("Country(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestPages(t *testing.T) {
	p := PageFromParts("Example.com", "/pricing", "utm_source=news&token=secret&utm_campaign=dec")
	want := Page{Host: "example.com", Path: "/pricing", UTM: map[string]string{"utm_source": "news", "utm_campaign": "dec"}}
	if !reflect.DeepEqual(p, want) {
		t.Fatalf("got %+v", p)
	}
	if p := PageFromParts("a.com", "/x?utm_medium=cpc#frag", ""); p.Path != "/x" || p.UTM["utm_medium"] != "cpc" {
		t.Fatalf("query in path: %+v", p)
	}
	if p := PageFromParts("a.com", "", ""); p.Path != "/" {
		t.Fatalf("empty path: %+v", p)
	}
	if p, ok := PageFromURL("https://www.a.com/b/c?utm_term=x&email=a@b.co"); !ok || p.Host != "www.a.com" || p.Path != "/b/c" || len(p.UTM) != 1 {
		t.Fatalf("url: %+v %v", p, ok)
	}
	for _, bad := range []string{"javascript:alert(1)", "/relative", "", "ftp://a.com/x"} {
		if _, ok := PageFromURL(bad); ok {
			t.Errorf("PageFromURL(%q) should fail", bad)
		}
	}
}

func TestReferrer(t *testing.T) {
	cases := map[string]string{
		"https://www.google.com/search?q=x": "www.google.com",
		"news.ycombinator.com":              "news.ycombinator.com",
		"t.co/abc":                          "t.co",
		"$direct":                           "",
		"":                                  "",
		"https://example.com/other":         "",
	}
	for in, want := range cases {
		if got := ReferrerHost(in, "example.com"); got != want {
			t.Errorf("ReferrerHost(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestTruncateKeepsUTF8(t *testing.T) {
	s := truncate("ab€", 3)
	if s != "ab" {
		t.Fatalf("got %q", s)
	}
}
