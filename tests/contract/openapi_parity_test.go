package contract

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"context"
	"fmt"
	"io"
	"net/http"
	"path/filepath"
	"testing"
	"time"

	"github.com/getkin/kin-openapi/openapi3"
	"github.com/getkin/kin-openapi/openapi3filter"
	"github.com/getkin/kin-openapi/routers/gorillamux"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/testapp"
)

func TestContract_OpenAPISpecValidation(t *testing.T) {
	ctx := context.Background()
	repoRoot := findRepoRoot(t)
	specPath := filepath.Join(repoRoot, "api", "openapi.yaml")

	loader := openapi3.NewLoader()
	doc, err := loader.LoadFromFile(specPath)
	if err != nil {
		t.Fatalf("failed to load %s: %v", specPath, err)
	}

	if err := doc.Validate(ctx); err != nil {
		t.Fatalf("OpenAPI document validation failed: %v", err)
	}
}

func TestContract_OpenAPIResponseParity(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	repoRoot := findRepoRoot(t)
	specPath := filepath.Join(repoRoot, "api", "openapi.yaml")

	loader := openapi3.NewLoader()
	doc, err := loader.LoadFromFile(specPath)
	if err != nil {
		t.Fatalf("failed to load %s: %v", specPath, err)
	}

	router, err := gorillamux.NewRouter(doc)
	if err != nil {
		t.Fatalf("failed to construct openapi router: %v", err)
	}

	if sharedHarness == nil {
		t.Skip("Postgres harness unavailable (Docker not running)")
	}

	app, err := testapp.NewApp(ctx, sharedHarness)
	if err != nil {
		t.Fatalf("failed to bootstrap test app: %v", err)
	}
	defer app.Drain()

	client := app.ClientAs(testapp.DevAdminActor())

	validateResponse := func(t *testing.T, resp *testapp.TestResponse) {
		t.Helper()
		route, pathParams, err := router.FindRoute(resp.Request)
		if err != nil {
			t.Fatalf("failed to find OpenAPI route for %s %s: %v", resp.Request.Method, resp.Request.URL.Path, err)
		}

		input := &openapi3filter.ResponseValidationInput{
			RequestValidationInput: &openapi3filter.RequestValidationInput{
				Request:    resp.Request,
				PathParams: pathParams,
				Route:      route,
			},
			Status:  resp.StatusCode,
			Header:  resp.Headers,
			Body:    io.NopCloser(bytes.NewReader(resp.Body)),
			Options: &openapi3filter.Options{
				IncludeResponseStatus: true,
			},
		}

		if err := openapi3filter.ValidateResponse(ctx, input); err != nil {
			t.Fatalf("OpenAPI response validation failed for %s %s (status %d): %v\nBody: %s",
				resp.Request.Method, resp.Request.URL.Path, resp.StatusCode, err, string(resp.Body))
		}
	}

	// 1. Validation failure: missing name (422)
	badRes := client.PostJSON(t, "/v1/apps", map[string]any{
		"slug": "bad-app",
	})
	badRes.RequireStatus(t, http.StatusUnprocessableEntity)
	validateResponse(t, badRes)

	// 2. Create app (201)
	slug := fmt.Sprintf("contract-app-%d", time.Now().UnixNano()%1000000)
	createRes := client.PostJSON(t, "/v1/apps", map[string]any{
		"name": "Contract App",
		"slug": slug,
	})
	createRes.RequireStatus(t, http.StatusCreated)
	validateResponse(t, createRes)

	var appData struct {
		ID                 string `json:"id"`
		DefaultEnvironment struct {
			ID string `json:"id"`
		} `json:"default_environment"`
	}
	createRes.Decode(t, &appData)

	// 3. List apps (200)
	listRes := client.Get(t, "/v1/apps")
	listRes.RequireStatus(t, http.StatusOK)
	validateResponse(t, listRes)

	// 4. Get app by ID (200)
	getAppRes := client.Get(t, "/v1/apps/"+appData.ID)
	getAppRes.RequireStatus(t, http.StatusOK)
	validateResponse(t, getAppRes)

	// 5. Get non-existent app (404)
	fakeAppID := string(id.PrefixApp) + "01m2r0ecybf55arrmfw5xyjxsa"
	notFoundAppRes := client.Get(t, "/v1/apps/"+fakeAppID)
	notFoundAppRes.RequireStatus(t, http.StatusNotFound)
	validateResponse(t, notFoundAppRes)

	// 6. Get environment by ID (200)
	getEnvRes := client.Get(t, "/v1/environments/"+appData.DefaultEnvironment.ID)
	getEnvRes.RequireStatus(t, http.StatusOK)
	validateResponse(t, getEnvRes)

	// 7. Get non-existent environment (404)
	fakeEnvID := string(id.PrefixEnvironment) + "01m2r0ecybf55arrmfw5xyjxsa"
	notFoundEnvRes := client.Get(t, "/v1/environments/"+fakeEnvID)
	notFoundEnvRes.RequireStatus(t, http.StatusNotFound)
	validateResponse(t, notFoundEnvRes)

	// 8. Upload artifact (201)
	bundle := createValidTarGzBundle(t)
	artRes := client.Post(t, "/v1/artifacts?app_id="+appData.ID, "application/gzip", bundle)
	artRes.RequireStatus(t, http.StatusCreated)
	validateResponse(t, artRes)

	var artData struct {
		ID string `json:"id"`
	}
	artRes.Decode(t, &artData)

	// 9. Get artifact by ID (200)
	getArtRes := client.Get(t, "/v1/artifacts/"+artData.ID)
	getArtRes.RequireStatus(t, http.StatusOK)
	validateResponse(t, getArtRes)

	// 10. Deploy artifact (202)
	deployRes := client.PostJSON(t, "/v1/environments/"+appData.DefaultEnvironment.ID+"/deploy", map[string]any{
		"artifact_id": artData.ID,
	})
	deployRes.RequireStatus(t, http.StatusAccepted)
	validateResponse(t, deployRes)

	var depData struct {
		Operation struct {
			ID string `json:"id"`
		} `json:"operation"`
	}
	deployRes.Decode(t, &depData)

	// 11. Get operation by ID (200)
	getOpRes := client.Get(t, "/v1/operations/"+depData.Operation.ID)
	getOpRes.RequireStatus(t, http.StatusOK)
	validateResponse(t, getOpRes)

	// 12. Get operation steps (200)
	getStepsRes := client.Get(t, "/v1/operations/"+depData.Operation.ID+"/steps")
	getStepsRes.RequireStatus(t, http.StatusOK)
	validateResponse(t, getStepsRes)

	// 13. Cancel operation (200)
	cancelRes := client.PostJSON(t, "/v1/operations/"+depData.Operation.ID+"/cancel", nil)
	cancelRes.RequireStatus(t, http.StatusOK)
	validateResponse(t, cancelRes)

	// 14. Search logs (200)
	logsRes := client.Get(t, "/v1/logs?app_id="+appData.ID)
	logsRes.RequireStatus(t, http.StatusOK)
	validateResponse(t, logsRes)
}

