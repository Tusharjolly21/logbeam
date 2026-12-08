package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func env(m map[string]string) func(string) string { return func(k string) string { return m[k] } }

func TestLoadConfig(t *testing.T) {
	tok := strings.Repeat("t", 32)
	cfg, err := loadConfig(env(map[string]string{"CLICKHOUSE_URL": "http://ch:8123", "INGESTD_TOKEN": tok}))
	if err != nil {
		t.Fatal(err)
	}
	if cfg.port != "8790" || cfg.clickhouse.User != "default" || cfg.clickhouse.Database != "logbeam" || cfg.token != tok {
		t.Errorf("defaults: %+v", cfg)
	}
	if _, err := loadConfig(env(map[string]string{"INGESTD_TOKEN": tok})); err == nil {
		t.Error("missing CLICKHOUSE_URL accepted")
	}
	if _, err := loadConfig(env(map[string]string{"CLICKHOUSE_URL": "http://ch:8123", "INGESTD_TOKEN": "short"})); err == nil {
		t.Error("short token accepted")
	}
}

func TestHealthz(t *testing.T) {
	cfg := config{token: strings.Repeat("t", 32)}
	rec := httptest.NewRecorder()
	newMux(&cfg, nil).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/healthz", nil))
	if rec.Code != 200 || rec.Body.String() != "ok" {
		t.Fatalf("%d %q", rec.Code, rec.Body)
	}
}
