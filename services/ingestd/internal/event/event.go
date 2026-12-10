// Package event is the contract between the collector and the events table: the row the collector puts
// on the queue, its checks, and the row written to ClickHouse (db/clickhouse/001_events.sql, region and city
// from 007_events_place.sql).
package event

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"time"
)

// Event is one accepted row as the collector queues it (EventRow in apps/collector/src/collect.ts).
type Event struct {
	EventID   string            `json:"event_id"`
	SiteID    string            `json:"site_id"`
	TS        string            `json:"ts"`
	Type      string            `json:"type"`
	Name      string            `json:"name"`
	Host      string            `json:"host"`
	Path      string            `json:"path"`
	Referrer  string            `json:"referrer"`
	UTM       map[string]string `json:"utm"`
	Country   string            `json:"country"`
	Region    string            `json:"region"`
	City      string            `json:"city"`
	Device    string            `json:"device"`
	Browser   string            `json:"browser"`
	OS        string            `json:"os"`
	VisitorID string            `json:"visitor_id"`
	SessionID string            `json:"session_id"`
	UserID    string            `json:"user_id"`
	Props     json.RawMessage   `json:"props"`
}

// Row is an Event in the events table's JSONEachRow form: ts without the zone, props as JSON text.
type Row struct {
	EventID   string            `json:"event_id"`
	SiteID    string            `json:"site_id"`
	TS        string            `json:"ts"`
	Type      string            `json:"type"`
	Name      string            `json:"name"`
	Host      string            `json:"host"`
	Path      string            `json:"path"`
	Referrer  string            `json:"referrer"`
	UTM       map[string]string `json:"utm"`
	Country   string            `json:"country"`
	Region    string            `json:"region"`
	City      string            `json:"city"`
	Device    string            `json:"device"`
	Browser   string            `json:"browser"`
	OS        string            `json:"os"`
	VisitorID string            `json:"visitor_id"`
	SessionID string            `json:"session_id"`
	UserID    string            `json:"user_id"`
	Props     string            `json:"props"`
}

// Types the events table holds: browser events, identify, revenue, and the add-ons' web vitals, scroll depth and site problems.
var types = map[string]bool{"pageview": true, "event": true, "identify": true, "purchase": true, "refund": true, "vitals": true, "scroll": true, "problem": true}

// Field limits. The collector enforces tighter ones; these only stop a malformed message from reaching the table.
const (
	maxID    = 128
	maxText  = 2048
	maxProps = 64 * 1024
)

// tsLayout is DateTime64(3) in JSONEachRow, UTC.
const tsLayout = "2006-01-02 15:04:05.000"

// ToRow checks an event and converts it. An error means the event can never be stored as sent.
func (e Event) ToRow() (Row, error) {
	if e.EventID == "" || len(e.EventID) > maxID {
		return Row{}, errors.New("event_id is missing or too long")
	}
	if e.SiteID == "" || len(e.SiteID) > maxID {
		return Row{}, errors.New("site_id is missing or too long")
	}
	if !types[e.Type] {
		return Row{}, fmt.Errorf("unknown type %q", e.Type)
	}
	ts, err := time.Parse(time.RFC3339Nano, e.TS)
	if err != nil {
		return Row{}, fmt.Errorf("ts is not an RFC 3339 time: %q", e.TS)
	}
	for name, v := range map[string]string{"name": e.Name, "host": e.Host, "path": e.Path, "referrer": e.Referrer, "region": e.Region, "city": e.City} {
		if len(v) > maxText {
			return Row{}, fmt.Errorf("%s is longer than %d bytes", name, maxText)
		}
	}
	for name, v := range map[string]string{"visitor_id": e.VisitorID, "session_id": e.SessionID, "user_id": e.UserID} {
		if len(v) > maxText {
			return Row{}, fmt.Errorf("%s is longer than %d bytes", name, maxText)
		}
	}
	props, err := compactObject(e.Props)
	if err != nil {
		return Row{}, err
	}
	utm := e.UTM
	if utm == nil {
		utm = map[string]string{}
	}
	return Row{
		EventID: e.EventID, SiteID: e.SiteID, TS: ts.UTC().Format(tsLayout), Type: e.Type, Name: e.Name,
		Host: e.Host, Path: e.Path, Referrer: e.Referrer, UTM: utm, Country: e.Country, Region: e.Region, City: e.City,
		Device: e.Device, Browser: e.Browser, OS: e.OS,
		VisitorID: e.VisitorID, SessionID: e.SessionID, UserID: e.UserID, Props: props,
	}, nil
}

// compactObject returns props as compact JSON text: "{}" when absent, an error unless it is an object.
func compactObject(raw json.RawMessage) (string, error) {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		return "{}", nil
	}
	if trimmed[0] != '{' {
		return "", errors.New("props must be an object")
	}
	if len(trimmed) > maxProps {
		return "", fmt.Errorf("props are larger than %d bytes", maxProps)
	}
	var buf bytes.Buffer
	if err := json.Compact(&buf, trimmed); err != nil {
		return "", fmt.Errorf("props are not valid JSON: %w", err)
	}
	return buf.String(), nil
}
