package main

import (
	"embed"
	"fmt"
	"os"
)

//go:embed message.txt
var assets embed.FS

func main() {
	data, err := assets.ReadFile("message.txt")
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	if _, err := os.Stdout.Write(data); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
