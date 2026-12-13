package sources

import (
	"encoding/csv"
	"errors"
	"io"
)

// MaxUnpackedBytes caps how much an import reads once unpacked (a .gz upload, or the CSV files inside a
// Plausible ZIP). The upload itself is capped at 95 MB, but compression lets 95 MB unpack to many
// gigabytes; without this cap one upload could keep the import service busy for hours.
const MaxUnpackedBytes int64 = 2 << 30

// MaxRecordBytes is the longest CSV row read. A row with no end in sight is refused before it fills memory.
const MaxRecordBytes int64 = 4 << 20

// ErrUnpackedTooLarge stops an import whose unpacked contents pass MaxUnpackedBytes.
var ErrUnpackedTooLarge = errors.New("the unpacked file is larger than one import allows")

// CapUnpacked reads r until max bytes have come through, then fails with ErrUnpackedTooLarge.
func CapUnpacked(r io.Reader, max int64) io.Reader {
	return &capReader{r: r, left: max}
}

type capReader struct {
	r    io.Reader
	left int64
}

func (c *capReader) Read(p []byte) (int, error) {
	if c.left <= 0 {
		// One byte more tells a file of exactly the cap from a longer one.
		var one [1]byte
		if n, _ := c.r.Read(one[:]); n > 0 {
			return 0, ErrUnpackedTooLarge
		}
		return c.r.Read(p[:0])
	}
	if int64(len(p)) > c.left {
		p = p[:c.left]
	}
	n, err := c.r.Read(p)
	c.left -= int64(n)
	return n, err
}

// guardedCSV is a csv.Reader that refuses a row longer than MaxRecordBytes. encoding/csv has no limit of
// its own: a quoted field that never closes is read into memory whole.
type guardedCSV struct {
	*csv.Reader
	g *recordGuard
}

type recordGuard struct {
	r    io.Reader
	read int64 // bytes handed to the csv reader
	mark int64 // where the current row started
	max  int64
}

func (g *recordGuard) Read(p []byte) (int, error) {
	if g.read-g.mark > g.max {
		return 0, &ErrFormat{Msg: "a row in the file is longer than 4 MB, so it is not an export LogBeam can read"}
	}
	n, err := g.r.Read(p)
	g.read += int64(n)
	return n, err
}

func newGuardedCSV(r io.Reader) *guardedCSV {
	g := &recordGuard{r: r, max: MaxRecordBytes}
	return &guardedCSV{Reader: csv.NewReader(g), g: g}
}

// Read reads one row and starts the length count for the next. csv reads ahead through a 4 KB buffer, so
// the count can run that far past the row; the cap is far larger.
func (c *guardedCSV) Read() ([]string, error) {
	rec, err := c.Reader.Read()
	c.g.mark = c.Reader.InputOffset()
	return rec, err
}