func createValidTarGzBundle(t *testing.T) []byte {
	t.Helper()
	var buf bytes.Buffer
	gw := gzip.NewWriter(&buf)
	tw := tar.NewWriter(gw)

	manifestContent := []byte(`{
		"manifest_version": 1,
		"runtime": "cloudflare-worker",
		"entrypoint": "worker/index.js",
		"assets": { "directory": "assets" }
	}`)

	hdr := &tar.Header{
		Name: "manifest.json",
		Mode: 0644,
		Size: int64(len(manifestContent)),
	}
	if err := tw.WriteHeader(hdr); err != nil {
		t.Fatalf("failed to write tar header: %v", err)
	}
	if _, err := tw.Write(manifestContent); err != nil {
		t.Fatalf("failed to write manifest: %v", err)
	}

	workerContent := []byte(`export default { fetch() { return new Response("ok"); } };`)
	workerHdr := &tar.Header{
		Name: "worker/index.js",
		Mode: 0644,
		Size: int64(len(workerContent)),
	}
	if err := tw.WriteHeader(workerHdr); err != nil {
		t.Fatalf("failed to write worker header: %v", err)
	}
	if _, err := tw.Write(workerContent); err != nil {
		t.Fatalf("failed to write worker: %v", err)
	}

	tw.Close()
	gw.Close()
	return buf.Bytes()
}
