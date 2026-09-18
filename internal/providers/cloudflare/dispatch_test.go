package cloudflare

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"mime"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/cloudflare/cloudflare-go/v4/option"
)

func TestSDKClient_DeployWorker_MultipartForm(t *testing.T) {
	testScript := []byte("export default { fetch() { return new Response('hello world'); } };")
	d1DatabaseID := "d1-uuid-12345"
	scriptName := "my-customer-worker"
	namespace := "platform-dev"

	var receivedMetadata []byte
	var receivedScript []byte
	var receivedContentType string

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPut {
			t.Errorf("expected PUT request, got %s", r.Method)
		}
		expectedPath := "/accounts/test-account/workers/dispatch/namespaces/" + namespace + "/scripts/" + scriptName
		if r.URL.Path != expectedPath {
			t.Errorf("expected path %s, got %s", expectedPath, r.URL.Path)
		}

		receivedContentType = r.Header.Get("Content-Type")
		mediaType, params, err := mime.ParseMediaType(receivedContentType)
		if err != nil {
			t.Fatalf("parse media type: %v", err)
		}
		if !strings.HasPrefix(mediaType, "multipart/") {
			t.Fatalf("expected multipart content-type, got %s", mediaType)
		}

		mr := multipart.NewReader(r.Body, params["boundary"])
		for {
			p, err := mr.NextPart()
			if err == io.EOF {
				break
			}
			if err != nil {
				t.Fatalf("read multipart part: %v", err)
			}

			partBytes, err := io.ReadAll(p)
			if err != nil {
				t.Fatalf("read part body: %v", err)
			}

			partName := p.FormName()
			if partName == "metadata" || p.FileName() == "metadata.json" {
				receivedMetadata = partBytes
			} else {
				receivedScript = partBytes
			}
		}

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{
			"success": true,
			"result": {
				"id": "` + scriptName + `"
			}
		}`))
	}))
	defer server.Close()

	client := NewSDKClient("fake-token", "test-account", option.WithBaseURL(server.URL))

	req := DeployWorkerRequest{
		DispatchNamespace: namespace,
		ScriptName:        scriptName,
		ScriptContent:     testScript,
		D1Databases: map[string]string{
			"DB": d1DatabaseID,
		},
		EnvironmentVars: map[string]string{
			"API_KEY": "secret123",
		},
	}

	res, err := client.DeployWorker(context.Background(), req)
	if err != nil {
		t.Fatalf("DeployWorker failed: %v", err)
	}

	if res.DeploymentID == "" {
		t.Fatal("expected non-empty deployment ID")
	}

	// 1. Assert script bytes were transmitted
	if !bytes.Equal(receivedScript, testScript) {
		t.Fatalf("expected script content %q, got %q", string(testScript), string(receivedScript))
	}

	// 2. Assert metadata.json was parsed and contains bindings
	if len(receivedMetadata) == 0 {
		t.Fatal("expected metadata part to be present in multipart upload")
	}

	var metadata struct {
		MainModule string `json:"main_module"`
		Bindings   []struct {
			Type string `json:"type"`
			Name string `json:"name"`
			ID   string `json:"id,omitempty"`
			Text string `json:"text,omitempty"`
		} `json:"bindings"`
		CompatibilityDate string `json:"compatibility_date"`
	}

	if err := json.Unmarshal(receivedMetadata, &metadata); err != nil {
		t.Fatalf("failed to unmarshal metadata JSON: %v. Raw: %s", err, string(receivedMetadata))
	}

	if metadata.MainModule == "" {
		t.Error("expected non-empty main_module in metadata")
	}

	var foundD1, foundEnv bool
	for _, b := range metadata.Bindings {
		if b.Type == "d1" && b.Name == "DB" && b.ID == d1DatabaseID {
			foundD1 = true
		}
		if b.Type == "plain_text" && b.Name == "API_KEY" && b.Text == "secret123" {
			foundEnv = true
		}
	}

	if !foundD1 {
		t.Errorf("expected D1 binding for 'DB' with ID '%s' in metadata bindings: %+v", d1DatabaseID, metadata.Bindings)
	}
	if !foundEnv {
		t.Errorf("expected plain_text binding for 'API_KEY' in metadata bindings: %+v", metadata.Bindings)
	}
}
