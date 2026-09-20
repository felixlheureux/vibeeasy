package sandbox

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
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
		baseURL:    strings.TrimRight(baseURL, "/"),
		apiSecret:  apiSecret,
		httpClient: &http.Client{},
	}
}

type hydrateBridgeReq struct {
	RepositoryFullName string `json:"repository_full_name"`
	Branch             string `json:"branch"`
}

func (c *BridgeClient) Hydrate(ctx context.Context, appID string, spec WorkspaceSpec) error {
	reqBody := hydrateBridgeReq{
		RepositoryFullName: spec.RepositoryFullName,
		Branch:             spec.Branch,
	}
	return c.doJSON(ctx, http.MethodPost, fmt.Sprintf("/v1/workspaces/%s/hydrate", appID), reqBody, nil)
}

type ensureBridgeReq struct {
	RepositoryFullName string `json:"repository_full_name"`
	Branch             string `json:"branch"`
}

type ensureBridgeResp struct {
	Status     string            `json:"status"`
	URL        string            `json:"url"`
	SandboxURL string            `json:"sandbox_url"`
	Timings    *WorkspaceTimings `json:"timings_ms,omitempty"`
	Workspace  struct {
		WorkspaceID   string  `json:"workspace_id"`
		Status        string  `json:"status"`
		Branch        string  `json:"branch"`
		HeadSHA       *string `json:"head_sha"`
		DevProcessID  *string `json:"dev_process_id"`
		DevProcessPID *int    `json:"dev_process_pid"`
	} `json:"workspace"`
}

func (c *BridgeClient) Ensure(ctx context.Context, appID string, spec WorkspaceSpec) (*SandboxInfo, error) {
	reqBody := ensureBridgeReq{
		RepositoryFullName: spec.RepositoryFullName,
		Branch:             spec.Branch,
	}

	var resp ensureBridgeResp
	err := c.doJSON(ctx, http.MethodPost, fmt.Sprintf("/v1/workspaces/%s/ensure", appID), reqBody, &resp)
	if err != nil {
		return nil, err
	}

	status := resp.Status
	if status == "" {
		status = resp.Workspace.Status
	}
	urlStr := resp.URL
	if urlStr == "" {
		urlStr = resp.SandboxURL
	}

	return &SandboxInfo{
		AppID:     appID,
		Status:    status,
		Branch:    resp.Workspace.Branch,
		URL:       urlStr,
		Timings:   resp.Timings,
		CreatedAt: time.Now(),
	}, nil
}

type execBridgeReq struct {
	Argv      []string          `json:"argv"`
	Cwd       string            `json:"cwd,omitempty"`
	Env       map[string]string `json:"env,omitempty"`
	TimeoutMS int               `json:"timeout_ms,omitempty"`
}

type execBridgeResp struct {
	ExitCode  int    `json:"exit_code"`
	Stdout    string `json:"stdout"`
	Stderr    string `json:"stderr"`
	TimedOut  bool   `json:"timed_out,omitempty"`
	Truncated bool   `json:"truncated,omitempty"`
}

func (c *BridgeClient) Exec(ctx context.Context, appID string, req ExecRequest) (*ExecResult, error) {
	argv := req.Argv
	if len(argv) == 0 {
		argv = req.Command
	}
	if len(argv) == 0 {
		return nil, apperror.Validation("command argv cannot be empty", nil)
	}

	bridgeReq := execBridgeReq{
		Argv:      argv,
		Cwd:       req.Cwd,
		Env:       req.Env,
		TimeoutMS: int(req.Timeout.Milliseconds()),
	}

	var resp execBridgeResp
	err := c.doJSON(ctx, http.MethodPost, fmt.Sprintf("/v1/workspaces/%s/exec", appID), bridgeReq, &resp)
	if err != nil {
		return nil, err
	}

	return &ExecResult{
		ExitCode:  resp.ExitCode,
		Stdout:    resp.Stdout,
		Stderr:    resp.Stderr,
		TimedOut:  resp.TimedOut,
		Truncated: resp.Truncated,
	}, nil
}

func (c *BridgeClient) ReadFile(ctx context.Context, appID string, path string) ([]byte, error) {
	endpoint := fmt.Sprintf("/v1/workspaces/%s/file?path=%s", appID, url.QueryEscape(path))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.baseURL+endpoint, nil)
	if err != nil {
		return nil, fmt.Errorf("create read file request: %w", err)
	}
	c.setAuth(req)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("do read file request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNotFound {
		return nil, apperror.NotFound("file", path)
	}
	if resp.StatusCode >= 400 {
		bodyBytes, _ := io.ReadAll(resp.Body)
		return nil, apperror.Internal(fmt.Errorf("bridge read file error %d: %s", resp.StatusCode, string(bodyBytes)))
	}

	return io.ReadAll(resp.Body)
}

func (c *BridgeClient) WriteFile(ctx context.Context, appID string, path string, content []byte) error {
	endpoint := fmt.Sprintf("/v1/workspaces/%s/file?path=%s", appID, url.QueryEscape(path))
	req, err := http.NewRequestWithContext(ctx, http.MethodPut, c.baseURL+endpoint, bytes.NewReader(content))
	if err != nil {
		return fmt.Errorf("create write file request: %w", err)
	}
	req.Header.Set("Content-Type", "application/octet-stream")
	c.setAuth(req)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("do write file request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		bodyBytes, _ := io.ReadAll(resp.Body)
		return apperror.Internal(fmt.Errorf("bridge write file error %d: %s", resp.StatusCode, string(bodyBytes)))
	}

	return nil
}

