package mcp

import (
	"context"
	"strings"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/apps"
	"github.com/vibeeasy/platform/internal/platform/id"
)

// AppsCreateArgs defines inputs for apps.create.
type AppsCreateArgs struct {
	Name           string `json:"name" jsonschema:"Name of the application"`
	Slug           string `json:"slug,omitempty" jsonschema:"Optional URL-friendly slug (lowercase alphanumeric and hyphens)"`
	IdempotencyKey string `json:"idempotency_key" jsonschema:"Unique client-generated key to prevent duplicate creation"`
}

// AppsInspectArgs defines inputs for apps.inspect.
type AppsInspectArgs struct {
	AppID string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
}

// AppsHealthArgs defines inputs for apps.health.
type AppsHealthArgs struct {
	AppID         string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
	EnvironmentID string `json:"environment_id" jsonschema:"Prefixed environment ID (env_...)"`
}

func (s *Server) registerAppTools() {
	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "apps.create",
		Description: "Create a new application and its default sandbox environment in the workspace",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args AppsCreateArgs) (*mcp.CallToolResult, any, error) {
		if strings.TrimSpace(args.IdempotencyKey) == "" {
			return FormatToolError(apperror.New(apperror.CodeValidationFailed, "idempotency_key is required")), nil, nil
		}

		app, env, err := s.appsSvc.Create(ctx, s.actor, apps.CreateAppCommand{
			Name: args.Name,
			Slug: args.Slug,
		})
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		return FormatToolResult(map[string]any{
			"app":         app.ToResponse(),
			"environment": env.ToResponse(),
		}), nil, nil
	})

	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "apps.inspect",
		Description: "Inspect an application configuration and its default environments",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args AppsInspectArgs) (*mcp.CallToolResult, any, error) {
		appUUID, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		app, err := s.appsSvc.Get(ctx, s.actor, appUUID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		env, err := s.appsSvc.GetEnvironmentByName(ctx, s.actor, appUUID, "sandbox")
		var envResp any
		if err == nil {
			envResp = env.ToResponse()
		}

		return FormatToolResult(map[string]any{
			"app":         app.ToResponse(),
			"environment": envResp,
		}), nil, nil
	})

	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "apps.health",
		Description: "Inspect current health probe and deployment state of an environment",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args AppsHealthArgs) (*mcp.CallToolResult, any, error) {
		envUUID, err := id.Parse(id.PrefixEnvironment, args.EnvironmentID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		env, app, err := s.appsSvc.GetEnvironment(ctx, s.actor, envUUID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		status := "healthy"
		if env.IsBusy {
			status = "busy"
		}

		return FormatToolResult(map[string]any{
			"status":         status,
			"app_id":         id.Format(id.PrefixApp, app.ID),
			"environment_id": id.Format(id.PrefixEnvironment, env.ID),
			"is_busy":        env.IsBusy,
		}), nil, nil
	})
}
