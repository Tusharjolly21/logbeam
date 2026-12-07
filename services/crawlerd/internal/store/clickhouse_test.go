package store

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Tusharjolly21/logbeam/services/crawlerd/internal/ingest"
)

func TestClickHouseInsertSendsJSONEachRow(t *testing.T) {
	var gotQuery, gotBody, gotUser string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotQuery = r.URL.Query().Get("query")
		gotUser, _, _ = r.BasicAuth()
		b, _ := io.ReadAll(r.Body)
		gotBody = string(b)
	}))
	defer srv.Close()
	ch := &ClickHouse{URL: srv.URL, User: "default", Database: "logbeam"}
	err := ch.Insert(context.Background(), []ingest.Row{
		{EventID: "e1", SiteID: "s", TS: "2026-12-05 10:00:00.000", Host: "example.com", Path: "/", Provider: "OpenAI", Crawler: "GPTBot", Purpose: "training", Status: 200},
		{EventID: "e2", SiteID: "s", TS: "2026-12-05 10:00:01.000", Host: "example.com", Path: "/a", Provider: "OpenAI", Crawler: "GPTBot", Purpose: "training"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if gotQuery != "INSERT INTO logbeam.crawler_requests FORMAT JSONEachRow" || gotUser != "default" {
		t.Fatalf("query %q user %q", gotQuery, gotUser)
	}
	lines := strings.Split(strings.TrimSpace(gotBody), "\n")
	if len(lines) != 2 || !strings.Contains(lines[0], `"event_id":"e1"`) || !strings.Contains(lines[0], `"status":200`) {
		t.Fatalf("body %q", gotBody)
	}
}

func TestClickHouseInsertAsksForBatchedWrites(t *testing.T) {
	var async, wait string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		async, wait = r.URL.Query().Get("async_insert"), r.URL.Query().Get("wait_for_async_insert")
	}))
	defer srv.Close()
	if err := (&ClickHouse{URL: srv.URL}).Insert(context.Background(), []ingest.Row{{EventID: "e"}}); err != nil {
		t.Fatal(err)
	}
	if async != "1" || wait != "1" {
		t.Fatalf("async_insert %q wait_for_async_insert %q", async, wait)
	}
}

func TestClickHouseInsertReportsFailures(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "Code: 60. Table does not exist", http.StatusNotFound)
	}))
	defer srv.Close()
	err := (&ClickHouse{URL: srv.URL}).Insert(context.Background(), []ingest.Row{{EventID: "e"}})
	if err == nil || !strings.Contains(err.Error(), "404") {
		t.Fatalf("err = %v", err)
	}
}

func TestClickHouseInsertSkipsEmptyBatches(t *testing.T) {
	if err := (&ClickHouse{URL: "http://127.0.0.1:1"}).Insert(context.Background(), nil); err != nil {
		t.Fatal(err)
	}
}
