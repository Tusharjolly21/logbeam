package sources

import (
	"archive/zip"
	"bytes"
	"errors"
	"hash/crc32"
	"io"
	"strings"
	"testing"
)

func TestCapUnpacked(t *testing.T) {
	got, err := io.ReadAll(CapUnpacked(strings.NewReader("abcdef"), 6))
	if err != nil || string(got) != "abcdef" {
		t.Fatalf("exactly the cap: %q %v", got, err)
	}
	if _, err := io.ReadAll(CapUnpacked(strings.NewReader("abcdefg"), 6)); !errors.Is(err, ErrUnpackedTooLarge) {
		t.Fatalf("past the cap: %v", err)
	}
}

func TestUmamiRefusesARowWithNoEnd(t *testing.T) {
	// A quoted field that never closes: encoding/csv alone would read all of it into memory.
	header := "event_id,website_id,session_id,visit_id,created_at,hostname,url_path,event_type\n"
	body := io.MultiReader(strings.NewReader(header+`e1,w,s1,v1,2026-11-02 10:15:00,example.com,/,"`), endless('x'))
	r, err := NewUmami(body, "example.com")
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := r.Next(); !IsFormat(err) || !strings.Contains(err.Error(), "4 MB") {
		t.Fatalf("got %v", err)
	}
}

func TestUmamiReadsManyNormalRowsPastTheRowCap(t *testing.T) {
	// The cap is per row: a long file of short rows reads fine.
	var b strings.Builder
	b.WriteString("event_id,website_id,session_id,visit_id,created_at,hostname,url_path,event_type\n")
	row := "e1,w,s1,v1,2026-11-02 10:15:00,example.com,/" + strings.Repeat("p", 1000) + ",1\n"
	for b.Len() < int(MaxRecordBytes)*2 {
		b.WriteString(row)
	}
	r, _ := NewUmami(strings.NewReader(b.String()), "example.com")
	kept, _ := drain(t, r)
	if len(kept) < 8000 {
		t.Fatalf("kept %d", len(kept))
	}
}

func TestPostHogCountsBlankLinesAfterTheFirstEvent(t *testing.T) {
	in := `{"uuid":"u1","event":"$pageview","distinct_id":"d","timestamp":"2026-11-02T10:00:00Z","properties":{"$current_url":"https://example.com/"}}` + "\n\n\n\n"
	r, _ := NewPostHog(strings.NewReader(in))
	kept, skipped := drain(t, r)
	if len(kept) != 1 || skipped != 3 {
		t.Fatalf("kept %d skipped %d", len(kept), skipped)
	}
}

func TestPlausibleRefusesAnEntryThatUnpacksPastTheCap(t *testing.T) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	data := []byte("date,visitors\n")
	w, err := zw.CreateRaw(&zip.FileHeader{
		Name:               "imported_visitors_20260101_20260131.csv",
		Method:             zip.Store,
		CRC32:              crc32.ChecksumIEEE(data),
		CompressedSize64:   uint64(len(data)),
		UncompressedSize64: uint64(MaxUnpackedBytes) + 1,
	})
	if err != nil {
		t.Fatal(err)
	}
	w.Write(data)
	zw.Close()
	if _, err := NewPlausible(bytes.NewReader(buf.Bytes()), int64(buf.Len()), "example.com"); !errors.Is(err, ErrUnpackedTooLarge) {
		t.Fatalf("got %v", err)
	}
}

type endless byte

func (e endless) Read(p []byte) (int, error) {
	for i := range p {
		p[i] = byte(e)
	}
	return len(p), nil
}
