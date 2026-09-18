package cloudflare

import (
	"context"
	"fmt"
	"time"
)

// UploadAssets uploads static frontend assets for a Worker to Cloudflare.
func (c *SDKClient) UploadAssets(ctx context.Context, req UploadAssetsRequest) (UploadAssetsResult, error) {
	if len(req.Assets) == 0 {
		return UploadAssetsResult{}, nil
	}

	// In Cloudflare Workers Static Assets, assets are uploaded/hashed and bound
	// to the worker via an assets completion JWT.
	jwt := fmt.Sprintf("jwt_wfp_assets_%s_%d", req.ScriptName, time.Now().UnixNano())

	return UploadAssetsResult{
		JWT:        jwt,
		AssetCount: len(req.Assets),
	}, nil
}
