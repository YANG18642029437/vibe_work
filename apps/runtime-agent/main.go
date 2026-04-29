package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

type config struct {
	WorkspaceRoot        string
	Port                 int
	MaxOutputBytes       int
	MaxLogs              int
	DefaultExecTimeoutMs int
}

type app struct {
	cfg  config
	mux  *http.ServeMux
	logs []logEntry
	mu   sync.Mutex
}

type logEntry struct {
	Timestamp  string `json:"timestamp"`
	Type       string `json:"type"`
	Command    string `json:"command,omitempty"`
	ExitCode   int    `json:"exitCode,omitempty"`
	DurationMs int64  `json:"durationMs,omitempty"`
	Message    string `json:"message,omitempty"`
}

type errorPayload struct {
	Error struct {
		Code    string `json:"code"`
		Message string `json:"message"`
	} `json:"error"`
}

type writeFileRequest struct {
	Path    string `json:"path"`
	Content string `json:"content"`
}

type execRequest struct {
	Command   string `json:"command"`
	TimeoutMs int    `json:"timeoutMs"`
}

type fileItem struct {
	Name    string `json:"name"`
	IsDir   bool   `json:"isDir"`
	Size    int64  `json:"size"`
	ModTime string `json:"modTime"`
}

func main() {
	cfg := loadConfig()
	app := newApp(cfg)

	address := fmt.Sprintf("0.0.0.0:%d", cfg.Port)
	log.Printf("runtime-agent starting at %s, workspace=%s", address, cfg.WorkspaceRoot)
	if err := http.ListenAndServe(address, app.mux); err != nil {
		log.Fatal(err)
	}
}

func loadConfig() config {
	workspaceRoot := prepareWorkspaceRoot(getenv("WORKSPACE_ROOT", "/workspace"))
	port := getenvInt("RUNTIME_AGENT_PORT", 8080)
	maxOutputBytes := getenvInt("RUNTIME_MAX_OUTPUT_BYTES", 64*1024)
	maxLogs := getenvInt("RUNTIME_MAX_LOGS", 500)
	defaultExecTimeoutMs := getenvInt("RUNTIME_DEFAULT_EXEC_TIMEOUT_MS", 15000)
	return config{
		WorkspaceRoot:        workspaceRoot,
		Port:                 port,
		MaxOutputBytes:       maxOutputBytes,
		MaxLogs:              maxLogs,
		DefaultExecTimeoutMs: defaultExecTimeoutMs,
	}
}

func prepareWorkspaceRoot(preferred string) string {
	if err := ensureWorkspaceWritable(preferred); err == nil {
		return preferred
	}

	fallback := "/tmp/workspace"
	if err := ensureWorkspaceWritable(fallback); err != nil {
		log.Fatalf("workspace initialization failed, preferred=%s fallback=%s err=%v", preferred, fallback, err)
	}
	log.Printf("workspace root %s is not writable, fallback to %s", preferred, fallback)
	return fallback
}

func ensureWorkspaceWritable(root string) error {
	if err := os.MkdirAll(root, 0o755); err != nil {
		return err
	}
	probeFile := filepath.Join(root, ".rw-probe")
	if err := os.WriteFile(probeFile, []byte("ok"), 0o644); err != nil {
		return err
	}
	return os.Remove(probeFile)
}

func newApp(cfg config) *app {
	a := &app{
		cfg:  cfg,
		mux:  http.NewServeMux(),
		logs: make([]logEntry, 0, cfg.MaxLogs),
	}
	a.routes()
	return a
}

func (a *app) routes() {
	a.mux.HandleFunc("GET /healthz", a.healthz)
	a.mux.HandleFunc("POST /files/write", a.writeFile)
	a.mux.HandleFunc("GET /files/read", a.readFile)
	a.mux.HandleFunc("GET /files/list", a.listFiles)
	a.mux.HandleFunc("POST /exec", a.execCommand)
	a.mux.HandleFunc("GET /logs", a.readLogs)
}

func (a *app) healthz(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"status": "ok",
	})
}

