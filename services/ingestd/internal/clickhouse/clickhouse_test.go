package clickhouse

import (
	"compress/gzip"
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Tusharjolly21/logbeam/services/ingestd/internal/event"
)

func TestInsertSendsCompressedJSONEachRow(t *testing.T) {
	var query, body, user, pass, encoding string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		query = r.URL.RawQuery
		encoding = r.Header.Get("Content-Encoding")
		user, pass, _ = r.BasicAuth()
		zr, err := gzip.NewReader(r.Body)
		if err != nil {
			t.Fatal(err)
		}
		b, _ := io.ReadAll(zr)
		body = string(b)
	}))
	defer srv.Close()
	c := &Client{URL: srv.URL + "/", User: "writer", Password: "pw", Database: "lb"}
	rows := []event.Row{{EventID: "a", SiteID: "s", Props: "{}"}, {EventID: "b", SiteID: "s", Props: `{"x":1}`}}
	if err := c.Insert(context.Background(), rows); err != nil {
		t.Fatal(err)
	}
	if encoding != "gzip" || user != "writer" || pass != "pw" {
		t.Errorf("encoding %q auth %q/%q", encoding, user, pass)
	}
	if !strings.Contains(query, "INSERT+INTO+lb.events+FORMAT+JSONEachRow") || !strings.Contains(query, "async_insert=1") || !strings.Contains(query, "wait_for_async_insert=1") {
		t.Errorf("query = %s", query)
	}
	lines := strings.Split(strings.TrimSpace(body), "\n")
	if len(lines) != 2 || !strings.Contains(lines[1], `"props":"{\"x\":1}"`) {
		t.Errorf("body = %s", body)
	}
}

func TestInsertSkipsEmptyBatches(t *testing.T) {
	c := &Client{URL: "http://127.0.0.1:1"}
	if err := c.Insert(context.Background(), nil); err != nil {
		t.Fatal(err)
	}
}

func TestInsertErrors(t *testing.T) {
	for _, tc := range []struct {
		status   int
		rejected bool
	}{{400, true}, {404, true}, {401, false}, {403, false}, {429, false}, {500, false}, {503, false}} {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(tc.status)
			_, _ = w.Write([]byte("Code: 27. DB::Exception: Cannot parse input\nstack trace line"))
		}))
		err := (&Client{URL: srv.URL}).Insert(context.Background(), []event.Row{{EventID: "a"}})
		srv.Close()
		var ie *InsertError
		if !errors.As(err, &ie) || ie.Status != tc.status {
			t.Fatalf("%d: err = %v", tc.status, err)
		}
		if IsRejected(err) != tc.rejected {
			t.Errorf("%d: rejected = %v", tc.status, IsRejected(err))
		}
		if strings.Contains(ie.Detail, "stack trace") {
			t.Errorf("%d: detail keeps more than the first line: %q", tc.status, ie.Detail)
		}
	}
}

func TestInsertNetworkErrorIsRetryable(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {}))
	url := srv.URL
	srv.Close()
	err := (&Client{URL: url}).Insert(context.Background(), []event.Row{{EventID: "a"}})
	var ie *InsertError
	if !errors.As(err, &ie) || ie.Status != 0 || IsRejected(err) {
		t.Fatalf("err = %v", err)
	}
}
