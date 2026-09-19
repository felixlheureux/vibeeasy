package mcp

import (
	"context"
	"strings"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/previews"
)

// PreviewStartArgs defines inputs for preview.start.
type PreviewStartArgs struct {
	AppID          string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
	RevisionID     string `json:"revision_id" jsonschema:"Prefixed source revision ID (rev_...)"`
	IdempotencyKey string `json:"idempotency_key" jsonschema:"Unique client-generated idempotency key"`
}

// PreviewInspectArgs defines inputs for preview.inspect.
type PreviewInspectArgs struct {
	PreviewID string `json:"preview_id" jsonschema:"Prefixed preview ID (prv_...)"`
}

// PreviewSetRevisionArgs defines inputs for preview.set_revision.
type PreviewSetRevisionArgs struct {
	PreviewID      string `json:"preview_id" jsonschema:"Prefixed preview ID (prv_...)"`
	RevisionID     string `json:"revision_id" jsonschema:"Prefixed source revision ID (rev_...)"`
	IdempotencyKey string `json:"idempotency_key" jsonschema:"Unique client-generated idempotency key"`
}

// PreviewResetArgs defines inputs for preview.reset.
type PreviewResetArgs struct {
	PreviewID      string `json:"preview_id" jsonschema:"Prefixed preview ID (prv_...)"`
	IdempotencyKey string `json:"idempotency_key" jsonschema:"Unique client-generated idempotency key"`
}

// PreviewRestartArgs defines inputs for preview.restart.
type PreviewRestartArgs struct {
	PreviewID      string `json:"preview_id" jsonschema:"Prefixed preview ID (prv_...)"`
	IdempotencyKey string `json:"idempotency_key" jsonschema:"Unique client-generated idempotency key"`
}

// PreviewStopArgs defines inputs for preview.stop.
type PreviewStopArgs struct {
	PreviewID      string `json:"preview_id" jsonschema:"Prefixed preview ID (prv_...)"`
	IdempotencyKey string `json:"idempotency_key" jsonschema:"Unique client-generated idempotency key"`
}

func (s *Server) registerPreviewTools() {
	// preview.start
	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "preview.start",
		Description: "Start or resume an ephemeral preview session for an application at an explicitly selected source revision",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args PreviewStartArgs) (*mcp.CallToolResult, any, error) {
		if s.previewsSvc == nil {
			return FormatToolError(apperror.New(apperror.CodeInternal, "preview service not configured")), nil, nil
		}
		if strings.TrimSpace(args.IdempotencyKey) == "" {
			return FormatToolError(apperror.New(apperror.CodeValidationFailed, "idempotency_key is required")), nil, nil
		}

		appID, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		revID, err := id.Parse(id.PrefixRevision, args.RevisionID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		cmd := previews.StartCommand{
			AppID:          appID,
			RevisionID:     revID,
			IdempotencyKey: args.IdempotencyKey,
		}

		op, err := s.previewsSvc.Start(ctx, s.actor, cmd)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		return FormatToolResult(op.ToResponse()), nil, nil
	})

	// preview.inspect
	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "preview.inspect",
		Description: "Inspect the live status, targeted revision, and URL of a preview session",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args PreviewInspectArgs) (*mcp.CallToolResult, any, error) {
		if s.previewsSvc == nil {
			return FormatToolError(apperror.New(apperror.CodeInternal, "preview service not configured")), nil, nil
		}
		prvID, err := id.Parse(id.PrefixPreview, args.PreviewID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		resp, err := s.previewsSvc.Inspect(ctx, s.actor, prvID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		return FormatToolResult(resp), nil, nil
	})

	// preview.set_revision
	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "preview.set_revision",
		Description: "Explicitly targets an immutable source revision on a preview session",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args PreviewSetRevisionArgs) (*mcp.CallToolResult, any, error) {
		if s.previewsSvc == nil {
			return FormatToolError(apperror.New(apperror.CodeInternal, "preview service not configured")), nil, nil
		}
		if strings.TrimSpace(args.IdempotencyKey) == "" {
			return FormatToolError(apperror.New(apperror.CodeValidationFailed, "idempotency_key is required")), nil, nil
		}

		prvID, err := id.Parse(id.PrefixPreview, args.PreviewID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		revID, err := id.Parse(id.PrefixRevision, args.RevisionID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		cmd := previews.SetRevisionCommand{
			PreviewID:      prvID,
			RevisionID:     revID,
			IdempotencyKey: args.IdempotencyKey,
		}

		op, err := s.previewsSvc.SetRevision(ctx, s.actor, cmd)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		return FormatToolResult(op.ToResponse()), nil, nil
	})

	// preview.reset
	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "preview.reset",
		Description: "Reset disposable preview state, clear local bindings, and reapply migrations for the targeted revision",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args PreviewResetArgs) (*mcp.CallToolResult, any, error) {
		if s.previewsSvc == nil {
			return FormatToolError(apperror.New(apperror.CodeInternal, "preview service not configured")), nil, nil
		}
		if strings.TrimSpace(args.IdempotencyKey) == "" {
			return FormatToolError(apperror.New(apperror.CodeValidationFailed, "idempotency_key is required")), nil, nil
		}

		prvID, err := id.Parse(id.PrefixPreview, args.PreviewID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		cmd := previews.ResetCommand{
			PreviewID:      prvID,
			IdempotencyKey: args.IdempotencyKey,
		}

		op, err := s.previewsSvc.Reset(ctx, s.actor, cmd)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		return FormatToolResult(op.ToResponse()), nil, nil
	})

	// preview.restart
	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "preview.restart",
		Description: "Recycle active preview compute while preserving state and targeted revision",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args PreviewRestartArgs) (*mcp.CallToolResult, any, error) {
		if s.previewsSvc == nil {
			return FormatToolError(apperror.New(apperror.CodeInternal, "preview service not configured")), nil, nil
		}
		if strings.TrimSpace(args.IdempotencyKey) == "" {
			return FormatToolError(apperror.New(apperror.CodeValidationFailed, "idempotency_key is required")), nil, nil
		}

		prvID, err := id.Parse(id.PrefixPreview, args.PreviewID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		cmd := previews.RestartCommand{
			PreviewID:      prvID,
			IdempotencyKey: args.IdempotencyKey,
		}

		op, err := s.previewsSvc.Restart(ctx, s.actor, cmd)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		return FormatToolResult(op.ToResponse()), nil, nil
	})

	// preview.stop
	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "preview.stop",
		Description: "Stop and release active compute resources for a preview session",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args PreviewStopArgs) (*mcp.CallToolResult, any, error) {
		if s.previewsSvc == nil {
			return FormatToolError(apperror.New(apperror.CodeInternal, "preview service not configured")), nil, nil
		}
		if strings.TrimSpace(args.IdempotencyKey) == "" {
			return FormatToolError(apperror.New(apperror.CodeValidationFailed, "idempotency_key is required")), nil, nil
		}

		prvID, err := id.Parse(id.PrefixPreview, args.PreviewID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		cmd := previews.StopCommand{
			PreviewID:      prvID,
			IdempotencyKey: args.IdempotencyKey,
		}

		op, err := s.previewsSvc.Stop(ctx, s.actor, cmd)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		return FormatToolResult(op.ToResponse()), nil, nil
	})
}
