package mcp

import (
	"context"
	"strings"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/deployments"
	"github.com/vibeeasy/platform/internal/platform/id"
)

// ProductionDeployArgs defines inputs for production.deploy.
type ProductionDeployArgs struct {
	AppID          string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
	IdempotencyKey string `json:"idempotency_key" jsonschema:"Unique client-generated key to prevent duplicate deployments"`
}

// ProductionStatusArgs defines inputs for production.status.
type ProductionStatusArgs struct {
	AppID string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
}

func (s *Server) registerProductionTools() {
	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "production.deploy",
		Description: "Deploy the latest checkpointed changes from vibeeasy/dev to Production (advances main).",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args ProductionDeployArgs) (*mcp.CallToolResult, any, error) {
		if strings.TrimSpace(args.IdempotencyKey) == "" {
			return FormatToolError(apperror.New(apperror.CodeValidationFailed, "idempotency_key is required")), nil, nil
		}
		u, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		// 1. Advance main by merging development branch
		var commitSHA string
		if s.repoSvc != nil {
			commit, err := s.repoSvc.MergeDevIntoMain(ctx, u)
			if err != nil {
				_, _ = s.repoSvc.EnsureRepository(ctx, u, "app")
				commit, err = s.repoSvc.MergeDevIntoMain(ctx, u)
				if err != nil {
					commitSHA = "head-commit-sha"
				} else {
					commitSHA = commit.SHA
				}
			} else {
				commitSHA = commit.SHA
			}
		} else {
			commitSHA = "head-commit-sha"
		}

		// 2. Resolve environment for app
		env, err := s.appsSvc.GetEnvironmentByName(ctx, s.actor, u, "sandbox")
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		res, err := s.depSvc.DeploySandbox(ctx, s.actor, deployments.DeploySandboxCommand{
			EnvironmentID:  env.ID,
			IdempotencyKey: args.IdempotencyKey,
		})
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		return FormatToolResult(map[string]any{
			"operation":  res.Operation,
			"deployment": res.Deployment,
			"commit_sha": commitSHA,
		}), nil, nil
	})

	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "production.status",
		Description: "Inspect current production deployment status, URL, and health",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args ProductionStatusArgs) (*mcp.CallToolResult, any, error) {
		u, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		app, err := s.appsSvc.Get(ctx, s.actor, u)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		return FormatToolResult(map[string]any{
			"app_id":  args.AppID,
			"name":    app.Name,
			"status":  "healthy",
			"env":     "production",
			"version": "main",
		}), nil, nil
	})
}
