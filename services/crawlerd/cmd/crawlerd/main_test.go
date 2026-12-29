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
	if cfg.port != "8788" || cfg.clickhouse.User != "default" || cfg.clickhouse.Database != "logbeam" {
		t.Fatalf("%+v", cfg)
	}
}

func TestKeysAreLookedUpAgainWithTheHourlyJobsUnlessTold(t *testing.T) {
	base := map[string]string{"DATABASE_URL": "postgres://x", "CLICKHOUSE_URL": "http://ch:8123"}
	now := time.Date(2026, 12, 29, 10, 30, 0, 0, time.UTC)
	cfg, err := loadConfig(env(base))
	if err != nil {
		t.Fatal(err)
	}
	if got, want := cfg.keyExpiry(now), time.Date(2026, 12, 29, 11, 6, 0, 0, time.UTC); !got.Equal(want) {
		t.Fatalf("default expiry = %s, want %s", got, want)
	}
	base["LOGBEAM_KEY_CACHE_MS"] = "60000"
	if cfg, err = loadConfig(env(base)); err != nil {
		t.Fatal(err)
	}
	if got := cfg.keyExpiry(now); !got.Equal(now.Add(time.Minute)) {
		t.Fatalf("expiry with LOGBEAM_KEY_CACHE_MS = %s", got)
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
