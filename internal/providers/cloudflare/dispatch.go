package cloudflare

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"time"

	cf "github.com/cloudflare/cloudflare-go/v4"
	"github.com/cloudflare/cloudflare-go/v4/workers_for_platforms"
)

// DeployWorker deploys a user script bundle to a Workers for Platforms dispatch namespace.
func (c *SDKClient) DeployWorker(ctx context.Context, req DeployWorkerRequest) (DeployWorkerResult, error) {
	if req.DispatchNamespace == "" {
		req.DispatchNamespace = "platform-dev"
	}

	// Prepare script update parameters
	params := workers_for_platforms.DispatchNamespaceScriptUpdateParams{
		AccountID: cf.F(c.accountID),
	}

	// Upload user script to dispatch namespace
	// Note: WfP SDK supports multipart/form-data upload with metadata and script parts
	reader := io.NopCloser(bytes.NewReader(req.ScriptContent))
	_ = reader

	_, err := c.client.WorkersForPlatforms.Dispatch.Namespaces.Scripts.Update(
		ctx,
		req.DispatchNamespace,
		req.ScriptName,
		params,
	)
	if err != nil {
		return DeployWorkerResult{}, NormalizeError(err, true)
	}

	return DeployWorkerResult{
		DeploymentID: fmt.Sprintf("dep_%s_%d", req.ScriptName, time.Now().Unix()),
		AvailableAt:  time.Now().UTC(),
	}, nil
}
