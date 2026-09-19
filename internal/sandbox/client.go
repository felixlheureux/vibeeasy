package sandbox

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/vibeeasy/platform/internal/apperror"
)

// BridgeClient implements SandboxRuntime by communicating with the Cloudflare Sandbox Bridge Worker.
type BridgeClient struct {
	baseURL    string
	apiSecret  string
	httpClient *http.Client
}

// NewBridgeClient constructs a new client talking to the Sandbox Bridge.
func NewBridgeClient(baseURL string, apiSecret string) *BridgeClient {
	return &BridgeClient{
		baseURL:   strings.TrimRight(baseURL, "/"),
		apiSecret: apiSecret,
		httpClient: &http.Client{
			Timeout: 30 * time.Second,
		},
	}
}

type ensureBridgeReq struct {
	Repository string `json:"repository"`
	Branch     string `json:"branch"`
	DevCommand string `json:"dev_command,omitempty"`
	DevPort    int    `json:"dev_port,omitempty"`
}

type ensureBridgeResp struct {
	Workspace struct {
		WorkspaceID    string  `json:"workspace_id"`
		Status         string  `json:"status"`
		Branch         string  `json:"branch"`
		HeadSHA        *string `json:"head_sha"`
		DevProcessID   *string `json:"dev_process_id"`
		DevProcessPort *int    `json:"dev_process_port"`
	} `json:"workspace"`
	PreviewURL string `json:"preview_url"`
}

func (c *BridgeClient) Ensure(ctx context.Context, appID string) (*SandboxInfo, error) {
	reqBody := ensureBridgeReq{
		Repository: "", // filled by caller or Git info
		Branch:     "vibeeasy/dev",
	}

	var resp ensureBridgeResp
	err := c.doRequest(ctx, http.MethodPost, fmt.Sprintf("/v1/workspaces/%s/ensure", appID), reqBody, &resp)
	if err != nil {
		return nil, err
	}

	return &SandboxInfo{
		AppID:     resp.Workspace.WorkspaceID,
		Status:    resp.Workspace.Status,
		Branch:    resp.Workspace.Branch,
		URL:       resp.PreviewURL,
		CreatedAt: time.Now(),
	}, nil
}

type execBridgeReq struct {
	Command   string            `json:"command"`
	Args      []string          `json:"args,omitempty"`
	Cwd       string            `json:"cwd,omitempty"`
	Env       map[string]string `json:"env,omitempty"`
	TimeoutMS int               `json:"timeout_ms,omitempty"`
}

type execBridgeResp struct {
	ExitCode int    `json:"exit_code"`
	Stdout   string `json:"stdout"`
	Stderr   string `json:"stderr"`
}

func (c *BridgeClient) Exec(ctx context.Context, appID string, req ExecRequest) (*ExecResult, error) {
	if len(req.Command) == 0 {
		return nil, apperror.Validation("command cannot be empty", nil)
	}

	command := req.Command[0]
	var args []string
	if len(req.Command) > 1 {
		args = req.Command[1:]
	}

	bridgeReq := execBridgeReq{
		Command:   command,
		Args:      args,
		Cwd:       req.Cwd,
		Env:       req.Env,
		TimeoutMS: int(req.Timeout.Milliseconds()),
	}

	var resp execBridgeResp
	err := c.doRequest(ctx, http.MethodPost, fmt.Sprintf("/v1/workspaces/%s/exec", appID), bridgeReq, &resp)
	if err != nil {
		return nil, err
	}

	return &ExecResult{
		ExitCode: resp.ExitCode,
		Stdout:   resp.Stdout,
		Stderr:   resp.Stderr,
	}, nil
}

func (c *BridgeClient) ReadFile(ctx context.Context, appID string, path string) ([]byte, error) {
	res, err := c.Exec(ctx, appID, ExecRequest{
		Command: []string{"cat", path},
	})
	if err != nil {
		return nil, err
	}
	if res.ExitCode != 0 {
		return nil, apperror.NotFound("file", path)
	}
	return []byte(res.Stdout), nil
}

