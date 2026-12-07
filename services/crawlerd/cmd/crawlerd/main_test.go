package main

import (
	"strings"
	"testing"
	"time"
)

func env(m map[string]string) func(string) string { return func(k string) string { return m[k] } }

func TestLoadConfig(t *testing.T) {
	cfg, err := loadConfig(env(map[string]string{"DATABASE_URL": "postgres://x", "CLICKHOUSE_URL": "http://ch:8123"}))
	if err != nil {
		t.Fatal(err)
	}
	if cfg.port != "8788" || cfg.clickhouse.User != "default" || cfg.clickhouse.Database != "logbeam" || cfg.cacheTTL != time.Minute {
		t.Fatalf("%+v", cfg)
	}
}

func TestLoadConfigErrors(t *testing.T) {
	cases := map[string]map[string]string{
		"DATABASE_URL":         {"CLICKHOUSE_URL": "http://ch"},
		"CLICKHOUSE_URL":       {"DATABASE_URL": "postgres://x"},
		"LOGBEAM_KEY_CACHE_MS": {"DATABASE_URL": "postgres://x", "CLICKHOUSE_URL": "http://ch", "LOGBEAM_KEY_CACHE_MS": "soon"},
	}
	for want, m := range cases {
		if _, err := loadConfig(env(m)); err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("want error mentioning %s, got %v", want, err)
		}
	}
}
