package mcp

import (
	"encoding/json"
	"errors"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/vibeeasy/platform/internal/apperror"
)

// ToolErrorResponse wraps structured error context for MCP agents.
type ToolErrorResponse struct {
	Error ToolErrorPayload `json:"error"`
}

type ToolErrorPayload struct {
	Code        string         `json:"code"`
	Message     string         `json:"message"`
	Retryable   bool           `json:"retryable"`
	Details     map[string]any `json:"details,omitempty"`
	NextActions []string       `json:"next_actions,omitempty"`
}

// FormatToolError maps an application or validation error into a structured MCP tool response.
func FormatToolError(err error) *mcp.CallToolResult {
	if err == nil {
		return &mcp.CallToolResult{}
	}

	payload := ToolErrorPayload{
		Code:      string(apperror.CodeInternal),
		Message:   "An internal error occurred",
		Retryable: false,
	}

	var appErr *apperror.Error
	if errors.As(err, &appErr) {
		payload.Code = string(appErr.Code)
		payload.Message = appErr.Message
		payload.Retryable = appErr.Retryable
		payload.Details = appErr.Details

		switch appErr.Code {
		case apperror.CodeEnvironmentBusy:
			payload.NextActions = []string{"operations.get"}
		case apperror.CodeDeploymentAlreadyActive:
			payload.NextActions = []string{"deployments.get"}
		case apperror.CodeArtifactNotReady:
			payload.NextActions = []string{"artifacts.get"}
		case apperror.CodeMigrationFailed, apperror.CodeHealthCheckFailed:
			payload.NextActions = []string{"operations.get"}
		}
	} else {
		payload.Message = err.Error()
	}

	resp := ToolErrorResponse{Error: payload}
	jsonBytes, _ := json.Marshal(resp)

	return &mcp.CallToolResult{
		IsError: true,
		Content: []mcp.Content{
			&mcp.TextContent{
				Text: string(jsonBytes),
			},
		},
	}
}

// FormatToolResult encodes successful tool data into an MCP tool result.
func FormatToolResult(data any) *mcp.CallToolResult {
	jsonBytes, err := json.Marshal(data)
	if err != nil {
		return FormatToolError(err)
	}

	return &mcp.CallToolResult{
		IsError: false,
		Content: []mcp.Content{
			&mcp.TextContent{
				Text: string(jsonBytes),
			},
		},
	}
}
