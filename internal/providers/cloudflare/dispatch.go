package cloudflare

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"sort"
	"time"

	"github.com/cloudflare/cloudflare-go/v4/option"
)

// DeployWorker deploys a user script bundle to a Workers for Platforms dispatch namespace.
func (c *SDKClient) DeployWorker(ctx context.Context, req DeployWorkerRequest) (DeployWorkerResult, error) {
	if req.DispatchNamespace == "" {
		req.DispatchNamespace = "platform-dev"
	}

	mainModule := "index.js"

	// Prepare bindings
	var bindings []map[string]any

	// D1 database bindings (deterministic sort by name)
	d1Names := make([]string, 0, len(req.D1Databases))
	for name := range req.D1Databases {
		d1Names = append(d1Names, name)
	}
	sort.Strings(d1Names)
	for _, name := range d1Names {
		bindings = append(bindings, map[string]any{
			"type": "d1",
			"name": name,
			"id":   req.D1Databases[name],
		})
	}

	// Environment variable bindings (deterministic sort by name)
	envKeys := make([]string, 0, len(req.EnvironmentVars))
	for k := range req.EnvironmentVars {
		envKeys = append(envKeys, k)
	}
	sort.Strings(envKeys)
	for _, k := range envKeys {
		bindings = append(bindings, map[string]any{
			"type": "plain_text",
			"name": k,
			"text": req.EnvironmentVars[k],
		})
	}

	metadata := map[string]any{
		"main_module":         mainModule,
		"bindings":            bindings,
		"compatibility_date":  "2024-01-01",
		"compatibility_flags": []string{"nodejs_compat"},
	}
	if req.AssetsJWT != "" {
		metadata["assets"] = map[string]any{
			"jwt": req.AssetsJWT,
		}
	}

	metaJSON, err := json.Marshal(metadata)
	if err != nil {
		return DeployWorkerResult{}, fmt.Errorf("marshal worker metadata: %w", err)
	}

	// Build multipart/form-data
	body := new(bytes.Buffer)
	mpWriter := multipart.NewWriter(body)

	// Part 1: metadata
	metaHeader := make(textproto.MIMEHeader)
	metaHeader.Set("Content-Disposition", `form-data; name="metadata"; filename="metadata.json"`)
	metaHeader.Set("Content-Type", "application/json")
	metaPart, err := mpWriter.CreatePart(metaHeader)
	if err != nil {
		return DeployWorkerResult{}, fmt.Errorf("create metadata part: %w", err)
	}
	if _, err := metaPart.Write(metaJSON); err != nil {
		return DeployWorkerResult{}, fmt.Errorf("write metadata part: %w", err)
	}

	// Part 2: script file
	scriptHeader := make(textproto.MIMEHeader)
	scriptHeader.Set("Content-Disposition", fmt.Sprintf(`form-data; name="%s"; filename="%s"`, mainModule, mainModule))
	scriptHeader.Set("Content-Type", "application/javascript+module")
	scriptPart, err := mpWriter.CreatePart(scriptHeader)
	if err != nil {
		return DeployWorkerResult{}, fmt.Errorf("create script part: %w", err)
	}
	if _, err := scriptPart.Write(req.ScriptContent); err != nil {
		return DeployWorkerResult{}, fmt.Errorf("write script part: %w", err)
	}

	if err := mpWriter.Close(); err != nil {
		return DeployWorkerResult{}, fmt.Errorf("close multipart writer: %w", err)
	}

	path := fmt.Sprintf("accounts/%s/workers/dispatch/namespaces/%s/scripts/%s", c.accountID, req.DispatchNamespace, req.ScriptName)

	var envelope struct {
		Result struct {
			ID string `json:"id"`
		} `json:"result"`
		Success bool `json:"success"`
	}

	err = c.client.Execute(
		ctx,
		http.MethodPut,
		path,
		body.Bytes(),
		&envelope,
		option.WithHeader("Content-Type", mpWriter.FormDataContentType()),
	)
	if err != nil {
		return DeployWorkerResult{}, NormalizeError(err, true)
	}

	depID := envelope.Result.ID
	if depID == "" {
		depID = fmt.Sprintf("dep_%s_%d", req.ScriptName, time.Now().Unix())
	}

	return DeployWorkerResult{
		DeploymentID: depID,
		AvailableAt:  time.Now().UTC(),
	}, nil
}
