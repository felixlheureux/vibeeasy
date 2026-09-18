package mcp

import (
	"context"
	"strings"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/source"
)

// SourceListArgs defines inputs for source.list.
type SourceListArgs struct {
	AppID      string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
	RevisionID string `json:"revision_id,omitempty" jsonschema:"Prefixed revision ID (rev_...). If omitted, uses head."`
	Prefix     string `json:"prefix,omitempty" jsonschema:"Optional path prefix filter"`
}

// SourceReadArgs defines inputs for source.read.
type SourceReadArgs struct {
	AppID      string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
	RevisionID string `json:"revision_id,omitempty" jsonschema:"Prefixed revision ID (rev_...). If omitted, uses head."`
	Path       string `json:"path" jsonschema:"POSIX path relative to workspace root"`
}

// SourceSearchArgs defines inputs for source.search.
type SourceSearchArgs struct {
	AppID      string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
	RevisionID string `json:"revision_id,omitempty" jsonschema:"Prefixed revision ID (rev_...). If omitted, uses head."`
	Query      string `json:"query" jsonschema:"Search query string"`
	PathPrefix string `json:"path_prefix,omitempty" jsonschema:"Optional path prefix filter"`
}

// SourceApplyChangesArgs defines inputs for source.apply_changes.
type SourceApplyChangesArgs struct {
	AppID          string                 `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
	BaseRevisionID string                 `json:"base_revision_id,omitempty" jsonschema:"Base revision ID being modified (omitted if initial revision)"`
	IdempotencyKey string                 `json:"idempotency_key" jsonschema:"Unique client-generated idempotency key"`
	Message        string                 `json:"message" jsonschema:"Commit message describing changes"`
	Operations     []source.FileOperation `json:"operations" jsonschema:"List of atomic file operations"`
}

// SourceDiffArgs defines inputs for source.diff.
type SourceDiffArgs struct {
	AppID          string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
	FromRevisionID string `json:"from_revision_id,omitempty" jsonschema:"Base revision ID (rev_...). If omitted, empty tree."`
	ToRevisionID   string `json:"to_revision_id" jsonschema:"Target revision ID (rev_...)"`
}

// SourceHistoryArgs defines inputs for source.history.
type SourceHistoryArgs struct {
	AppID string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
	Limit int    `json:"limit,omitempty" jsonschema:"Maximum revisions to return (default: 50)"`
}

func (s *Server) registerSourceTools() {
	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "source.list",
		Description: "List all files in an immutable source revision",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args SourceListArgs) (*mcp.CallToolResult, any, error) {
		appUUID, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		var revUUID *uuid.UUID
		if strings.TrimSpace(args.RevisionID) != "" {
			parsed, err := id.Parse(id.PrefixRevision, args.RevisionID)
			if err != nil {
				return FormatToolError(err), nil, nil
			}
			revUUID = &parsed
		}

		files, err := s.sourceSvc.List(ctx, s.actor, appUUID, revUUID, args.Prefix)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		return FormatToolResult(map[string]any{
			"app_id":      args.AppID,
			"revision_id": args.RevisionID,
			"files":       files,
		}), nil, nil
	})

	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "source.read",
		Description: "Read the exact content of a file at an immutable source revision",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args SourceReadArgs) (*mcp.CallToolResult, any, error) {
		appUUID, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		var revUUID *uuid.UUID
		if strings.TrimSpace(args.RevisionID) != "" {
			parsed, err := id.Parse(id.PrefixRevision, args.RevisionID)
			if err != nil {
				return FormatToolError(err), nil, nil
			}
			revUUID = &parsed
		}

		res, err := s.sourceSvc.Read(ctx, s.actor, appUUID, args.Path, revUUID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		return FormatToolResult(res), nil, nil
	})

	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "source.search",
		Description: "Search file contents within an immutable source revision",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args SourceSearchArgs) (*mcp.CallToolResult, any, error) {
		appUUID, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		var revUUID *uuid.UUID
		if strings.TrimSpace(args.RevisionID) != "" {
			parsed, err := id.Parse(id.PrefixRevision, args.RevisionID)
			if err != nil {
				return FormatToolError(err), nil, nil
			}
			revUUID = &parsed
		}

		matches, err := s.sourceSvc.Search(ctx, s.actor, appUUID, args.Query, revUUID, args.PathPrefix)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		return FormatToolResult(map[string]any{
			"app_id":      args.AppID,
			"revision_id": args.RevisionID,
			"matches":     matches,
		}), nil, nil
	})

	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "source.apply_changes",
		Description: "Atomically apply a multi-file changeset to create a new immutable revision without executing compute or preview",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args SourceApplyChangesArgs) (*mcp.CallToolResult, any, error) {
		if strings.TrimSpace(args.IdempotencyKey) == "" {
			return FormatToolError(apperror.New(apperror.CodeValidationFailed, "idempotency_key is required")), nil, nil
		}
		if len(args.Operations) == 0 {
			return FormatToolError(apperror.New(apperror.CodeValidationFailed, "at least one operation is required")), nil, nil
		}

		appUUID, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		var baseRevID *uuid.UUID
		if strings.TrimSpace(args.BaseRevisionID) != "" {
			parsed, err := id.Parse(id.PrefixRevision, args.BaseRevisionID)
			if err != nil {
				return FormatToolError(err), nil, nil
			}
			baseRevID = &parsed
		}

		cmd := source.ApplyChangesCommand{
			AppID:          appUUID,
			BaseRevisionID: baseRevID,
			IdempotencyKey: args.IdempotencyKey,
			Message:        args.Message,
			Operations:     args.Operations,
		}

		rev, err := s.sourceSvc.ApplyChanges(ctx, s.actor, cmd)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		var parentFormatted *string
		if rev.ParentRevisionID != nil {
			formatted := id.Format(id.PrefixRevision, *rev.ParentRevisionID)
			parentFormatted = &formatted
		}

		return FormatToolResult(map[string]any{
			"revision_id":        id.Format(id.PrefixRevision, rev.ID),
			"parent_revision_id": parentFormatted,
			"content_hash":       rev.ContentHash,
			"tree_digest":        rev.ContentHash,
			"storage_key":        rev.StorageKey,
			"message":            rev.Message,
			"created_at":         rev.CreatedAt,
			"files_changed":      len(args.Operations),
		}), nil, nil
	})

	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "source.diff",
		Description: "Calculate structural diff between two immutable revisions",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args SourceDiffArgs) (*mcp.CallToolResult, any, error) {
		appUUID, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		var fromRevID *uuid.UUID
		if strings.TrimSpace(args.FromRevisionID) != "" {
			parsed, err := id.Parse(id.PrefixRevision, args.FromRevisionID)
			if err != nil {
				return FormatToolError(err), nil, nil
			}
			fromRevID = &parsed
		}

		toRevID, err := id.Parse(id.PrefixRevision, args.ToRevisionID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		diffResult, err := s.sourceSvc.Diff(ctx, s.actor, appUUID, fromRevID, toRevID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		return FormatToolResult(diffResult), nil, nil
	})

	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "source.history",
		Description: "Retrieve revision history for an application source workspace",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args SourceHistoryArgs) (*mcp.CallToolResult, any, error) {
		appUUID, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		limit := args.Limit
		if limit <= 0 {
			limit = 50
		}

		revisions, err := s.sourceSvc.History(ctx, s.actor, appUUID, limit, nil)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		return FormatToolResult(map[string]any{
			"app_id":    args.AppID,
			"revisions": revisions,
		}), nil, nil
	})
}
