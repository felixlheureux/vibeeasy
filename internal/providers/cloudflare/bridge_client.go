package cloudflare

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/platform/logging"
	"github.com/vibeeasy/platform/internal/source"
)

// BridgeClient interacts with the Sandbox Bridge Worker over HTTP/JSON & tar stream.
type BridgeClient struct {
	baseURL    string
	token      string
	httpClient *http.Client
}

// NewBridgeClient initializes a new BridgeClient.
func NewBridgeClient(baseURL, token string, client *http.Client) *BridgeClient {
	if client == nil {
		client = &http.Client{Timeout: 60 * time.Second}
	}
	return &BridgeClient{
		baseURL:    strings.TrimSuffix(baseURL, "/"),
		token:      token,
		httpClient: client,
	}
}

func (c *BridgeClient) doRequest(ctx context.Context, method, path string, body io.Reader, contentType string, headers map[string]string) (*http.Response, error) {
	reqURL := fmt.Sprintf("%s%s", c.baseURL, path)
	req, err := http.NewRequestWithContext(ctx, method, reqURL, body)
	if err != nil {
		return nil, fmt.Errorf("create bridge request: %w", err)
	}

	if c.token != "" {
		req.Header.Set("Authorization", "Bearer "+c.token)
	}
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}

	for k, v := range headers {
		req.Header.Set(k, v)
	}

	// Propagate request / operation correlation if present in context
	if reqID := logging.RequestIDFromContext(ctx); reqID != "" {
		req.Header.Set("X-Request-ID", reqID)
	}

	return c.httpClient.Do(req)
}

func (c *BridgeClient) parseResponse(resp *http.Response) (*BridgeRuntimeResponse, error) {
	defer resp.Body.Close()
	respBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, normalizeBridgeRequestError(resp.Request.Method, resp.StatusCode, nil, fmt.Errorf("read response body: %w", err))
	}

	if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		var runtimeResp BridgeRuntimeResponse
		if err := json.Unmarshal(respBytes, &runtimeResp); err != nil {
			return nil, normalizeBridgeRequestError(resp.Request.Method, resp.StatusCode, nil, fmt.Errorf("decode bridge response: %w", err))
		}
		return &runtimeResp, nil
	}

	var errResp BridgeErrorResponse
	_ = json.Unmarshal(respBytes, &errResp)
	return nil, normalizeBridgeRequestError(resp.Request.Method, resp.StatusCode, &errResp, nil)
}

// Start invokes the bridge to start or resume a preview sandbox session.
func (c *BridgeClient) Start(
	ctx context.Context,
	previewID, appID, targetRevID uuid.UUID,
	gen int64,
	tarArchive []byte,
	digest string,
) (*BridgeRuntimeResponse, error) {
	path := fmt.Sprintf("/v1/previews/%s/start", previewID)
	headers := map[string]string{
		"X-Preview-Generation": fmt.Sprintf("%d", gen),
		"X-App-ID":             appID.String(),
		"X-Revision-ID":        targetRevID.String(),
		"X-Snapshot-Digest":    digest,
	}

	resp, err := c.doRequest(ctx, http.MethodPost, path, bytes.NewReader(tarArchive), "application/gzip", headers)
	if err != nil {
		return nil, NormalizeBridgeError(0, nil, err)
	}
	return c.parseResponse(resp)
}

// Sync invokes the bridge to synchronize source files to a target revision.
func (c *BridgeClient) Sync(
	ctx context.Context,
	previewID, targetRevID uuid.UUID,
	expectedRevID *uuid.UUID,
	gen int64,
	tarArchive []byte,
	digest string,
) (*BridgeRuntimeResponse, error) {
	path := fmt.Sprintf("/v1/previews/%s/sync", previewID)
	headers := map[string]string{
		"X-Preview-Generation": fmt.Sprintf("%d", gen),
		"X-Target-Revision-ID": targetRevID.String(),
		"X-Snapshot-Digest":    digest,
	}
	if expectedRevID != nil {
		headers["X-Expected-Revision-ID"] = expectedRevID.String()
	}

	resp, err := c.doRequest(ctx, http.MethodPost, path, bytes.NewReader(tarArchive), "application/gzip", headers)
	if err != nil {
		return nil, NormalizeBridgeError(0, nil, err)
	}
	return c.parseResponse(resp)
}

