package sources

import (
	"archive/zip"
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"path"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/Tusharjolly21/logbeam/services/importd/internal/normalize"
)

// DailyCell is one day's numbers for one value of one dimension, in LogBeam's terms
// (db/clickhouse/004_imported_daily.sql). Dimension "total" has the key "".
type DailyCell struct {
	Date          string // YYYY-MM-DD
	Dimension     string
	Key           string
	Visitors      uint64
	Pageviews     uint64
	Visits        uint64
	Bounces       uint64
	VisitDuration uint64 // seconds, summed over the visits
	Events        uint64
}

// DailyReader yields daily totals. Next returns (cells, true, nil) for a line that was read (a line can feed
// several dimensions, or none), (nil, false, nil) for a line that could not be read (skipped and counted),
// and io.EOF at the end. Any other error stops the import.
type DailyReader interface {
	// Span is the first and last day of the export's totals. ok is false when it has no days.
	Span() (first, last string, ok bool, err error)
	Next() ([]DailyCell, bool, error)
}

// plausibleTable says how one of Plausible's CSV files maps to LogBeam dimensions.
type plausibleTable struct {
	// key is the column holding the value ("" for the totals file).
	key string
	// required columns besides date, visitors and key. Missing optional counters read as 0.
	required []string
	// visits names the column counting visits (Plausible calls it entrances and exits on those files).
	visits string
	cells  func(p *plausible, rec func(string) string, m DailyCell) []DailyCell
}

// Plausible names its files imported_<table>_<first day>_<last day>.csv (plausible.io/docs/csv-import).
var plausibleFile = regexp.MustCompile(`^(imported_[a-z_]+?)_\d{8}_\d{8}\.csv$`)

var plausibleTables = map[string]plausibleTable{
	"imported_visitors": {visits: "visits", cells: func(_ *plausible, _ func(string) string, m DailyCell) []DailyCell {
		return []DailyCell{with(m, "total", "")}
	}},
	"imported_pages": {key: "page", visits: "visits", cells: func(_ *plausible, rec func(string) string, m DailyCell) []DailyCell {
		return []DailyCell{with(m, "page", cleanPath(rec("page")))}
	}},
	"imported_entry_pages": {key: "entry_page", visits: "entrances", cells: func(_ *plausible, rec func(string) string, m DailyCell) []DailyCell {
		return []DailyCell{with(m, "entry_page", cleanPath(rec("entry_page")))}
	}},
	"imported_exit_pages": {key: "exit_page", visits: "exits", cells: func(_ *plausible, rec func(string) string, m DailyCell) []DailyCell {
		return []DailyCell{with(m, "exit_page", cleanPath(rec("exit_page")))}
	}},
	"imported_sources": {key: "source", visits: "visits", cells: func(p *plausible, rec func(string) string, m DailyCell) []DailyCell {
		return []DailyCell{
			with(m, "source", plausibleSource(rec("source"), rec("referrer"), p.siteHost)),
			with(m, "utm_source", tag(rec("utm_source"))),
			with(m, "utm_medium", tag(rec("utm_medium"))),
			with(m, "utm_campaign", tag(rec("utm_campaign"))),
		}
	}},
	"imported_locations": {key: "country", visits: "visits", cells: func(_ *plausible, rec func(string) string, m DailyCell) []DailyCell {
		c := normalize.Country(rec("country"))
		if c == "ZZ" || c == "XX" {
			c = ""
		}
		return []DailyCell{with(m, "country", c)}
	}},
	"imported_devices": {key: "device", visits: "visits", cells: func(_ *plausible, rec func(string) string, m DailyCell) []DailyCell {
		return []DailyCell{with(m, "device", normalize.Device(rec("device")))}
	}},
	"imported_browsers": {key: "browser", visits: "visits", cells: func(_ *plausible, rec func(string) string, m DailyCell) []DailyCell {
		return []DailyCell{with(m, "browser", normalize.Browser(notSet(rec("browser"))))}
	}},
	"imported_operating_systems": {key: "operating_system", visits: "visits", cells: func(_ *plausible, rec func(string) string, m DailyCell) []DailyCell {
		return []DailyCell{with(m, "os", normalize.OS(notSet(rec("operating_system"))))}
	}},
	"imported_custom_events": {key: "name", required: []string{"events"}, cells: func(_ *plausible, rec func(string) string, m DailyCell) []DailyCell {
		// Plausible's built-in goals read "Outbound Link: Click"; "Outbound_Link_Click" reads better than "Outbound_Link:_Click".
		name := EventName(strings.ReplaceAll(rec("name"), ": ", " "))
		if name == "" {
			return nil
		}
		m.Pageviews, m.Visits, m.Bounces, m.VisitDuration = 0, 0, 0, 0
		return []DailyCell{with(m, "event", name)}
	}},
}

