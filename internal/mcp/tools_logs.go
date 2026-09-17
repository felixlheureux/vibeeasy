package mcp

import (
	"context"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/providers/cloudflare"
)

// LogsSearchArgs defines inputs for logs.search.
type LogsSearchArgs struct {
	AppID         string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
	EnvironmentID string `json:"environment_id,omitempty" jsonschema:"Optional environment name or ID filter"`
	Query         string `json:"query,omitempty" jsonschema:"Optional search text within log messages"`
	Level         string `json:"level,omitempty" jsonschema:"Optional level filter (info, warn, error)"`
	Limit         int    `json:"limit,omitempty" jsonschema:"Maximum log lines to return (default 50)"`
}

func (s *Server) registerLogTools() {
	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "logs.search",
		Description: "Search runtime execution logs emitted by deployed applications",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args LogsSearchArgs) (*mcp.CallToolResult, any, error) {
		appUUID, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		_, err = s.appsSvc.Get(ctx, s.actor, appUUID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		limit := args.Limit
		if limit <= 0 {
			limit = 50
		}

		filter := cloudflare.LogFilter{
			AppID:       id.Format(id.PrefixApp, appUUID),
			Environment: args.EnvironmentID,
			Query:       args.Query,
			Level:       args.Level,
			Limit:       limit,
		}

		logs, err := s.cfClient.SearchLogs(ctx, filter)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		return FormatToolResult(map[string]any{
			"logs": logs,
		}), nil, nil
	})
}