// Reset invokes the bridge to wipe disposable resources, reapply migrations, and restart.
func (c *BridgeClient) Reset(
	ctx context.Context,
	previewID, targetRevID uuid.UUID,
	gen int64,
	tarArchive []byte,
	digest string,
) (*BridgeRuntimeResponse, error) {
	path := fmt.Sprintf("/v1/previews/%s/reset", previewID)
	headers := map[string]string{
		"X-Preview-Generation": fmt.Sprintf("%d", gen),
		"X-Target-Revision-ID": targetRevID.String(),
		"X-Snapshot-Digest":    digest,
	}

	resp, err := c.doRequest(ctx, http.MethodPost, path, bytes.NewReader(tarArchive), "application/gzip", headers)
	if err != nil {
		return nil, NormalizeBridgeError(0, nil, err)
	}
	return c.parseResponse(resp)
}

// Restart recycles active compute without modifying resources or files.
func (c *BridgeClient) Restart(
	ctx context.Context,
	previewID uuid.UUID,
	gen int64,
	snapshot *source.RevisionSnapshot,
) (*BridgeRuntimeResponse, error) {
	path := fmt.Sprintf("/v1/previews/%s/restart", previewID)
	reqBody, _ := json.Marshal(SimpleCommandRequest{Generation: gen, Command: "restart"})
	headers := map[string]string{
		"X-Preview-Generation": fmt.Sprintf("%d", gen),
	}

	contentType := "application/json"
	if snapshot != nil {
		reqBody = snapshot.Archive
		contentType = "application/gzip"
		headers["X-Revision-ID"] = snapshot.RevisionID.String()
		headers["X-Snapshot-Digest"] = snapshot.Digest
	}
	resp, err := c.doRequest(ctx, http.MethodPost, path, bytes.NewReader(reqBody), contentType, headers)
	if err != nil {
		return nil, NormalizeBridgeError(0, nil, err)
	}
	return c.parseResponse(resp)
}

// Stop releases sandbox compute resources.
func (c *BridgeClient) Stop(
	ctx context.Context,
	previewID uuid.UUID,
	gen int64,
) (*BridgeRuntimeResponse, error) {
	path := fmt.Sprintf("/v1/previews/%s/stop", previewID)
	reqBody, _ := json.Marshal(SimpleCommandRequest{Generation: gen, Command: "stop"})
	headers := map[string]string{
		"X-Preview-Generation": fmt.Sprintf("%d", gen),
	}

	resp, err := c.doRequest(ctx, http.MethodPost, path, bytes.NewReader(reqBody), "application/json", headers)
	if err != nil {
		return nil, NormalizeBridgeError(0, nil, err)
	}
	return c.parseResponse(resp)
}

// Inspect queries current runtime state from the bridge.
func (c *BridgeClient) Inspect(ctx context.Context, previewID uuid.UUID) (*BridgeRuntimeResponse, error) {
	path := fmt.Sprintf("/v1/previews/%s", previewID)
	resp, err := c.doRequest(ctx, http.MethodGet, path, nil, "", nil)
	if err != nil {
		return nil, normalizeBridgeRequestError(http.MethodGet, 0, nil, err)
	}
	return c.parseResponse(resp)
}

// Logs returns recent stdout/stderr output lines from the preview process.
func (c *BridgeClient) Logs(ctx context.Context, previewID uuid.UUID) ([]string, error) {
	path := fmt.Sprintf("/v1/previews/%s/logs", previewID)
	resp, err := c.doRequest(ctx, http.MethodGet, path, nil, "", nil)
	if err != nil {
		return nil, normalizeBridgeRequestError(http.MethodGet, 0, nil, err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		respBytes, _ := io.ReadAll(resp.Body)
		var errResp BridgeErrorResponse
		_ = json.Unmarshal(respBytes, &errResp)
		return nil, normalizeBridgeRequestError(resp.Request.Method, resp.StatusCode, &errResp, nil)
	}

	var logsResp BridgeLogsResponse
	if err := json.NewDecoder(resp.Body).Decode(&logsResp); err != nil {
		return nil, err
	}
	return logsResp.Logs, nil
}

func normalizeBridgeRequestError(method string, status int, response *BridgeErrorResponse, cause error) error {
	err := NormalizeBridgeError(status, response, cause)
	if method == http.MethodGet {
		if provider, ok := err.(*ProviderError); ok && provider.Outcome == OutcomeNeedsReconcile {
			provider.Outcome = OutcomeSafeToRetry
		}
	}
	return err
}
