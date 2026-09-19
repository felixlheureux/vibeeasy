package integration

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	"github.com/vibeeasy/platform/internal/providers/cloudflare"
	"github.com/vibeeasy/platform/internal/testapp"
)

func TestIntegration_PreviewReconcilesAmbiguousStart(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	var mu sync.Mutex
	var revision string
	bridge := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		defer mu.Unlock()
		if r.Method == http.MethodPost {
			revision = r.Header.Get("X-Revision-ID")
			// The mutation committed, but its response could not be delivered.
			w.WriteHeader(http.StatusGatewayTimeout)
			return
		}
		json.NewEncoder(w).Encode(map[string]any{"status": "ready", "accepted_generation": 1, "current_revision_id": revision, "url": "https://preview.test"})
	}))
	defer bridge.Close()
	runtime := cloudflare.NewPreviewRuntime(cloudflare.NewBridgeClient(bridge.URL, "", bridge.Client()), nil)
	app, err := testapp.NewApp(ctx, sharedHarness, testapp.WithPreviewRuntime(runtime))
	if err != nil {
		t.Fatal(err)
	}
	defer app.Drain()
	client := app.ClientAs(testapp.DevAdminActor())
	res := client.PostJSON(t, "/v1/apps", map[string]any{"name": "Recover preview", "slug": "recover-preview"})
	res.RequireStatus(t, 201)
	var a struct {
		ID string `json:"id"`
	}
	res.Decode(t, &a)
	res = client.PostJSON(t, "/v1/sources/"+a.ID+"/changesets", map[string]any{"operations": []map[string]any{{"type": "create", "path": "package.json", "content": "{}"}}}, map[string]string{"Idempotency-Key": "source"})
	res.RequireStatus(t, 201)
	var rev struct {
		ID string `json:"revision_id"`
	}
	res.Decode(t, &rev)
	res = client.PostJSON(t, "/v1/previews", map[string]any{"app_id": a.ID, "revision_id": rev.ID}, map[string]string{"Idempotency-Key": "start"})
	res.RequireStatus(t, 202)
	if _, err := app.FlushOutbox(ctx); err != nil {
		t.Fatal(err)
	}
	res = client.Get(t, "/v1/apps/"+a.ID+"/preview")
	var p struct {
		ID string `json:"id"`
	}
	res.Decode(t, &p)
	waitForPreviewStatus(t, client, p.ID, "ready", 5*time.Second)
}
