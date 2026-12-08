// Command ingestd writes queued events into ClickHouse in batches. The hosted cloud feeds it from a
// Cloudflare Queue (apps/ingestd-worker); a self-hosted collector can call it directly.
package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/Tusharjolly21/logbeam/services/ingestd/internal/clickhouse"
	"github.com/Tusharjolly21/logbeam/services/ingestd/internal/server"
)

type config struct {
	port       string
	token      string
	clickhouse clickhouse.Client
}

// minTokenLength keeps the shared token out of guessing range.
const minTokenLength = 32

func loadConfig(get func(string) string) (config, error) {
	cfg := config{
		port:  orDefault(get("PORT"), "8790"),
		token: get("INGESTD_TOKEN"),
		clickhouse: clickhouse.Client{
			URL:      get("CLICKHOUSE_URL"),
			User:     orDefault(get("CLICKHOUSE_USER"), "default"),
			Password: get("CLICKHOUSE_PASSWORD"),
			Database: orDefault(get("CLICKHOUSE_DATABASE"), "logbeam"),
			// A sleeping ClickHouse Cloud service can take a while to wake; the queue retries after this.
			HTTP: &http.Client{Timeout: 45 * time.Second},
		},
	}
	if cfg.clickhouse.URL == "" {
		return cfg, errors.New("CLICKHOUSE_URL is required")
	}
	if len(cfg.token) < minTokenLength {
		return cfg, errors.New("INGESTD_TOKEN is required, at least 32 characters (openssl rand -hex 32)")
	}
	return cfg, nil
}

func orDefault(v, d string) string {
	if v == "" {
		return d
	}
	return v
}

func newMux(cfg *config, logger *log.Logger) *http.ServeMux {
	mux := http.NewServeMux()
	mux.Handle("/v1/batches", &server.Handler{Token: cfg.token, Sink: &cfg.clickhouse, Timeout: 60 * time.Second, Log: logger})
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write([]byte("ok")) })
	return mux
}

func main() {
	cfg, err := loadConfig(os.Getenv)
	if err != nil {
		log.Fatal(err)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	srv := &http.Server{
		Addr:              ":" + cfg.port,
		Handler:           newMux(&cfg, log.Default()),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      90 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	go func() {
		<-ctx.Done()
		// Let batches in flight finish their insert, so the queue does not redeliver them needlessly.
		shutdown, cancel := context.WithTimeout(context.Background(), 60*time.Second)
		defer cancel()
		_ = srv.Shutdown(shutdown)
	}()
	log.Printf("ingestd listening on :%s", cfg.port)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
}