type listFilesBridgeResp struct {
	Files []FileEntry `json:"files"`
}

func (c *BridgeClient) ListFiles(ctx context.Context, appID string, path string) ([]FileEntry, error) {
	endpoint := fmt.Sprintf("/v1/workspaces/%s/files?path=%s", appID, url.QueryEscape(path))
	var resp listFilesBridgeResp
	err := c.doJSON(ctx, http.MethodGet, endpoint, nil, &resp)
	if err != nil {
		return nil, err
	}
	return resp.Files, nil
}

type checkpointBridgeReq struct {
	Message string `json:"message"`
}

func (c *BridgeClient) Checkpoint(ctx context.Context, appID string, message string) (*CheckpointResult, error) {
	reqBody := checkpointBridgeReq{Message: message}
	var res CheckpointResult
	err := c.doJSON(ctx, http.MethodPost, fmt.Sprintf("/v1/workspaces/%s/checkpoint", appID), reqBody, &res)
	if err != nil {
		return nil, err
	}
	return &res, nil
}

type bridgeLogsResp struct {
	ProcessID *string  `json:"process_id"`
	Stdout    string   `json:"stdout"`
	Stderr    string   `json:"stderr"`
	Truncated bool     `json:"truncated"`
	Status    string   `json:"status"`
	DevServer []string `json:"dev_server,omitempty"`
}

func (c *BridgeClient) Logs(ctx context.Context, appID string, limit int) (*SandboxLogs, error) {
	endpoint := fmt.Sprintf("/v1/workspaces/%s/logs", appID)
	if limit > 0 {
		endpoint = fmt.Sprintf("%s?limit=%d", endpoint, limit)
	}
	var raw bridgeLogsResp
	err := c.doJSON(ctx, http.MethodGet, endpoint, nil, &raw)
	if err != nil {
		return nil, err
	}

	lines := raw.DevServer
	if len(lines) == 0 && (raw.Stdout != "" || raw.Stderr != "") {
		fullText := raw.Stdout
		if raw.Stderr != "" {
			if fullText != "" {
				fullText += "\n"
			}
			fullText += raw.Stderr
		}
		for _, l := range strings.Split(fullText, "\n") {
			if trimmed := strings.TrimSpace(l); trimmed != "" {
				lines = append(lines, trimmed)
			}
		}
	}

	return &SandboxLogs{DevServer: lines}, nil
}

type inspectBridgeResp struct {
	Workspace struct {
		WorkspaceID    string  `json:"workspace_id"`
		Status         string  `json:"status"`
		Branch         string  `json:"branch"`
		HeadSHA        *string `json:"head_sha"`
		DevProcessID   *string `json:"dev_process_id"`
		DevProcessPID  *int    `json:"dev_process_pid"`
		DevProcessPort *int    `json:"dev_process_port"`
	} `json:"workspace"`
}

func (c *BridgeClient) Inspect(ctx context.Context, appID string) (*InspectResult, error) {
	var resp inspectBridgeResp
	err := c.doJSON(ctx, http.MethodGet, fmt.Sprintf("/v1/workspaces/%s", appID), nil, &resp)
	if err != nil {
		return nil, err
	}

	state := "stopped"
	if resp.Workspace.Status == "ready" && resp.Workspace.DevProcessID != nil {
		state = "running"
	}

	return &InspectResult{
		Status: resp.Workspace.Status,
		DevServer: InspectDevServer{
			State:     state,
			ProcessID: resp.Workspace.DevProcessID,
			PID:       resp.Workspace.DevProcessPID,
			Port:      resp.Workspace.DevProcessPort,
		},
		Workspace: InspectWorkspace{
			Path: "/workspace/app",
		},
	}, nil
}

func (c *BridgeClient) DestroySandbox(ctx context.Context, appID string) error {
	return c.doJSON(ctx, http.MethodPost, fmt.Sprintf("/v1/workspaces/%s/destroy", appID), nil, nil)
}

func (c *BridgeClient) setAuth(req *http.Request) {
	if c.apiSecret != "" {
		req.Header.Set("Authorization", "Bearer "+c.apiSecret)
	}
}

func (c *BridgeClient) doJSON(ctx context.Context, method string, path string, reqBody any, respBody any) error {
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

	if reqBody != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	c.setAuth(req)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("do request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNotFound {
		return apperror.NotFound("resource", path)
	}
	if resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden {
		return apperror.New(apperror.CodeUnauthorized, "sandbox bridge unauthorized")
	}
	if resp.StatusCode >= 400 {
		bodyBytes, _ := io.ReadAll(resp.Body)
		return apperror.Internal(fmt.Errorf("bridge error %d: %s", resp.StatusCode, string(bodyBytes)))
	}

	if respBody != nil && resp.StatusCode != http.StatusNoContent {
		if err := json.NewDecoder(resp.Body).Decode(respBody); err != nil {
			return fmt.Errorf("decode response: %w", err)
		}
	}

	return nil
}
