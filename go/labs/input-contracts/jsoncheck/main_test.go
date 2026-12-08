package main

import "testing"

func TestConfig(t *testing.T) {
	cases := []struct {
		input  string
		strict bool
		want   string
	}{
		{`{"name":"atlas"}`, true, "ok"},
		{`{"name":"atlas","nmae":"wrong"}`, false, "ok"},
		{`{"name":"atlas","nmae":"wrong"}`, true, "invalid"},
		{`{}`, true, "required"}, {`{"name":""}`, true, "required"}, {`{"name":null}`, true, "required"},
		{`{"name":"atlas"} {}`, true, "extra"}, {`{"name":"atlas"} !`, true, "invalid"},
		{`{"name":3}`, true, "invalid"},
	}
	for _, tc := range cases {
		c, err := readConfig(tc.input, tc.strict)
		if got := category(err); got != tc.want {
			t.Errorf("%q: got %s want %s", tc.input, got, tc.want)
		}
		if err == nil && (c.Name == nil || *c.Name != "atlas") {
			t.Errorf("unexpected config: %+v", c)
		}
	}
}
