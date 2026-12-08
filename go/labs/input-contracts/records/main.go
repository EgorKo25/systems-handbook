package main

import (
	"errors"
	"fmt"
	"io"
)

type shortReader struct{ data []byte }

func (r *shortReader) Read(p []byte) (int, error) {
	if len(p) == 0 {
		return 0, nil
	}
	if len(r.data) == 0 {
		return 0, io.EOF
	}
	if len(p) > 2 {
		p = p[:2]
	}
	n := copy(p, r.data)
	r.data = r.data[n:]
	return n, nil
}
func label(err error) string {
	switch {
	case err == nil:
		return "ok"
	case errors.Is(err, io.EOF):
		return "EOF"
	case errors.Is(err, io.ErrUnexpectedEOF):
		return "ErrUnexpectedEOF"
	default:
		return "error"
	}
}
func main() {
	one := &shortReader{[]byte("ABCDWXYZ")}
	b := make([]byte, 4)
	n, err := one.Read(b)
	fmt.Printf("one Read: n=%d data=%q %s\n", n, b[:n], label(err))
	full := &shortReader{[]byte("ABCDWXYZ")}
	for i := 1; i <= 3; i++ {
		n, err = io.ReadFull(full, b)
		fmt.Printf("record %d: n=%d data=%q %s\n", i, n, b[:n], label(err))
	}
	short := &shortReader{[]byte("ABC")}
	n, err = io.ReadFull(short, b)
	fmt.Printf("short: n=%d data=%q %s\n", n, b[:n], label(err))
}