func (a *app) writeFile(w http.ResponseWriter, r *http.Request) {
	var req writeFileRequest
	if err := decodeJSONBody(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_REQUEST", err.Error())
		return
	}
	if strings.TrimSpace(req.Path) == "" {
		writeError(w, http.StatusBadRequest, "INVALID_REQUEST", "path is required")
		return
	}

	absPath, err := resolveWorkspacePath(a.cfg.WorkspaceRoot, req.Path)
	if err != nil {
		writeError(w, http.StatusBadRequest, "PATH_OUTSIDE_WORKSPACE", err.Error())
		return
	}

	if err := os.MkdirAll(filepath.Dir(absPath), 0o755); err != nil {
		writeError(w, http.StatusInternalServerError, "WRITE_FAILED", err.Error())
		return
	}
	if err := os.WriteFile(absPath, []byte(req.Content), 0o644); err != nil {
		writeError(w, http.StatusInternalServerError, "WRITE_FAILED", err.Error())
		return
	}

	a.appendLog(logEntry{
		Timestamp: time.Now().Format(time.RFC3339),
		Type:      "file_write",
		Message:   absPath,
	})

	writeJSON(w, http.StatusOK, map[string]any{
		"path":    absPath,
		"written": true,
	})
}

func (a *app) readFile(w http.ResponseWriter, r *http.Request) {
	reqPath := r.URL.Query().Get("path")
	if strings.TrimSpace(reqPath) == "" {
		writeError(w, http.StatusBadRequest, "INVALID_REQUEST", "query.path is required")
		return
	}

	absPath, err := resolveWorkspacePath(a.cfg.WorkspaceRoot, reqPath)
	if err != nil {
		writeError(w, http.StatusBadRequest, "PATH_OUTSIDE_WORKSPACE", err.Error())
		return
	}

	content, err := os.ReadFile(absPath)
	if err != nil {
		status := http.StatusInternalServerError
		code := "READ_FAILED"
		if errors.Is(err, os.ErrNotExist) {
			status = http.StatusNotFound
			code = "FILE_NOT_FOUND"
		}
		writeError(w, status, code, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"path":    absPath,
		"content": string(content),
	})
}

func (a *app) listFiles(w http.ResponseWriter, r *http.Request) {
	reqPath := r.URL.Query().Get("path")
	if strings.TrimSpace(reqPath) == "" {
		reqPath = a.cfg.WorkspaceRoot
	}

	absPath, err := resolveWorkspacePath(a.cfg.WorkspaceRoot, reqPath)
	if err != nil {
		writeError(w, http.StatusBadRequest, "PATH_OUTSIDE_WORKSPACE", err.Error())
		return
	}

	entries, err := os.ReadDir(absPath)
	if err != nil {
		status := http.StatusInternalServerError
		code := "LIST_FAILED"
		if errors.Is(err, os.ErrNotExist) {
			status = http.StatusNotFound
			code = "PATH_NOT_FOUND"
		}
		writeError(w, status, code, err.Error())
		return
	}

	items := make([]fileItem, 0, len(entries))
	for _, entry := range entries {
		item := fileItem{
			Name:  entry.Name(),
			IsDir: entry.IsDir(),
		}
		if info, infoErr := entry.Info(); infoErr == nil {
			item.Size = info.Size()
			item.ModTime = info.ModTime().Format(time.RFC3339)
		}
		items = append(items, item)
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"path":  absPath,
		"items": items,
	})
}

