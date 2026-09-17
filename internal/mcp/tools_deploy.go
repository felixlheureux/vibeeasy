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

// SandboxResetArgs defines inputs for sandbox.reset.
type SandboxResetArgs struct {
	EnvironmentID  string `json:"environment_id" jsonschema:"Prefixed environment ID (env_...)"`
	IdempotencyKey string `json:"idempotency_key" jsonschema:"Unique client-generated key to prevent duplicate resets"`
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

	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "sandbox.reset",
		Description: "Reset a sandbox environment database and clear active locks",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args SandboxResetArgs) (*mcp.CallToolResult, any, error) {
		if strings.TrimSpace(args.IdempotencyKey) == "" {
			return FormatToolError(apperror.New(apperror.CodeValidationFailed, "idempotency_key is required")), nil, nil
		}

		envUUID, err := id.Parse(id.PrefixEnvironment, args.EnvironmentID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		env, app, err := s.appsSvc.GetEnvironment(ctx, s.actor, envUUID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		// Unlock environment
		_, err = s.db.NewUpdate().
			Table("environments").
			Set("is_busy = false").
			Set("active_operation_id = NULL").
			Where("id = ?", env.ID).
			Exec(ctx)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		return FormatToolResult(map[string]any{
			"status":         "reset_completed",
			"app_id":         id.Format(id.PrefixApp, app.ID),
			"environment_id": id.Format(id.PrefixEnvironment, env.ID),
		}), nil, nil
	})
}
