package main

import (
	"bytes"
	"testing"
)

func TestEmbeddedMessage(t *testing.T) {
	got, err := assets.ReadFile("message.txt")
	if err != nil {
		t.Fatal(err)
	}
	if want := []byte("first version\n"); !bytes.Equal(got, want) {
		t.Fatalf("embedded bytes = %q, want %q", got, want)
	}
}
