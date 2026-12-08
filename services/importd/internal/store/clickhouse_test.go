package store

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/Tusharjolly21/logbeam/services/importd/internal/daily"
	"github.com/Tusharjolly21/logbeam/services/importd/internal/importer"
)

func fakeCH(t *testing.T, answer string, status int, seen *[]string) *ClickHouse {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		user, pass, _ := r.BasicAuth()
		*seen = append(*seen, user+":"+pass+" "+r.URL.Query().Get("query")+" site="+r.URL.Query().Get("param_site")+" "+string(body))
		w.WriteHeader(status)
		_, _ = w.Write([]byte(answer))
	}))
	t.Cleanup(srv.Close)
	return &ClickHouse{URL: srv.URL, User: "importer", Password: "pw"}
}

func TestInsertSendsJSONEachRow(t *testing.T) {
	var seen []string
	ch := fakeCH(t, "", 200, &seen)
	err := ch.Insert(context.Background(), []importer.Row{{EventID: "e1", SiteID: "s1", ImportID: "imp_1", UTM: map[string]string{}}, {EventID: "e2"}})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(seen[0], "importer:pw INSERT INTO logbeam.events FORMAT JSONEachRow") || strings.Count(seen[0], "\n") != 2 || !strings.Contains(seen[0], `"import_id":"imp_1"`) {
		t.Fatalf("request %q", seen[0])
	}
	if err := ch.Insert(context.Background(), nil); err != nil || len(seen) != 1 {
		t.Fatal("empty insert should not call ClickHouse")
	}
}

func TestInsertReportsFailures(t *testing.T) {
	var seen []string
	if err := fakeCH(t, "Code: 241. Memory limit", 500, &seen).Insert(context.Background(), []importer.Row{{}}); err == nil || !strings.Contains(err.Error(), "500") {
		t.Fatalf("got %v", err)
	}
}

func TestCutoff(t *testing.T) {
	var seen []string
	got, err := fakeCH(t, "42\t1793750400\n", 200, &seen).Cutoff(context.Background(), "s1")
	if err != nil || !got.Equal(time.Date(2026, 11, 4, 0, 0, 0, 0, time.UTC)) {
		t.Fatalf("got %v %v", got, err)
	}
	if !strings.Contains(seen[0], "import_id = ''") || !strings.Contains(seen[0], "site=s1") {
		t.Fatalf("query %q", seen[0])
	}
	none, err := fakeCH(t, "0\t0\n", 200, &seen).Cutoff(context.Background(), "s1")
	if err != nil || !none.IsZero() {
		t.Fatalf("no own data: %v %v", none, err)
	}
	if _, err := fakeCH(t, "garbage", 200, &seen).Cutoff(context.Background(), "s1"); err == nil {
		t.Fatal("accepted garbage")
	}
}

func TestInsertDailySendsJSONEachRow(t *testing.T) {
	var seen []string
	ch := fakeCH(t, "", 200, &seen)
	err := ch.InsertDaily(context.Background(), []daily.Row{{SiteID: "s1", ImportID: "imp_1", Date: "2024-01-01", Dimension: "total", Visitors: 3}})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(seen[0], "importer:pw INSERT INTO logbeam.imported_daily FORMAT JSONEachRow") || !strings.Contains(seen[0], `"date":"2024-01-01","dimension":"total","key":"","visitors":3`) {
		t.Fatalf("request %q", seen[0])
	}
	if err := ch.InsertDaily(context.Background(), nil); err != nil || len(seen) != 1 {
		t.Fatal("empty insert should not call ClickHouse")
	}
}

func TestCoveredDays(t *testing.T) {
	var params []string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		params = append(params, q.Get("param_site"), q.Get("param_tz"), q.Get("param_first"), q.Get("param_last"), q.Get("readonly"))
		if !strings.Contains(q.Get("query"), "logbeam.events") || !strings.Contains(q.Get("query"), "logbeam.imported_daily") || !strings.Contains(q.Get("query"), "toDate(ts, {tz:String})") {
			t.Errorf("query %q", q.Get("query"))
		}
		_, _ = w.Write([]byte("2024-01-02\n2024-01-05\n"))
	}))
	defer srv.Close()
	ch := &ClickHouse{URL: srv.URL}
	got, err := ch.CoveredDays(context.Background(), "s1", "Asia/Kolkata", "2024-01-01", "2024-01-31")
	if err != nil || len(got) != 2 || !got["2024-01-02"] || !got["2024-01-05"] {
		t.Fatalf("got %v %v", got, err)
	}
	if strings.Join(params, "|") != "s1|Asia/Kolkata|2024-01-01|2024-01-31|1" {
		t.Fatalf("params %v", params)
	}
}
