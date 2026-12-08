// Package store holds the adapters that talk to ClickHouse and Postgres.
package store

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/Tusharjolly21/logbeam/services/importd/internal/daily"
	"github.com/Tusharjolly21/logbeam/services/importd/internal/importer"
)

// ClickHouse writes imported rows into events over the HTTP interface, and finds where a site's own data starts.
type ClickHouse struct {
	URL      string
	User     string
	Password string
	Database string
	Client   *http.Client
}

func (c *ClickHouse) db() string {
	if c.Database == "" {
		return "logbeam"
	}
	return c.Database
}

func (c *ClickHouse) do(ctx context.Context, q url.Values, body io.Reader) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.URL+"/?"+q.Encode(), body)
	if err != nil {
		return nil, err
	}
	req.SetBasicAuth(c.User, c.Password)
	req.Header.Set("Content-Type", "text/plain")
	client := c.Client
	if client == nil {
		client = http.DefaultClient
	}
	res, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	out, _ := io.ReadAll(io.LimitReader(res.Body, 1<<16))
	if res.StatusCode/100 != 2 {
		return nil, fmt.Errorf("clickhouse: %d %s", res.StatusCode, bytes.TrimSpace(out[:min(len(out), 512)]))
	}
	return out, nil
}

// Insert implements importer.Sink. Batches are large, so a plain INSERT (one part per batch) is right here;
// async inserts are for the collector's many small writes.
func (c *ClickHouse) Insert(ctx context.Context, rows []importer.Row) error {
	if len(rows) == 0 {
		return nil
	}
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	for _, r := range rows {
		if err := enc.Encode(r); err != nil {
			return err
		}
	}
	_, err := c.do(ctx, url.Values{"query": {"INSERT INTO " + c.db() + ".events FORMAT JSONEachRow"}}, &buf)
	return err
}

// Cutoff is the start (UTC) of the first day the site has events LogBeam collected itself, or zero when
// it has none. Imported rows on or after it are left out.
func (c *ClickHouse) Cutoff(ctx context.Context, siteID string) (time.Time, error) {
	q := url.Values{
		"query":      {"SELECT count(), toUnixTimestamp(toStartOfDay(min(ts))) FROM " + c.db() + ".events WHERE site_id = {site:String} AND import_id = '' FORMAT TabSeparated"},
		"param_site": {siteID},
		"readonly":   {"1"},
	}
	out, err := c.do(ctx, q, nil)
	if err != nil {
		return time.Time{}, err
	}
	fields := strings.Fields(string(out))
	if len(fields) != 2 {
		return time.Time{}, fmt.Errorf("clickhouse: unexpected answer %q", out)
	}
	if fields[0] == "0" {
		return time.Time{}, nil
	}
	sec, err := strconv.ParseInt(fields[1], 10, 64)
	if err != nil {
		return time.Time{}, err
	}
	return time.Unix(sec, 0).UTC(), nil
}

// InsertDaily implements daily.Sink: imported totals go to imported_daily (db/clickhouse/004_imported_daily.sql).
func (c *ClickHouse) InsertDaily(ctx context.Context, rows []daily.Row) error {
	if len(rows) == 0 {
		return nil
	}
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	for _, r := range rows {
		if err := enc.Encode(r); err != nil {
			return err
		}
	}
	_, err := c.do(ctx, url.Values{"query": {"INSERT INTO " + c.db() + ".imported_daily FORMAT JSONEachRow"}}, &buf)
	return err
}

// CoveredDays implements daily.Sink: the site's own days from first to last (inclusive) that have events,
// collected or imported, or imported totals. Days are counted in the site's time zone, like the dashboard.
func (c *ClickHouse) CoveredDays(ctx context.Context, siteID, timeZone, first, last string) (map[string]bool, error) {
	db := c.db()
	q := url.Values{
		// The ts bounds take a day of slack on each side: a local day starts up to 14 hours from UTC midnight.
		"query": {"SELECT DISTINCT d FROM (" +
			"SELECT toString(toDate(ts, {tz:String})) AS d FROM " + db + ".events WHERE site_id = {site:String}" +
			" AND ts >= toDateTime64({first:Date} - 1, 3, 'UTC') AND ts < toDateTime64({last:Date} + 2, 3, 'UTC')" +
			" UNION ALL SELECT toString(date) AS d FROM " + db + ".imported_daily WHERE site_id = {site:String}" +
			" AND date BETWEEN {first:Date} AND {last:Date}" +
			") WHERE d BETWEEN {first:String} AND {last:String} FORMAT TabSeparated"},
		"param_site":  {siteID},
		"param_tz":    {timeZone},
		"param_first": {first},
		"param_last":  {last},
		"readonly":    {"1"},
	}
	out, err := c.do(ctx, q, nil)
	if err != nil {
		return nil, err
	}
	days := map[string]bool{}
	for _, line := range strings.Fields(string(out)) {
		days[line] = true
	}
	return days, nil
}
