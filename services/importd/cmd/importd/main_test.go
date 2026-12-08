package main

import (
	"strings"
	"testing"
)

func TestLoadConfig(t *testing.T) {
	env := map[string]string{
		"DATABASE_URL": "postgres://x", "CLICKHOUSE_URL": "http://ch:8123",
		"LOGBEAM_IMPORT_SECRET": strings.Repeat("s", 32), "LOGBEAM_APP_ORIGINS": "https://logbeam.io/, http://localhost:3000",
	}
	get := func(k string) string { return env[k] }
	cfg, err := loadConfig(get)
	if err != nil || cfg.port != "8789" || len(cfg.origins) != 2 || cfg.origins[0] != "https://logbeam.io" || cfg.clickhouse.Database != "logbeam" {
		t.Fatalf("%+v %v", cfg, err)
	}
	for _, k := range []string{"DATABASE_URL", "CLICKHOUSE_URL", "LOGBEAM_IMPORT_SECRET", "LOGBEAM_APP_ORIGINS"} {
		saved := env[k]
		env[k] = ""
		if _, err := loadConfig(get); err == nil || !strings.Contains(err.Error(), k) {
			t.Errorf("missing %s: %v", k, err)
		}
		env[k] = saved
	}
	env["LOGBEAM_IMPORT_SECRET"] = "short"
	if _, err := loadConfig(get); err == nil {
		t.Error("short secret accepted")
	}
	env["LOGBEAM_IMPORT_SECRET"] = strings.Repeat("s", 32)
	if cfg.maxBytes != 0 {
		t.Errorf("max bytes without setting = %d, want 0 (handler default)", cfg.maxBytes)
	}
	env["LOGBEAM_IMPORT_MAX_MB"] = "20"
	if cfg, err := loadConfig(get); err != nil || cfg.maxBytes != 20<<20 {
		t.Errorf("max 20 MB: %d %v", cfg.maxBytes, err)
	}
	for _, bad := range []string{"0", "-1", "lots", "99999"} {
		env["LOGBEAM_IMPORT_MAX_MB"] = bad
		if _, err := loadConfig(get); err == nil {
			t.Errorf("LOGBEAM_IMPORT_MAX_MB=%q accepted", bad)
		}
	}
}
