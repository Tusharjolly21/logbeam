package sources

import (
	"archive/zip"
	"bytes"
	"errors"
	"io"
	"sort"
	"strings"
	"testing"
)

// plausibleZip builds an export ZIP from file name -> CSV content.
func plausibleZip(t *testing.T, files map[string]string) *bytes.Reader {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	names := make([]string, 0, len(files))
	for n := range files {
		names = append(names, n)
	}
	sort.Strings(names)
	for _, n := range names {
		w, err := zw.Create(n)
		if err != nil {
			t.Fatal(err)
		}
		w.Write([]byte(files[n]))
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	return bytes.NewReader(buf.Bytes())
}

func readAllDaily(t *testing.T, r DailyReader) (cells []DailyCell, skipped int) {
	t.Helper()
	for {
		c, ok, err := r.Next()
		if errors.Is(err, io.EOF) {
			return cells, skipped
		}
		if err != nil {
			t.Fatal(err)
		}
		if !ok {
			skipped++
			continue
		}
		cells = append(cells, c...)
	}
}

const visitorsCSV = "date,visitors,pageviews,bounces,visits,visit_duration\n" +
	"2024-01-02,10,30,4,12,600\n" +
	"2024-01-01,5,9,2,6,120\n"

func TestPlausibleMapsEveryTableToLogBeamTerms(t *testing.T) {
	z := plausibleZip(t, map[string]string{
		"imported_visitors_20240101_20240102.csv": visitorsCSV,
		"imported_pages_20240101_20240102.csv": "date,hostname,page,visits,visitors,pageviews,total_scroll_depth\n" +
			"2024-01-01,example.com,/pricing?ref=x,3,3,4,0\n",
		"imported_entry_pages_20240101_20240102.csv": "date,entry_page,visitors,entrances,visit_duration,bounces,pageviews\n" +
			"2024-01-01,/,4,5,100,2,8\n",
		"imported_exit_pages_20240101_20240102.csv": "date,exit_page,visitors,visit_duration,exits,bounces,pageviews\n" +
			"2024-01-01,/bye,2,50,2,1,3\n",
		"imported_sources_20240101_20240102.csv": "date,source,referrer,utm_source,utm_medium,utm_campaign,utm_content,utm_term,pageviews,visitors,visits,visit_duration,bounces\n" +
			"2024-01-01,Hacker News,news.ycombinator.com/item?id=1,,,,,,5,2,2,60,1\n" +
			"2024-01-01,Google,,,,,,,3,1,1,0,1\n" +
			"2024-01-01,Direct / None,,newsletter,email,launch,,,1,1,1,0,1\n" +
			"2024-01-01,Example,example.com/page,,,,,,1,1,1,0,1\n",
		"imported_locations_20240101_20240102.csv": "date,country,region,city,visitors,visits,visit_duration,bounces,pageviews\n" +
			"2024-01-01,de,DE-BE,2950159,3,3,30,1,4\n" +
			"2024-01-01,ZZ,,0,1,1,0,1,1\n",
		"imported_devices_20240101_20240102.csv":           "date,device,visitors,visits,visit_duration,bounces,pageviews\n2024-01-01,Laptop,2,2,0,1,2\n",
		"imported_browsers_20240101_20240102.csv":          "date,browser,browser_version,visitors,visits,visit_duration,bounces,pageviews\n2024-01-01,Microsoft Edge,120,1,1,0,1,1\n2024-01-01,(not set),,1,1,0,1,1\n",
		"imported_operating_systems_20240101_20240102.csv": "date,operating_system,operating_system_version,visitors,visits,visit_duration,bounces,pageviews\n2024-01-01,Mac,14,2,2,0,1,2\n2024-01-01,GNU/Linux,,1,1,0,1,1\n",
		"imported_custom_events_20240101_20240102.csv":     "date,name,link_url,path,visitors,events\n2024-01-01,Signed up!,,,2,3\n2024-01-01,!!!,,,1,1\n2024-01-01,Outbound Link: Click,https://x.com,/,1,1\n",
		"imported_custom_props_20240101_20240102.csv":      "date,name,value\n2024-01-01,plan,pro\n",
	})
	r, err := NewPlausible(z, z.Size(), "example.com")
	if err != nil {
		t.Fatal(err)
	}
	first, last, ok, err := r.Span()
	if err != nil || !ok || first != "2024-01-01" || last != "2024-01-02" {
		t.Fatalf("span %s %s %v %v", first, last, ok, err)
	}
	cells, skipped := readAllDaily(t, r)
	if skipped != 0 {
		t.Fatalf("skipped %d", skipped)
	}
	// The totals file is read first.
	if cells[0] != (DailyCell{Date: "2024-01-02", Dimension: "total", Visitors: 10, Pageviews: 30, Visits: 12, Bounces: 4, VisitDuration: 600}) {
		t.Fatalf("first cell %+v", cells[0])
	}
	keys := map[string][]string{}
	for _, c := range cells {
		keys[c.Dimension] = append(keys[c.Dimension], c.Key)
	}
	want := map[string]string{
		"total":        ",",
		"page":         "/pricing",
		"entry_page":   "/",
		"exit_page":    "/bye",
		"source":       "news.ycombinator.com,google.com,,",
		"utm_source":   ",,newsletter,",
		"utm_medium":   ",,email,",
		"utm_campaign": ",,launch,",
		"country":      "DE,",
		"device":       "desktop",
		"browser":      "Edge,",
		"os":           "macOS,Linux",
		"event":        "Signed_up,Outbound_Link_Click",
	}
	for dim, w := range want {
		if got := strings.Join(keys[dim], ","); got != w {
			t.Errorf("%s keys %q, want %q", dim, got, w)
		}
	}
	if len(keys) != len(want) {
		t.Errorf("dimensions %v", keys)
	}
	for _, c := range cells {
		switch {
		case c.Dimension == "entry_page" && (c.Visits != 5 || c.Bounces != 2 || c.Pageviews != 8):
			t.Errorf("entrances are visits: %+v", c)
		case c.Dimension == "exit_page" && c.Visits != 2:
			t.Errorf("exits are visits: %+v", c)
		case c.Key == "Signed_up" && (c.Events != 3 || c.Visitors != 2 || c.Pageviews != 0):
			t.Errorf("event %+v", c)
		case c.Dimension == "page" && (c.Visits != 3 || c.Pageviews != 4):
			t.Errorf("page %+v", c)
		}
	}
}

func TestPlausibleSkipsUnreadableLines(t *testing.T) {
	z := plausibleZip(t, map[string]string{
		"export/imported_visitors_20240101_20240103.csv": "\ufeffdate,visitors,pageviews,bounces,visits,visit_duration\n" +
			"2024-01-01,1,1,1,1,0\n" +
			"not a day,1,1,1,1,0\n" +
			"2024-01-02,-3,1,1,1,0\n" +
			"2024-01-03,2.0,,,,\n",
	})
	r, err := NewPlausible(z, z.Size(), "example.com")
	if err != nil {
		t.Fatal(err)
	}
	cells, skipped := readAllDaily(t, r)
	if skipped != 2 || len(cells) != 2 || cells[1] != (DailyCell{Date: "2024-01-03", Dimension: "total", Visitors: 2}) {
		t.Fatalf("cells %+v skipped %d", cells, skipped)
	}
}

func TestPlausibleRejectsOtherFiles(t *testing.T) {
	cases := map[string]struct {
		body []byte
		want string
	}{
		"not a zip":   {[]byte("date,visitors\n"), "not a ZIP file"},
		"no totals":   {zipBytes(t, map[string]string{"imported_pages_20240101_20240102.csv": "date,page,visitors\n"}), "no imported_visitors file"},
		"other files": {zipBytes(t, map[string]string{"events.csv": "a,b\n"}), "no imported_visitors file"},
	}
	for name, c := range cases {
		_, err := NewPlausible(bytes.NewReader(c.body), int64(len(c.body)), "example.com")
		if !IsFormat(err) || !strings.Contains(err.Error(), c.want) {
			t.Errorf("%s: %v", name, err)
		}
	}

	z := plausibleZip(t, map[string]string{
		"imported_visitors_20240101_20240102.csv": visitorsCSV,
		"imported_pages_20240101_20240102.csv":    "date,hostname,visitors\n2024-01-01,example.com,1\n",
	})
	r, err := NewPlausible(z, z.Size(), "example.com")
	if err != nil {
		t.Fatal(err)
	}
	for {
		_, _, err = r.Next()
		if err != nil {
			break
		}
	}
	if !IsFormat(err) || !strings.Contains(err.Error(), "imported_pages_20240101_20240102.csv has no page column") {
		t.Fatalf("got %v", err)
	}
}

func zipBytes(t *testing.T, files map[string]string) []byte {
	z := plausibleZip(t, files)
	b, _ := io.ReadAll(z)
	return b
}

func TestPlausibleSource(t *testing.T) {
	cases := []struct{ source, referrer, want string }{
		{"Direct / None", "", ""},
		{"", "", ""},
		{"Google", "", "google.com"},
		{"Twitter", "t.co/abc", "t.co"},
		{"Hacker News", "https://news.ycombinator.com/item", "news.ycombinator.com"},
		{"Example", "example.com/blog", ""}, // the site referred itself
		{"blog.example.org", "", "blog.example.org"},
		{"Newsletter", "", "Newsletter"},
	}
	for _, c := range cases {
		if got := plausibleSource(c.source, c.referrer, "example.com"); got != c.want {
			t.Errorf("plausibleSource(%q, %q) = %q, want %q", c.source, c.referrer, got, c.want)
		}
	}
}