func (c *BridgeClient) WriteFile(ctx context.Context, appID string, path string, content []byte) error {
	dir := path
	if idx := strings.LastIndex(path, "/"); idx != -1 {
		dir = path[:idx]
	}
	if dir != "" {
		_, _ = c.Exec(ctx, appID, ExecRequest{
			Command: []string{"mkdir", "-p", dir},
		})
	}

	// Use shell to write file safely
	res, err := c.Exec(ctx, appID, ExecRequest{
		Command: []string{"sh", "-c", fmt.Sprintf("cat << 'EOF' > %s\n%s\nEOF", path, string(content))},
	})
	if err != nil {
		return err
	}
	if res.ExitCode != 0 {
		return apperror.Internal(fmt.Errorf("failed to write file %s: %s", path, res.Stderr))
	}
	return nil
}

func (c *BridgeClient) ListFiles(ctx context.Context, appID string, path string) ([]FileEntry, error) {
	if path == "" {
		path = "."
	}
	res, err := c.Exec(ctx, appID, ExecRequest{
		Command: []string{"find", path, "-maxdepth", "2"},
	})
	if err != nil {
		return nil, err
	}
	if res.ExitCode != 0 {
		return nil, apperror.NotFound("path", path)
	}

	var entries []FileEntry
	for _, line := range strings.Split(res.Stdout, "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" {
			continue
		}
		entries = append(entries, FileEntry{
			Path: trimmed,
		})
	}
	return entries, nil
}

func (c *BridgeClient) Search(ctx context.Context, appID string, query string) (*SearchResult, error) {
	res, err := c.Exec(ctx, appID, ExecRequest{
		Command: []string{"grep", "-rn", query, "."},
	})
	if err != nil {
		return nil, err
	}

	var matches []SearchMatch
	for _, line := range strings.Split(res.Stdout, "\n") {
		parts := strings.SplitN(line, ":", 3)
		if len(parts) >= 3 {
			matches = append(matches, SearchMatch{
				Path:     parts[0],
				LineText: parts[2],
			})
		}
	}
	return &SearchResult{Matches: matches}, nil
}

func (c *BridgeClient) Processes(ctx context.Context, appID string) ([]ProcessInfo, error) {
	res, err := c.Exec(ctx, appID, ExecRequest{
		Command: []string{"ps", "aux"},
	})
	if err != nil {
		return nil, err
	}

	var procs []ProcessInfo
	for _, line := range strings.Split(res.Stdout, "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" {
			continue
		}
		procs = append(procs, ProcessInfo{
			Command: []string{trimmed},
			Status:  "running",
		})
	}
	return procs, nil
}

func (c *BridgeClient) Logs(ctx context.Context, appID string) ([]string, error) {
	return []string{}, nil
}

func (c *BridgeClient) PreviewURL(ctx context.Context, appID string) (string, error) {
	info, err := c.Ensure(ctx, appID)
	if err != nil {
		return "", err
	}
	return info.URL, nil
}

func (c *BridgeClient) Reset(ctx context.Context, appID string) error {
	return c.doRequest(ctx, http.MethodPost, fmt.Sprintf("/v1/workspaces/%s/recreate", appID), nil, nil)
}

func (c *BridgeClient) Stop(ctx context.Context, appID string) error {
	return c.doRequest(ctx, http.MethodPost, fmt.Sprintf("/v1/workspaces/%s/stop", appID), nil, nil)
}

func (c *BridgeClient) doRequest(ctx context.Context, method string, path string, reqBody any, respBody any) error {
	var bodyReader io.Reader
	if reqBody != nil {
		data, err := json.Marshal(reqBody)
		if err != nil {
			return fmt.Errorf("marshal request: %w", err)
		}
		bodyReader = bytes.NewReader(data)
	}

	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, bodyReader)
	if err != nil {
		return fmt.Errorf("create request: %w", err)
	}

	req.Header.Set("Content-Type", "application/json")
	if c.apiSecret != "" {
		req.Header.Set("Authorization", "Bearer "+c.apiSecret)
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("do request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		bodyBytes, _ := io.ReadAll(resp.Body)
		return apperror.Internal(fmt.Errorf("bridge returned %d: %s", resp.StatusCode, string(bodyBytes)))
	}

	if respBody != nil {
		if err := json.NewDecoder(resp.Body).Decode(respBody); err != nil {
			return fmt.Errorf("decode response: %w", err)
		}
	}

	return nil
}
