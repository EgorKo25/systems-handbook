package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strings"
)

type config struct {
	Name *string `json:"name"`
}

var errMissing = errors.New("name is required")
var errExtra = errors.New("additional JSON value")

func readConfig(input string, strict bool) (config, error) {
	var c config
	d := json.NewDecoder(strings.NewReader(input))
	if strict {
		d.DisallowUnknownFields()
	}
	if err := d.Decode(&c); err != nil {
		return c, fmt.Errorf("decode: %w", err)
	}
	var extra json.RawMessage
	if err := d.Decode(&extra); err != io.EOF {
		if err == nil {
			return c, errExtra
		}
		return c, fmt.Errorf("trailing input: %w", err)
	}
	if c.Name == nil || *c.Name == "" {
		return c, errMissing
	}
	return c, nil
}

func category(err error) string {
	switch {
	case err == nil:
		return "ok"
	case errors.Is(err, errMissing):
		return "required"
	case errors.Is(err, errExtra):
		return "extra"
	default:
		return "invalid"
	}
}
func main() {
	cases := []struct {
		name, input string
		strict      bool
	}{
		{"valid", `{"name":"atlas"}`, true},
		{"typo ordinary", `{"name":"atlas","nmae":"wrong"}`, false},
		{"typo strict", `{"name":"atlas","nmae":"wrong"}`, true},
		{"missing", `{}`, true},
		{"second", `{"name":"atlas"} {"name":"other"}`, true},
	}
	for _, tc := range cases {
		c, err := readConfig(tc.input, tc.strict)
		name := "-"
		if err == nil {
			name = *c.Name
		}
		fmt.Printf("%s: %s name=%s\n", tc.name, category(err), name)
	}
}
