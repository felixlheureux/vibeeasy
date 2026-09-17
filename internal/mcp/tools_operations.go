package mcp

import (
	"context"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/id"
)

// OperationsGetArgs defines inputs for operations.get.
type OperationsGetArgs struct {
	OperationID string `json:"operation_id" jsonschema:"Prefixed operation ID (op_...)"`
}

func (s *Server) registerOperationTools() {
	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "operations.get",
		Description: "Inspect the active phase, execution status, and step checkpoints of an operation",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args OperationsGetArgs) (*mcp.CallToolResult, any, error) {
		opUUID, err := id.Parse(id.PrefixOperation, args.OperationID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		op, err := s.opsSvc.Get(ctx, s.actor, opUUID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		steps, err := s.opsSvc.GetSteps(ctx, s.actor, opUUID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		stepResps := make([]operations.OperationStepResponse, len(steps))
		for i, st := range steps {
			stepResps[i] = st.ToResponse()
		}

		return FormatToolResult(map[string]any{
			"operation": op.ToResponse(),
			"steps":     stepResps,
		}), nil, nil
	})
}
