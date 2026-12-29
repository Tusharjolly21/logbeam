// Command crawlerd receives AI crawler requests from a site's own server and stores them.
package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Tusharjolly21/logbeam/services/crawlerd/internal/ingest"
	"github.com/Tusharjolly21/logbeam/services/crawlerd/internal/store"
)

type config struct {
	port        string
	databaseURL string
	clickhouse  store.ClickHouse
	keyExpiry   func(time.Time) time.Time
}

// keyRefreshMinute is when remembered keys are looked up again: just after the hourly jobs start at five past
// (apps/cron), while the database is awake for them. Hosted Postgres bills for every minute it is awake.
const keyRefreshMinute = 6

func loadConfig(get func(string) string) (config, error) {
	cfg := config{
		port:        orDefault(get("PORT"), "8788"),
		databaseURL: get("DATABASE_URL"),
		clickhouse: store.ClickHouse{
			URL:      get("CLICKHOUSE_URL"),
			User:     orDefault(get("CLICKHOUSE_USER"), "default"),
			Password: get("CLICKHOUSE_PASSWORD"),
			Database: orDefault(get("CLICKHOUSE_DATABASE"), "logbeam"),
			Client:   &http.Client{Timeout: 15 * time.Second},
		},
		keyExpiry: store.HourlyAt(keyRefreshMinute),
	}
	if cfg.databaseURL == "" {
		return cfg, errors.New("DATABASE_URL is required")
	}
	if cfg.clickhouse.URL == "" {
		return cfg, errors.New("CLICKHOUSE_URL is required")
	}
	if ms := get("LOGBEAM_KEY_CACHE_MS"); ms != "" {
		n, err := strconv.Atoi(ms)
		if err != nil || n < 0 {
			return cfg, errors.New("LOGBEAM_KEY_CACHE_MS must be a non-negative number")
		}
		cfg.keyExpiry = store.For(time.Duration(n) * time.Millisecond)
	}
	return cfg, nil
}

func orDefault(v, d string) string {
	if v == "" {
		return d
	}
	return v
}

func main() {
	cfg, err := loadConfig(os.Getenv)
	if err != nil {
		log.Fatal(err)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := pgxpool.New(ctx, cfg.databaseURL)
	if err != nil {
		log.Fatalf("postgres: %v", err)
	}
	defer pool.Close()

	keys := &store.Cached{Inner: &store.Postgres{Pool: pool}, Expiry: cfg.keyExpiry}
	mux := http.NewServeMux()
	mux.Handle("/v1/crawlers", &ingest.Handler{Keys: keys, Sink: &cfg.clickhouse})
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write([]byte("ok")) })

	srv := &http.Server{
		Addr:              ":" + cfg.port,
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	go func() {
		<-ctx.Done()
		shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_ = srv.Shutdown(shutdown)
	}()
	log.Printf("crawlerd listening on :%s", cfg.port)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
}
