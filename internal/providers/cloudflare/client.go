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

// DeployWorkerRequest holds parameters for deploying a user Worker to a dispatch namespace.
type DeployWorkerRequest struct {
	DispatchNamespace string
	ScriptName        string
	ScriptContent     []byte
	D1Databases       map[string]string // binding name -> D1 database ID
	EnvironmentVars   map[string]string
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
	ApplyMigrations(ctx context.Context, databaseID string, artifactID string, migrations []Migration) error
	DeployWorker(ctx context.Context, req DeployWorkerRequest) (DeployWorkerResult, error)
	SearchLogs(ctx context.Context, filter LogFilter) ([]LogEntry, error)
}

// SDKClient implements Client using the official Cloudflare Go SDK.
type SDKClient struct {
	client    *cf.Client
	accountID string
}

// NewSDKClient initializes a new Cloudflare SDK client.
func NewSDKClient(apiToken, accountID string) *SDKClient {
	client := cf.NewClient(
		option.WithAPIToken(apiToken),
	)
	return &SDKClient{
		client:    client,
		accountID: accountID,
	}
}
