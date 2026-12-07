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

	"github.com/Tusharjolly21/logbeam/services/crawlerd/internal/ingest"
)

// ClickHouse inserts crawler rows over the HTTP interface, the same way the collector inserts events.
type ClickHouse struct {
	URL      string
	User     string
	Password string
	Database string
	Client   *http.Client
}

// Insert sends the rows as one JSONEachRow batch. A non-2xx answer is an error so the caller retries.
func (c *ClickHouse) Insert(ctx context.Context, rows []ingest.Row) error {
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
	db := c.Database
	if db == "" {
		db = "logbeam"
	}
	q := url.Values{"query": {"INSERT INTO " + db + ".crawler_requests FORMAT JSONEachRow"}}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.URL+"/?"+q.Encode(), &buf)
	if err != nil {
		return err
	}
	req.SetBasicAuth(c.User, c.Password)
	req.Header.Set("Content-Type", "text/plain")
	client := c.Client
	if client == nil {
		client = http.DefaultClient
	}
	res, err := client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode/100 != 2 {
		msg, _ := io.ReadAll(io.LimitReader(res.Body, 512))
		return fmt.Errorf("clickhouse insert failed: %d %s", res.StatusCode, bytes.TrimSpace(msg))
	}
	return nil
}
