package main

import (
	"path/filepath"
	"strings"
	"testing"
)

func TestResolveWorkspacePath(t *testing.T) {
	root := filepath.Join(string(filepath.Separator), "workspace")

	cases := []struct {
		name      string
		input     string
		wantError bool
	}{
		{name: "relative path", input: "demo/hello.txt", wantError: false},
		{name: "absolute in workspace", input: "/workspace/demo/hello.txt", wantError: false},
		{name: "traversal path", input: "../etc/passwd", wantError: true},
		{name: "empty path", input: "", wantError: true},
	}

	for _, tc := range cases {
		tc := tc
		t.Run(tc.name, func(t *testing.T) {
			got, err := resolveWorkspacePath(root, tc.input)
			if tc.wantError && err == nil {
				t.Fatalf("expected error, got none (path=%s)", got)
			}
			if !tc.wantError && err != nil {
				t.Fatalf("expected no error, got %v", err)
			}
			if !tc.wantError && !strings.HasPrefix(got, root) {
				t.Fatalf("expected path in workspace, got %s", got)
			}
		})
	}
}

func TestTruncateUTF8(t *testing.T) {
	input := "hello世界"
	got, truncated := truncateUTF8(input, 5)
	if !truncated {
		t.Fatalf("expected truncated=true")
	}
	if len(got) >= len(input) {
		t.Fatalf("expected shorter output")
	}

	unchanged, didTruncate := truncateUTF8("abc", 10)
	if didTruncate {
		t.Fatalf("expected truncated=false")
	}
	if unchanged != "abc" {
		t.Fatalf("unexpected output: %s", unchanged)
	}
}
