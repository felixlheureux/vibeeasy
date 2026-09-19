package mcp

import (
	"context"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/sandbox"
)

// WorkspaceListArgs defines inputs for workspace.list.
type WorkspaceListArgs struct {
	AppID string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
	Path  string `json:"path,omitempty" jsonschema:"Relative directory path (defaults to root)"`
}

// WorkspaceReadArgs defines inputs for workspace.read.
type WorkspaceReadArgs struct {
	AppID string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
	Path  string `json:"path" jsonschema:"Relative file path within the workspace"`
}

// WorkspaceWriteArgs defines inputs for workspace.write.
type WorkspaceWriteArgs struct {
	AppID   string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
	Path    string `json:"path" jsonschema:"Relative file path within the workspace"`
	Content string `json:"content" jsonschema:"File text content to write"`
}

// WorkspaceSearchArgs defines inputs for workspace.search.
type WorkspaceSearchArgs struct {
	AppID string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
	Query string `json:"query" jsonschema:"Text pattern or regex to search for"`
}

// WorkspaceExecArgs defines inputs for workspace.exec.
type WorkspaceExecArgs struct {
	AppID   string   `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
	Command []string `json:"command" jsonschema:"Command argv list to execute (e.g. [\"pnpm\", \"test\"])"`
	Cwd     string   `json:"cwd,omitempty" jsonschema:"Working directory relative to /workspace/app"`
}

// WorkspaceProcessesArgs defines inputs for workspace.processes.
type WorkspaceProcessesArgs struct {
	AppID string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
}

// WorkspaceLogsArgs defines inputs for workspace.logs.
type WorkspaceLogsArgs struct {
	AppID string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
}

// WorkspacePreviewArgs defines inputs for workspace.preview.
type WorkspacePreviewArgs struct {
	AppID string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
}

// WorkspaceCheckpointArgs defines inputs for workspace.checkpoint.
type WorkspaceCheckpointArgs struct {
	AppID   string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
	Message string `json:"message" jsonschema:"Commit message describing the changes"`
}

func (s *Server) registerWorkspaceTools() {
	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "workspace.list",
		Description: "List files and directories in the application development workspace",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args WorkspaceListArgs) (*mcp.CallToolResult, any, error) {
		u, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}
		files, err := s.sbSvc.ListFiles(ctx, s.actor, u.String(), args.Path)
		if err != nil {
			return FormatToolError(err), nil, nil
		}
		return FormatToolResult(map[string]any{"files": files}), nil, nil
	})

	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "workspace.read",
		Description: "Read the full content of a file from the application development workspace",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args WorkspaceReadArgs) (*mcp.CallToolResult, any, error) {
		u, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}
		content, err := s.sbSvc.ReadFile(ctx, s.actor, u.String(), args.Path)
		if err != nil {
			return FormatToolError(err), nil, nil
		}
		return FormatToolResult(map[string]any{"path": args.Path, "content": string(content)}), nil, nil
	})

	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "workspace.write",
		Description: "Write content to a file in the application development workspace",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args WorkspaceWriteArgs) (*mcp.CallToolResult, any, error) {
		u, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}
		if err := s.sbSvc.WriteFile(ctx, s.actor, u.String(), args.Path, []byte(args.Content)); err != nil {
			return FormatToolError(err), nil, nil
		}
		return FormatToolResult(map[string]any{"status": "ok", "path": args.Path}), nil, nil
	})

	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "workspace.search",
		Description: "Search for text patterns across the application development workspace",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args WorkspaceSearchArgs) (*mcp.CallToolResult, any, error) {
		u, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}
		res, err := s.sbSvc.Search(ctx, s.actor, u.String(), args.Query)
		if err != nil {
			return FormatToolError(err), nil, nil
		}
		return FormatToolResult(res), nil, nil
	})

	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "workspace.exec",
		Description: "Execute a shell command inside the development sandbox (e.g. pnpm test, pnpm add, pnpm build)",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args WorkspaceExecArgs) (*mcp.CallToolResult, any, error) {
		u, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}
		res, err := s.sbSvc.Exec(ctx, s.actor, u.String(), sandbox.ExecRequest{
			Argv: args.Command,
			Cwd:  args.Cwd,
		})
		if err != nil {
			return FormatToolError(err), nil, nil
		}
		return FormatToolResult(res), nil, nil
	})

	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "workspace.processes",
		Description: "Inspect running processes inside the development sandbox",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args WorkspaceProcessesArgs) (*mcp.CallToolResult, any, error) {
		u, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}
		procs, err := s.sbSvc.Processes(ctx, s.actor, u.String())
		if err != nil {
			return FormatToolError(err), nil, nil
		}
		return FormatToolResult(map[string]any{"processes": procs}), nil, nil
	})

	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "workspace.logs",
		Description: "Read output and logs from the development sandbox and live dev server",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args WorkspaceLogsArgs) (*mcp.CallToolResult, any, error) {
		u, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}
		logs, err := s.sbSvc.Logs(ctx, s.actor, u.String())
		if err != nil {
			return FormatToolError(err), nil, nil
		}
		return FormatToolResult(map[string]any{"logs": logs}), nil, nil
	})

	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "workspace.preview",
		Description: "Get the live preview URL for the running development sandbox",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args WorkspacePreviewArgs) (*mcp.CallToolResult, any, error) {
		u, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}
		url, err := s.sbSvc.PreviewURL(ctx, s.actor, u.String())
		if err != nil {
			return FormatToolError(err), nil, nil
		}
		return FormatToolResult(map[string]string{"url": url, "app_id": args.AppID}), nil, nil
	})

	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "workspace.checkpoint",
		Description: "Make current working tree changes durable by committing and pushing to the development branch (vibeeasy/dev)",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args WorkspaceCheckpointArgs) (*mcp.CallToolResult, any, error) {
		u, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}
		res, err := s.sbSvc.Checkpoint(ctx, s.actor, u.String(), args.Message)
		if err != nil {
			return FormatToolError(err), nil, nil
		}
		return FormatToolResult(res), nil, nil
	})
}
