package server

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Tusharjolly21/logbeam/services/ingestd/internal/event"
	"github.com/Tusharjolly21/logbeam/services/ingestd/internal/pipeline"
)

type memSink struct{ rows []event.Row }

func (m *memSink) Insert(_ context.Context, rows []event.Row) error {
	m.rows = append(m.rows, rows...)
	return nil
}

const token = "0123456789abcdef0123456789abcdef"

func post(h http.Handler, auth, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/v1/batches", strings.NewReader(body))
	if auth != "" {
		req.Header.Set("Authorization", auth)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

const batch = `{"messages":[{"id":"m1","rows":[{"event_id":"a","site_id":"s1","ts":"2026-12-08T10:00:00Z","type":"pageview","path":"/","props":{}}]}]}`

func TestBatchIsStoredAndAnswered(t *testing.T) {
	sink := &memSink{}
	rec := post(&Handler{Token: token, Sink: sink}, "Bearer "+token, batch)
	if rec.Code != http.StatusOK {
		t.Fatalf("status %d: %s", rec.Code, rec.Body)
	}
	var res struct{ Results []pipeline.Verdict }
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil {
		t.Fatal(err)
	}
	if len(res.Results) != 1 || res.Results[0].Status != pipeline.OK || res.Results[0].Rows != 1 || len(sink.rows) != 1 {
		t.Errorf("results %+v rows %d", res.Results, len(sink.rows))
	}
}

func TestAuthIsRequired(t *testing.T) {
	sink := &memSink{}
	h := &Handler{Token: token, Sink: sink}
	for _, auth := range []string{"", "Bearer wrong", token, "Basic " + token} {
		if rec := post(h, auth, batch); rec.Code != http.StatusUnauthorized {
			t.Errorf("%q: status %d", auth, rec.Code)
		}
	}
	// An unset token never matches, not even an empty bearer.
	if rec := post(&Handler{Sink: sink}, "Bearer ", batch); rec.Code != http.StatusUnauthorized {
		t.Errorf("empty token: status %d", rec.Code)
	}
	if len(sink.rows) != 0 {
		t.Errorf("stored without auth")
	}
}

func TestBadRequests(t *testing.T) {
	h := &Handler{Token: token, Sink: &memSink{}}
	if rec := post(h, "Bearer "+token, "{"); rec.Code != http.StatusBadRequest {
		t.Errorf("bad json: %d", rec.Code)
	}
	if rec := post(h, "Bearer "+token, `{"messages":[`+strings.Repeat(`{"id":"x","rows":[]},`, MaxMessages)+`{"id":"y","rows":[]}]}`); rec.Code != http.StatusBadRequest {
		t.Errorf("too many: %d", rec.Code)
	}
	if rec := post(h, "Bearer "+token, `{"messages":[{"id":"x","rows":["`+strings.Repeat("a", MaxBody)+`"]}]}`); rec.Code != http.StatusRequestEntityTooLarge {
		t.Errorf("too large: %d", rec.Code)
	}
	req := httptest.NewRequest(http.MethodGet, "/v1/batches", nil)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusMethodNotAllowed {
		t.Errorf("GET: %d", rec.Code)
	}
}