func (a *app) execCommand(w http.ResponseWriter, r *http.Request) {
	var req execRequest
	if err := decodeJSONBody(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_REQUEST", err.Error())
		return
	}
	if strings.TrimSpace(req.Command) == "" {
		writeError(w, http.StatusBadRequest, "INVALID_REQUEST", "command is required")
		return
	}

	timeout := req.TimeoutMs
	if timeout <= 0 {
		timeout = a.cfg.DefaultExecTimeoutMs
	}

	ctx, cancel := context.WithTimeout(r.Context(), time.Duration(timeout)*time.Millisecond)
	defer cancel()

	start := time.Now()
	cmd := exec.CommandContext(ctx, "sh", "-lc", req.Command)
	cmd.Dir = a.cfg.WorkspaceRoot

	var stdoutBuilder strings.Builder
	var stderrBuilder strings.Builder
	cmd.Stdout = &stdoutBuilder
	cmd.Stderr = &stderrBuilder

	err := cmd.Run()
	durationMs := time.Since(start).Milliseconds()

	exitCode := 0
	if err != nil {
		var exitErr *exec.ExitError
		if errors.As(err, &exitErr) {
			exitCode = exitErr.ExitCode()
		} else if ctx.Err() == context.DeadlineExceeded {
			exitCode = -1
		} else {
			exitCode = -1
		}
	}

	stdout, stdoutTruncated := truncateUTF8(stdoutBuilder.String(), a.cfg.MaxOutputBytes)
	stderr, stderrTruncated := truncateUTF8(stderrBuilder.String(), a.cfg.MaxOutputBytes)
	truncated := stdoutTruncated || stderrTruncated

	a.appendLog(logEntry{
		Timestamp:  time.Now().Format(time.RFC3339),
		Type:       "exec",
		Command:    req.Command,
		ExitCode:   exitCode,
		DurationMs: durationMs,
		Message:    "exec completed",
	})

	if ctx.Err() == context.DeadlineExceeded {
		writeError(w, http.StatusGatewayTimeout, "EXEC_TIMEOUT", fmt.Sprintf("command exceeded timeout: %dms", timeout))
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"exitCode":   exitCode,
		"stdout":     stdout,
		"stderr":     stderr,
		"durationMs": durationMs,
		"truncated":  truncated,
	})
}

func (a *app) readLogs(w http.ResponseWriter, r *http.Request) {
	limit := 50
	if raw := r.URL.Query().Get("limit"); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 {
			limit = parsed
		}
	}
	if limit > a.cfg.MaxLogs {
		limit = a.cfg.MaxLogs
	}

	a.mu.Lock()
	defer a.mu.Unlock()

	start := len(a.logs) - limit
	if start < 0 {
		start = 0
	}
	logs := append([]logEntry(nil), a.logs[start:]...)
	writeJSON(w, http.StatusOK, map[string]any{
		"total": len(a.logs),
		"logs":  logs,
	})
}

func (a *app) appendLog(entry logEntry) {
	a.mu.Lock()
	defer a.mu.Unlock()

	if len(a.logs) >= a.cfg.MaxLogs {
		a.logs = a.logs[1:]
	}
	a.logs = append(a.logs, entry)
}

func resolveWorkspacePath(workspaceRoot, userPath string) (string, error) {
	if strings.TrimSpace(userPath) == "" {
		return "", errors.New("path is required")
	}

	absRoot, err := filepath.Abs(workspaceRoot)
	if err != nil {
		return "", err
	}

	cleanedInput := filepath.Clean(userPath)
	absTarget := cleanedInput
	if !filepath.IsAbs(cleanedInput) {
		absTarget = filepath.Join(absRoot, cleanedInput)
	}
	absTarget, err = filepath.Abs(absTarget)
	if err != nil {
		return "", err
	}

	rel, err := filepath.Rel(absRoot, absTarget)
	if err != nil {
		return "", err
	}
	if rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return "", fmt.Errorf("path %q is outside workspace %q", userPath, absRoot)
	}

	return absTarget, nil
}

func decodeJSONBody(r *http.Request, target any) error {
	payload, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		return err
	}
	if len(payload) == 0 {
		return errors.New("empty json body")
	}
	if err := json.Unmarshal(payload, target); err != nil {
		return err
	}
	return nil
}

func writeJSON(w http.ResponseWriter, statusCode int, payload any) {
	w.Header().Set("content-type", "application/json")
	w.WriteHeader(statusCode)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, statusCode int, code, message string) {
	resp := errorPayload{}
	resp.Error.Code = code
	resp.Error.Message = message
	writeJSON(w, statusCode, resp)
}

func truncateUTF8(input string, maxBytes int) (string, bool) {
	if maxBytes <= 0 {
		return "", len(input) > 0
	}
	if len(input) <= maxBytes {
		return input, false
	}

	chunk := []byte(input)[:maxBytes]
	for !utf8.Valid(chunk) && len(chunk) > 0 {
		chunk = chunk[:len(chunk)-1]
	}
	return string(chunk), true
}

func getenv(name, fallback string) string {
	value := os.Getenv(name)
	if value == "" {
		return fallback
	}
	return value
}

func getenvInt(name string, fallback int) int {
	raw := os.Getenv(name)
	if raw == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(raw)
	if err != nil {
		return fallback
	}
	return parsed
}
