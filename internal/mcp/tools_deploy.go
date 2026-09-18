package mcp

import (
	"context"
	"strings"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/deployments"
	"github.com/vibeeasy/platform/internal/platform/id"
)

// SandboxDeployArgs defines inputs for sandbox.deploy.
type SandboxDeployArgs struct {
	EnvironmentID  string `json:"environment_id" jsonschema:"Prefixed environment ID (env_...)"`
	ArtifactID     string `json:"artifact_id" jsonschema:"Prefixed artifact ID (art_...)"`
	IdempotencyKey string `json:"idempotency_key" jsonschema:"Unique client-generated key to prevent duplicate deployments"`
}

func (s *Server) registerDeployTools() {
	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "sandbox.deploy",
		Description: "Trigger an asynchronous sandbox deployment of an artifact bundle",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args SandboxDeployArgs) (*mcp.CallToolResult, any, error) {
		if strings.TrimSpace(args.IdempotencyKey) == "" {
			return FormatToolError(apperror.New(apperror.CodeValidationFailed, "idempotency_key is required")), nil, nil
		}

		envUUID, err := id.Parse(id.PrefixEnvironment, args.EnvironmentID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		artUUID, err := id.Parse(id.PrefixArtifact, args.ArtifactID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		cmd := deployments.DeploySandboxCommand{
			EnvironmentID:  envUUID,
			ArtifactID:     artUUID,
			IdempotencyKey: args.IdempotencyKey,
		}

		res, err := s.depSvc.DeploySandbox(ctx, s.actor, cmd)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		return FormatToolResult(res), nil, nil
	})
}
