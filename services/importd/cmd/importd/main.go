// Command importd takes export files from other analytics tools (Umami, PostHog, Plausible) and adds their
// events or daily totals to a LogBeam site, tagged so the import can be undone.
package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Tusharjolly21/logbeam/services/importd/internal/server"
	"github.com/Tusharjolly21/logbeam/services/importd/internal/store"
)

type config struct {
	port        string
	databaseURL string
	secret      []byte
	origins     []string
	maxBytes    int64
	clickhouse  store.ClickHouse
}

func loadConfig(get func(string) string) (config, error) {
	cfg := config{
		port:        orDefault(get("PORT"), "8789"),
		databaseURL: get("DATABASE_URL"),
		secret:      []byte(get("LOGBEAM_IMPORT_SECRET")),
		clickhouse: store.ClickHouse{
			URL:      get("CLICKHOUSE_URL"),
			User:     orDefault(get("CLICKHOUSE_USER"), "default"),
			Password: get("CLICKHOUSE_PASSWORD"),
			Database: orDefault(get("CLICKHOUSE_DATABASE"), "logbeam"),
			Client:   &http.Client{Timeout: 2 * time.Minute},
		},
	}
	for _, o := range strings.Split(get("LOGBEAM_APP_ORIGINS"), ",") {
		if o = strings.TrimRight(strings.TrimSpace(o), "/"); o != "" {
			cfg.origins = append(cfg.origins, o)
		}
	}
	if mb := get("LOGBEAM_IMPORT_MAX_MB"); mb != "" {
		n, err := strconv.ParseInt(mb, 10, 64)
		if err != nil || n < 1 || n > 10240 {
			return cfg, errors.New("LOGBEAM_IMPORT_MAX_MB must be a whole number of megabytes from 1 to 10240")
		}
		cfg.maxBytes = n << 20
	}
	switch {
	case cfg.databaseURL == "":
		return cfg, errors.New("DATABASE_URL is required")
	case cfg.clickhouse.URL == "":
		return cfg, errors.New("CLICKHOUSE_URL is required")
	case len(cfg.secret) < 32:
		return cfg, errors.New("LOGBEAM_IMPORT_SECRET must be at least 32 characters, the same value as on the website")
	case len(cfg.origins) == 0:
		return cfg, errors.New("LOGBEAM_APP_ORIGINS is required (the dashboard's address, e.g. https://logbeam.io)")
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
	jobs := &store.Postgres{Pool: pool}

	// Only one importd runs (apps/importd-worker keeps a single container), so an import still marked
	// running when it starts belonged to a process that is gone. Marking it failed lets the page offer
	// undo and frees the site for a new import.
	if n, err := jobs.FailStale(ctx, 0); err != nil {
		log.Printf("importd: could not check for stuck imports: %v", err)
	} else if n > 0 {
		log.Printf("importd: marked %d stuck imports as failed", n)
	}

	mux := http.NewServeMux()
	mux.Handle("/v1/imports/", &server.Handler{Secret: cfg.secret, Jobs: jobs, Events: &cfg.clickhouse, Daily: &cfg.clickhouse, Origins: cfg.origins, MaxBytes: cfg.maxBytes})
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write([]byte("ok")) })

	srv := &http.Server{
		Addr:              ":" + cfg.port,
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
		// Uploads are large and are imported while they stream in, so there is no read or write timeout;
		// an idle connection still closes.
		IdleTimeout: 60 * time.Second,
	}
	go func() {
		<-ctx.Done()
		shutdown, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		_ = srv.Shutdown(shutdown)
	}()
	log.Printf("importd listening on :%s", cfg.port)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
}
