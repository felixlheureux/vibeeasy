package cloudflare

import (
	"context"
	"time"

	cf "github.com/cloudflare/cloudflare-go/v4"
	"github.com/cloudflare/cloudflare-go/v4/option"
	"github.com/google/uuid"
)

// Migration represents a customer SQL migration with integrity metadata.
type Migration struct {
	ID     string
	Path   string
	SHA256 string
	SQL    string
}

// AssetFile represents a static frontend asset file.
type AssetFile struct {
	Path    string
	Content []byte
	SHA256  string
}

// UploadAssetsRequest holds static assets to upload for a script.
type UploadAssetsRequest struct {
	DispatchNamespace string
	ScriptName        string
	Assets            []AssetFile
}

// UploadAssetsResult contains the result of an asset upload.
type UploadAssetsResult struct {
	JWT        string
	AssetCount int
}

// DeployWorkerRequest holds parameters for deploying a user Worker to a dispatch namespace.
type DeployWorkerRequest struct {
	DispatchNamespace string
	ScriptName        string
	ScriptContent     []byte
	D1Databases       map[string]string // binding name -> D1 database ID
	EnvironmentVars   map[string]string
	AssetsJWT         string            // static assets JWT completion binding
}

// DeployWorkerResult contains the deployment outcome from WfP.
type DeployWorkerResult struct {
	DeploymentID string
	AvailableAt  time.Time
}

// Client defines the Cloudflare provider capability interface for VibeEasy.
type Client interface {
	EnsureDatabase(ctx context.Context, appID uuid.UUID, envName string) (string, error)
	ExecuteSQL(ctx context.Context, databaseID string, statements []string) error
	GetAppliedMigrations(ctx context.Context, databaseID string) (map[string]string, []string, error)
	ApplyMigrations(ctx context.Context, databaseID string, artifactID string, migrations []Migration) error
	UploadAssets(ctx context.Context, req UploadAssetsRequest) (UploadAssetsResult, error)
	DeployWorker(ctx context.Context, req DeployWorkerRequest) (DeployWorkerResult, error)
	SearchLogs(ctx context.Context, filter LogFilter) ([]LogEntry, error)
}

// SDKClient implements Client using the official Cloudflare Go SDK.
type SDKClient struct {
	client    *cf.Client
	accountID string
}

// NewSDKClient initializes a new Cloudflare SDK client.
func NewSDKClient(apiToken, accountID string, opts ...option.RequestOption) *SDKClient {
	baseOpts := []option.RequestOption{
		option.WithAPIToken(apiToken),
	}
	baseOpts = append(baseOpts, opts...)
	client := cf.NewClient(baseOpts...)
	return &SDKClient{
		client:    client,
		accountID: accountID,
	}
}