func with(m DailyCell, dimension, key string) DailyCell {
	m.Dimension, m.Key = dimension, key
	return m
}

// notSet maps Plausible's placeholder for an unknown value to empty, so it groups with LogBeam's own unknowns.
func notSet(s string) string {
	if strings.EqualFold(strings.TrimSpace(s), "(not set)") {
		return ""
	}
	return s
}

func tag(s string) string {
	s = strings.TrimSpace(notSet(s))
	if len(s) > 200 {
		s = s[:200]
	}
	return strings.ToValidUTF8(s, "")
}

func cleanPath(p string) string {
	p = strings.TrimSpace(p)
	if p == "" {
		return "/"
	}
	return normalize.PageFromParts("", p, "").Path
}

// plausibleSourceHosts maps the names Plausible gives well-known referrers to the host LogBeam stores
// for them, for rows whose referrer column is empty (data Plausible itself imported from Google Analytics).
var plausibleSourceHosts = map[string]string{
	"google": "google.com", "bing": "bing.com", "duckduckgo": "duckduckgo.com", "yahoo!": "search.yahoo.com",
	"yahoo": "search.yahoo.com", "ecosia": "ecosia.org", "baidu": "baidu.com", "yandex": "yandex.ru",
	"brave": "search.brave.com", "startpage": "startpage.com", "qwant": "qwant.com",
	"facebook": "facebook.com", "twitter": "t.co", "x": "t.co", "linkedin": "linkedin.com", "reddit": "reddit.com",
	"youtube": "youtube.com", "instagram": "instagram.com", "pinterest": "pinterest.com", "tiktok": "tiktok.com",
	"hacker news": "news.ycombinator.com", "product hunt": "producthunt.com", "github": "github.com",
	"medium": "medium.com", "substack": "substack.com", "stack overflow": "stackoverflow.com",
	"wikipedia": "wikipedia.org", "quora": "quora.com", "telegram": "t.me", "whatsapp": "whatsapp.com",
	"discord": "discord.com", "slack": "slack.com", "bluesky": "bsky.app", "threads": "threads.net",
	"mastodon": "mastodon.social", "chatgpt": "chatgpt.com", "perplexity": "perplexity.ai", "claude": "claude.ai",
	"gemini": "gemini.google.com", "copilot": "copilot.microsoft.com",
}

// plausibleSource is the referrer host LogBeam would have stored: from the referrer column when Plausible
// kept it, else from the source name. Direct visits are "".
func plausibleSource(source, referrer, siteHost string) string {
	if strings.TrimSpace(referrer) != "" {
		return normalize.ReferrerHost(referrer, siteHost) // "" when the site referred itself
	}
	s := strings.TrimSpace(notSet(source))
	if s == "" || strings.EqualFold(s, "Direct / None") {
		return ""
	}
	if host, ok := plausibleSourceHosts[strings.ToLower(s)]; ok {
		return host
	}
	if strings.Contains(s, ".") && !strings.Contains(s, " ") {
		return normalize.ReferrerHost(s, siteHost)
	}
	return tag(s)
}

