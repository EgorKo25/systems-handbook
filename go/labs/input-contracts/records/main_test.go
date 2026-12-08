package main

import (
	"errors"
	"io"
	"testing"
)

func TestRecords(t *testing.T) {
	b := make([]byte, 4)
	r := &shortReader{[]byte("ABCDWXYZ")}
	n, err := r.Read(b)
	if n != 2 || err != nil || string(b[:n]) != "AB" {
		t.Fatalf("Read: %d %q %v", n, b[:n], err)
	}
	r = &shortReader{[]byte("ABCDWXYZ")}
	for _, want := range []string{"ABCD", "WXYZ"} {
		n, err = io.ReadFull(r, b)
		if n != 4 || err != nil || string(b[:n]) != want {
			t.Fatalf("ReadFull: %d %q %v", n, b[:n], err)
		}
	}
	n, err = io.ReadFull(r, b)
	if n != 0 || !errors.Is(err, io.EOF) {
		t.Fatalf("boundary: %d %v", n, err)
	}
	r = &shortReader{[]byte("ABC")}
	n, err = io.ReadFull(r, b)
	if n != 3 || string(b[:n]) != "ABC" || !errors.Is(err, io.ErrUnexpectedEOF) {
		t.Fatalf("partial: %d %q %v", n, b[:n], err)
	}
}
