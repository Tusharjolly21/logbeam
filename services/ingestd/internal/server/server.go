// Package server is ingestd's HTTP interface.
package server

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/Tusharjolly21/logbeam/services/ingestd/internal/pipeline"
)

const (
	// MaxBody fits a full queue batch: 100 messages of up to 128 KB.
	MaxBody = 16 << 20
	// MaxMessages per call.
	MaxMessages = 1000
)

// Handler serves POST /v1/batches.
type Handler struct {
	// Token every caller sends as "Authorization: Bearer <token>".
	Token string
	Sink  pipeline.Sink
	// Timeout for one batch, including retries inside ClickHouse's async insert.
	Timeout time.Duration
	Log     *log.Logger
}

type request struct {
	Messages []pipeline.Message `json:"messages"`
}

type response struct {
	Results []pipeline.Verdict `json:"results"`
}

func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", http.MethodPost)
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method_not_allowed"})
		return
	}
	if !h.authorized(r.Header.Get("Authorization")) {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}
	var req request
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, MaxBody))
	if err := dec.Decode(&req); err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			writeJSON(w, http.StatusRequestEntityTooLarge, map[string]string{"error": "too_large"})
			return
		}
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_json"})
		return
	}
	if len(req.Messages) > MaxMessages {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "too_many_messages"})
		return
	}
	ctx := r.Context()
	if h.Timeout > 0 {
		var cancel func()
		ctx, cancel = context.WithTimeout(ctx, h.Timeout)
		defer cancel()
	}
	results := pipeline.Process(ctx, h.Sink, req.Messages)
	h.logOutcome(results)
	writeJSON(w, http.StatusOK, response{Results: results})
}

func (h *Handler) authorized(header string) bool {
	token, ok := strings.CutPrefix(header, "Bearer ")
	return ok && h.Token != "" && subtle.ConstantTimeCompare([]byte(token), []byte(h.Token)) == 1
}

func (h *Handler) logOutcome(results []pipeline.Verdict) {
	if h.Log == nil {
		return
	}
	var rows, retried, rejected int
	var lastErr string
	for _, v := range results {
		switch v.Status {
		case pipeline.OK:
			rows += v.Rows
		case pipeline.Retry:
			retried++
			lastErr = v.Error
		case pipeline.Reject:
			rejected++
			lastErr = v.Error
		}
	}
	if retried > 0 || rejected > 0 {
		h.Log.Printf("batch: %d messages, %d rows stored, %d to retry, %d rejected: %s", len(results), rows, retried, rejected, lastErr)
	}
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
