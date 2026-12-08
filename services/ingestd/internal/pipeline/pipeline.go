// Package pipeline turns a batch of queued messages into rows in ClickHouse and says, per message, what
// the queue should do with it. Later ingestion stages (bot patterns, sessions, person merging) go between
// the checks and the write.
package pipeline

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/Tusharjolly21/logbeam/services/ingestd/internal/clickhouse"
	"github.com/Tusharjolly21/logbeam/services/ingestd/internal/event"
)

// Message is one queue message: the rows one collector request accepted. Rows stay raw until checked, so
// one malformed message is rejected on its own instead of failing the whole batch.
type Message struct {
	ID   string            `json:"id"`
	Rows []json.RawMessage `json:"rows"`
}

// Status says what the queue should do with a message.
type Status string

const (
	// OK: the rows are stored; acknowledge the message.
	OK Status = "ok"
	// Retry: ClickHouse could not be reached or was busy; deliver the message again later.
	Retry Status = "retry"
	// Reject: the message can never be stored as sent; move it to the dead-letter queue.
	Reject Status = "reject"
)

// Verdict is the outcome for one message, in the order the messages came.
type Verdict struct {
	ID     string `json:"id"`
	Status Status `json:"status"`
	Error  string `json:"error,omitempty"`
	// Rows stored for this message (0 unless OK).
	Rows int `json:"rows"`
}

// Sink stores rows. clickhouse.Client is the real one.
type Sink interface {
	Insert(ctx context.Context, rows []event.Row) error
}

type prepared struct {
	index int
	rows  []event.Row
}

// Process checks every message, then writes all good rows in one insert, which is what keeps ClickHouse
// from making a part per page view. If ClickHouse refuses the batch because of a bad value, the messages
// are halved until the bad ones are found, so they go to the dead-letter queue and the rest are stored.
// If ClickHouse is unreachable, every message not yet stored is retried.
func Process(ctx context.Context, sink Sink, msgs []Message) []Verdict {
	out := make([]Verdict, len(msgs))
	var good []prepared
	for i, m := range msgs {
		out[i] = Verdict{ID: m.ID}
		rows, err := convert(m)
		if err != nil {
			out[i].Status, out[i].Error = Reject, err.Error()
			continue
		}
		good = append(good, prepared{index: i, rows: rows})
	}
	w := writer{ctx: ctx, sink: sink, out: out}
	w.write(good)
	return out
}

func convert(m Message) ([]event.Row, error) {
	rows := make([]event.Row, 0, len(m.Rows))
	for j, raw := range m.Rows {
		var e event.Event
		if err := json.Unmarshal(raw, &e); err != nil {
			return nil, fmt.Errorf("row %d: not an event: %w", j, err)
		}
		r, err := e.ToRow()
		if err != nil {
			return nil, fmt.Errorf("row %d: %w", j, err)
		}
		rows = append(rows, r)
	}
	return rows, nil
}

type writer struct {
	ctx  context.Context
	sink Sink
	out  []Verdict
	// down is set once ClickHouse could not be reached; later groups are retried without another attempt.
	down error
}

func (w *writer) write(group []prepared) {
	if len(group) == 0 {
		return
	}
	if w.down != nil {
		w.mark(group, Retry, w.down)
		return
	}
	var rows []event.Row
	for _, p := range group {
		rows = append(rows, p.rows...)
	}
	err := w.sink.Insert(w.ctx, rows)
	switch {
	case err == nil:
		for _, p := range group {
			w.out[p.index].Status, w.out[p.index].Rows = OK, len(p.rows)
		}
	case !clickhouse.IsRejected(err):
		w.down = err
		w.mark(group, Retry, err)
	case len(group) == 1:
		w.mark(group, Reject, err)
	default:
		mid := len(group) / 2
		w.write(group[:mid])
		w.write(group[mid:])
	}
}

func (w *writer) mark(group []prepared, s Status, err error) {
	for _, p := range group {
		w.out[p.index].Status, w.out[p.index].Error = s, err.Error()
	}
}
