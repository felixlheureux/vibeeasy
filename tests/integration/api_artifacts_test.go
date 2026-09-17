package integration

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/testapp"
)

func TestAPI_ArtifactsLifecycleAndDeduplication(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	app, err := testapp.NewApp(ctx, sharedHarness)
	if err != nil {
		t.Fatalf("failed to bootstrap test app: %v", err)
	}
	defer app.Drain()

	client := app.ClientAs(testapp.DevAdminActor())

	// 1. Create parent app
	createRes := client.PostJSON(t, "/v1/apps", map[string]any{
		"name": "Artifact Test App",
		"slug": fmt.Sprintf("artifact-app-%d", time.Now().UnixNano()%1000000),
	})
	createRes.RequireStatus(t, http.StatusCreated)

	var appData struct {
		ID string `json:"id"`
	}
	createRes.Decode(t, &appData)

	// 2. Build valid test archive
	bundle := testapp.BuildTestArtifactArchive(t, "CREATE TABLE users (id INT);")

	// 3. Upload artifact
	uploadPath := fmt.Sprintf("/v1/artifacts?app_id=%s", appData.ID)
	uploadRes := client.Post(t, uploadPath, "application/gzip", bundle.ArchiveBytes)
	uploadRes.RequireStatus(t, http.StatusCreated)

	var art1 struct {
		ID       string `json:"id"`
		Object   string `json:"object"`
		SHA256   string `json:"sha256"`
		ByteSize int64  `json:"byte_size"`
		Status   string `json:"status"`
	}
	uploadRes.Decode(t, &art1)

	if !strings.HasPrefix(art1.ID, string(id.PrefixArtifact)) {
		t.Fatalf("expected artifact ID prefix '%s', got '%s'", id.PrefixArtifact, art1.ID)
	}
	if art1.SHA256 != bundle.SHA256 {
		t.Errorf("expected sha256 %s, got %s", bundle.SHA256, art1.SHA256)
	}
	if art1.Status != "ready" {
		t.Errorf("expected status ready, got %s", art1.Status)
	}

	// 4. Upload identical bundle again (content-addressed deduplication)
	dupUploadRes := client.Post(t, uploadPath, "application/gzip", bundle.ArchiveBytes)
	dupUploadRes.RequireStatus(t, http.StatusCreated)

	var art2 struct {
		ID     string `json:"id"`
		SHA256 string `json:"sha256"`
	}
	dupUploadRes.Decode(t, &art2)

	if art2.ID != art1.ID {
		t.Errorf("expected deduplicated artifact ID '%s', got new ID '%s'", art1.ID, art2.ID)
	}

	// 5. Query artifact by ID
	getRes := client.Get(t, fmt.Sprintf("/v1/artifacts/%s", art1.ID))
	getRes.RequireStatus(t, http.StatusOK)

	var inspectedArt struct {
		ID       string         `json:"id"`
		Manifest map[string]any `json:"manifest"`
	}
	getRes.Decode(t, &inspectedArt)
	if inspectedArt.ID != art1.ID {
		t.Errorf("expected ID '%s', got '%s'", art1.ID, inspectedArt.ID)
	}
	if inspectedArt.Manifest["runtime"] != "cloudflare-worker" {
		t.Errorf("expected runtime cloudflare-worker, got %v", inspectedArt.Manifest["runtime"])
	}
}
