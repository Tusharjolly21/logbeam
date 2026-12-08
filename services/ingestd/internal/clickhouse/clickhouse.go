// Package clickhouse writes event rows over ClickHouse's HTTP interface.
package clickhouse

import (
	"bytes"
	"compress/gzip"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"

	"github.com/Tusharjolly21/logbeam/services/ingestd/internal/event"
)

// Client inserts into <Database>.events.
type Client struct {
	URL      string
	User     string
	Password string
	Database string
	HTTP     *http.Client
}

// InsertError is a failed insert. Status is 0 when ClickHouse never answered (network error, timeout).
type InsertError struct {
	Status int
	Detail string
}

func (e *InsertError) Error() string {
	if e.Status == 0 {
		return "clickhouse insert failed: " + e.Detail
	}
	return fmt.Sprintf("clickhouse insert failed: %d %s", e.Status, e.Detail)
}

// Rejected reports whether ClickHouse refused the rows themselves (a 4xx other than auth, timeout or
// rate limits). Sending the same rows again would fail again; anything else is worth retrying.
func (e *InsertError) Rejected() bool {
	switch e.Status {
	case 401, 403, 408, 429:
		return false
	}
	return e.Status >= 400 && e.Status < 500
}

// IsRejected reports whether err is an InsertError that Rejected.
func IsRejected(err error) bool {
	var ie *InsertError
	return errors.As(err, &ie) && ie.Rejected()
}

// Insert writes rows as one gzip-compressed JSONEachRow batch. Async inserts with a wait keep ClickHouse
// from making a part per small batch while a 2xx still means "stored". Retried rows keep their event_id,
// and every report counts each id once, so a duplicate write is harmless.
func (c *Client) Insert(ctx context.Context, rows []event.Row) error {
	if len(rows) == 0 {
		return nil
	}
	var body bytes.Buffer
	zw := gzip.NewWriter(&body)
	enc := json.NewEncoder(zw)
	for i := range rows {
		if err := enc.Encode(&rows[i]); err != nil {
			return err
		}
	}
	if err := zw.Close(); err != nil {
		return err
	}
	db := c.Database
	if db == "" {
		db = "logbeam"
	}
	q := url.Values{
		"query":                 {"INSERT INTO " + db + ".events FORMAT JSONEachRow"},
		"async_insert":          {"1"},
		"wait_for_async_insert": {"1"},
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, strings.TrimRight(c.URL, "/")+"/?"+q.Encode(), &body)
	if err != nil {
		return err
	}
	req.SetBasicAuth(c.User, c.Password)
	req.Header.Set("Content-Type", "text/plain")
	req.Header.Set("Content-Encoding", "gzip")
	client := c.HTTP
	if client == nil {
		client = http.DefaultClient
	}
	res, err := client.Do(req)
	if err != nil {
		return &InsertError{Detail: err.Error()}
	}
	defer res.Body.Close()
	if res.StatusCode/100 != 2 {
		msg, _ := io.ReadAll(io.LimitReader(res.Body, 512))
		// The first line names the problem (a bad column value, an unknown table) without the rest of the stack.
		first, _, _ := strings.Cut(strings.TrimSpace(string(msg)), "\n")
		return &InsertError{Status: res.StatusCode, Detail: first}
	}
	_, _ = io.Copy(io.Discard, res.Body)
	return nil
}