type plausibleFileRef struct {
	table string
	file  *zip.File
}

type plausible struct {
	files    []plausibleFileRef
	siteHost string

	cur    *guardedCSV
	closer io.Closer
	table  plausibleTable
	col    map[string]int
	idx    int
}

// NewPlausible opens Plausible's CSV export: the ZIP file as downloaded from Site settings, Imports & Exports.
// siteHost tells referrals from the site itself apart from real ones.
func NewPlausible(r io.ReaderAt, size int64, siteHost string) (DailyReader, error) {
	zr, err := zip.NewReader(r, size)
	if err != nil {
		return nil, &ErrFormat{Msg: "the file is not a ZIP file. Upload the ZIP Plausible's export sends you, without unpacking it"}
	}
	p := &plausible{siteHost: strings.ToLower(siteHost)}
	hasTotals := false
	for _, f := range zr.File {
		m := plausibleFile.FindStringSubmatch(path.Base(f.Name))
		if m == nil || f.FileInfo().IsDir() {
			continue
		}
		if _, ok := plausibleTables[m[1]]; !ok {
			continue // custom properties and tables LogBeam has no report for
		}
		p.files = append(p.files, plausibleFileRef{table: m[1], file: f})
		hasTotals = hasTotals || m[1] == "imported_visitors"
	}
	if !hasTotals {
		return nil, &ErrFormat{Msg: "the ZIP has no imported_visitors file, so it is not a Plausible CSV export"}
	}
	// archive/zip stops an entry that inflates past its declared size, so the declared sizes bound what is read.
	var unpacked uint64
	for _, ref := range p.files {
		unpacked += ref.file.UncompressedSize64
		if ref.file.UncompressedSize64 > uint64(MaxUnpackedBytes) || unpacked > uint64(MaxUnpackedBytes) {
			return nil, ErrUnpackedTooLarge
		}
	}
	// The totals file first, so the page shows days as soon as possible; the rest in name order.
	sort.SliceStable(p.files, func(i, j int) bool {
		a, b := p.files[i], p.files[j]
		if (a.table == "imported_visitors") != (b.table == "imported_visitors") {
			return a.table == "imported_visitors"
		}
		return a.file.Name < b.file.Name
	})
	return p, nil
}

func (p *plausible) Span() (first, last string, ok bool, err error) {
	for _, ref := range p.files {
		if ref.table != "imported_visitors" {
			continue
		}
		rc, err := ref.file.Open()
		if err != nil {
			return "", "", false, &ErrFormat{Msg: fmt.Sprintf("the file %s could not be read from the ZIP", path.Base(ref.file.Name))}
		}
		cr, col, err := openCSV(rc, ref, plausibleTables[ref.table])
		if err != nil {
			rc.Close()
			return "", "", false, err
		}
		for {
			rec, err := cr.Read()
			if errors.Is(err, io.EOF) {
				break
			}
			if err != nil {
				var pe *csv.ParseError
				if errors.As(err, &pe) {
					continue
				}
				rc.Close()
				return "", "", false, err
			}
			d, good := day(field(rec, col, "date"))
			if !good {
				continue
			}
			if !ok || d < first {
				first = d
			}
			if !ok || d > last {
				last = d
			}
			ok = true
		}
		rc.Close()
	}
	return first, last, ok, nil
}

