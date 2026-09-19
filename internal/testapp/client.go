package testapp

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
)

// TestResponse wraps an HTTP response with test assertion helpers.
type TestResponse struct {
	Request    *http.Request
	StatusCode int
	Headers    http.Header
	Body       []byte
	t          *testing.T
}

// Header returns the first value of the specified header.
func (r *TestResponse) Header(key string) string {
	return r.Headers.Get(key)
}

// RequireStatus asserts that the response HTTP status code matches expected.
func (r *TestResponse) RequireStatus(t *testing.T, expected int) *TestResponse {
	t.Helper()
	if r.StatusCode != expected {
		t.Fatalf("expected HTTP status %d, got %d. Response body: %s", expected, r.StatusCode, string(r.Body))
	}
	return r
}

// RequireRequestID asserts that the Request-Id header is present and starts with req_.
func (r *TestResponse) RequireRequestID(t *testing.T) string {
	t.Helper()
	reqID := r.Header("Request-Id")
	if reqID == "" {
		t.Fatal("expected Request-Id header in response, but none was present")
	}
	if !strings.HasPrefix(reqID, string(id.PrefixRequest)) {
		t.Fatalf("expected Request-Id to start with '%s', got '%s'", id.PrefixRequest, reqID)
	}
	return reqID
}

// Decode unmarshals the JSON response body into target.
func (r *TestResponse) Decode(t *testing.T, target any) {
	t.Helper()
	if err := json.Unmarshal(r.Body, target); err != nil {
		t.Fatalf("failed to unmarshal response JSON into %T: %v (body: %s)", target, err, string(r.Body))
	}
}

// TestClient executes authenticated HTTP requests against the test server.
type TestClient struct {
	baseURL    string
	httpClient *http.Client
	actor      identity.Actor
}

// NewTestClient creates a TestClient targeting baseURL as the given actor.
func NewTestClient(baseURL string, actor identity.Actor) *TestClient {
	return &TestClient{
		baseURL:    strings.TrimRight(baseURL, "/"),
		httpClient: &http.Client{},
		actor:      actor,
	}
}

// Get performs an authenticated GET request.
func (c *TestClient) Get(t *testing.T, path string, headers ...map[string]string) *TestResponse {
	t.Helper()
	return c.do(t, http.MethodGet, path, nil, headers...)
}

// Post performs an authenticated POST request with raw body and content type.
func (c *TestClient) Post(t *testing.T, path string, contentType string, body []byte, headers ...map[string]string) *TestResponse {
	t.Helper()
	h := map[string]string{"Content-Type": contentType}
	if len(headers) > 0 {
		for k, v := range headers[0] {
			h[k] = v
		}
	}
	return c.do(t, http.MethodPost, path, bytes.NewReader(body), h)
}

// PostJSON performs an authenticated POST request with JSON-encoded payload.
func (c *TestClient) PostJSON(t *testing.T, path string, payload any, headers ...map[string]string) *TestResponse {
	t.Helper()
	var bodyReader io.Reader
	if payload != nil {
		data, err := json.Marshal(payload)
		if err != nil {
			t.Fatalf("failed to marshal JSON request payload: %v", err)
		}
		bodyReader = bytes.NewReader(data)
	}
	h := map[string]string{"Content-Type": "application/json"}
	if len(headers) > 0 {
		for k, v := range headers[0] {
			h[k] = v
		}
	}
	return c.do(t, http.MethodPost, path, bodyReader, h)
}

// PutJSON performs an authenticated PUT request with JSON-encoded payload.
func (c *TestClient) PutJSON(t *testing.T, path string, payload any, headers ...map[string]string) *TestResponse {
	t.Helper()
	var bodyReader io.Reader
	if payload != nil {
		data, err := json.Marshal(payload)
		if err != nil {
			t.Fatalf("failed to marshal JSON request payload: %v", err)
		}
		bodyReader = bytes.NewReader(data)
	}
	h := map[string]string{"Content-Type": "application/json"}
	if len(headers) > 0 {
		for k, v := range headers[0] {
			h[k] = v
		}
	}
	return c.do(t, http.MethodPut, path, bodyReader, h)
}

// Delete performs an authenticated DELETE request.
func (c *TestClient) Delete(t *testing.T, path string, headers ...map[string]string) *TestResponse {
	t.Helper()
	return c.do(t, http.MethodDelete, path, nil, headers...)
}

func (c *TestClient) do(t *testing.T, method, path string, body io.Reader, headers ...map[string]string) *TestResponse {
	t.Helper()

	url := c.baseURL + "/" + strings.TrimLeft(path, "/")
	req, err := http.NewRequest(method, url, body)
	if err != nil {
		t.Fatalf("failed to build http request %s %s: %v", method, url, err)
	}

	// Set test authentication header
	token := identity.TestToken(c.actor)
	if c.actor.ID == identity.DevAdminID {
		token = identity.DevAdminToken
	} else if c.actor.ID == identity.DevAgentID {
		token = identity.DevAgentToken
	}
	req.Header.Set("Authorization", fmt.Sprintf("Bearer %s", token))

	// Merge additional headers
	for _, h := range headers {
		for k, v := range h {
			req.Header.Set(k, v)
		}
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		t.Fatalf("http request failed %s %s: %v", method, url, err)
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("failed to read response body: %v", err)
	}

	res := &TestResponse{
		Request:    req,
		StatusCode: resp.StatusCode,
		Headers:    resp.Header,
		Body:       respBody,
		t:          t,
	}

	// Always assert Request-Id on every API response
	res.RequireRequestID(t)

	return res
}