func (p *plausible) Next() ([]DailyCell, bool, error) {
	for {
		if p.cur == nil {
			if p.idx >= len(p.files) {
				return nil, false, io.EOF
			}
			ref := p.files[p.idx]
			p.idx++
			rc, err := ref.file.Open()
			if err != nil {
				return nil, false, &ErrFormat{Msg: fmt.Sprintf("the file %s could not be read from the ZIP", path.Base(ref.file.Name))}
			}
			cr, col, err := openCSV(rc, ref, plausibleTables[ref.table])
			if err != nil {
				rc.Close()
				return nil, false, err
			}
			p.cur, p.closer, p.col, p.table = cr, rc, col, plausibleTables[ref.table]
		}
		rec, err := p.cur.Read()
		if errors.Is(err, io.EOF) {
			p.closer.Close()
			p.cur, p.closer = nil, nil
			continue
		}
		var pe *csv.ParseError
		if errors.As(err, &pe) {
			return nil, false, nil
		}
		if errors.Is(err, zip.ErrChecksum) || errors.Is(err, zip.ErrFormat) || errors.Is(err, io.ErrUnexpectedEOF) {
			return nil, false, &ErrFormat{Msg: "the ZIP file is damaged. Download the export from Plausible again"}
		}
		if err != nil {
			return nil, false, err
		}
		return p.cells(rec)
	}
}

func (p *plausible) cells(rec []string) ([]DailyCell, bool, error) {
	get := func(name string) string { return field(rec, p.col, name) }
	d, ok := day(get("date"))
	if !ok {
		return nil, false, nil
	}
	m := DailyCell{Date: d}
	for _, c := range []struct {
		dst  *uint64
		name string
	}{
		{&m.Visitors, "visitors"}, {&m.Pageviews, "pageviews"}, {&m.Visits, p.table.visits},
		{&m.Bounces, "bounces"}, {&m.VisitDuration, "visit_duration"}, {&m.Events, "events"},
	} {
		if c.name == "" {
			continue
		}
		v, ok := count(get(c.name))
		if !ok {
			return nil, false, nil
		}
		*c.dst = v
	}
	return p.table.cells(p, get, m), true, nil
}

func openCSV(r io.Reader, ref plausibleFileRef, t plausibleTable) (*guardedCSV, map[string]int, error) {
	cr := newGuardedCSV(r)
	cr.FieldsPerRecord = -1
	cr.ReuseRecord = true
	name := path.Base(ref.file.Name)
	header, err := cr.Read()
	if errors.Is(err, io.EOF) {
		return nil, nil, &ErrFormat{Msg: fmt.Sprintf("the file %s in the ZIP is empty", name)}
	}
	var pe *csv.ParseError
	if errors.As(err, &pe) {
		return nil, nil, &ErrFormat{Msg: fmt.Sprintf("the file %s in the ZIP is not a CSV file", name)}
	}
	if err != nil {
		return nil, nil, err
	}
	col := map[string]int{}
	for i, h := range header {
		col[strings.ToLower(strings.TrimSpace(strings.TrimPrefix(h, "\ufeff")))] = i
	}
	need := append([]string{"date", "visitors"}, t.required...)
	if t.key != "" {
		need = append(need, t.key)
	}
	for _, c := range need {
		if _, ok := col[c]; !ok {
			return nil, nil, &ErrFormat{Msg: fmt.Sprintf("the file %s has no %s column, so it is not from Plausible's CSV export", name, c)}
		}
	}
	return cr, col, nil
}

func field(rec []string, col map[string]int, name string) string {
	if i, ok := col[name]; ok && i < len(rec) {
		return rec[i]
	}
	return ""
}

func day(s string) (string, bool) {
	s = strings.TrimSpace(s)
	if len(s) > 10 {
		s = s[:10] // a date written with a time
	}
	if _, err := time.Parse("2006-01-02", s); err != nil {
		return "", false
	}
	return s, true
}

// count reads a counter; an empty or missing cell is 0. Decimals (some exports write 12.0) are truncated.
func count(s string) (uint64, bool) {
	s = strings.TrimSpace(s)
	if s == "" {
		return 0, true
	}
	if v, err := strconv.ParseUint(s, 10, 64); err == nil {
		return v, true
	}
	f, err := strconv.ParseFloat(s, 64)
	if err != nil || f < 0 || f > 1e15 {
		return 0, false
	}
	return uint64(f), true
}
