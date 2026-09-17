package mcp

import (
	"bytes"
	"context"
	"encoding/base64"
	"io"
	"os"
	"strings"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/artifacts"
	"github.com/vibeeasy/platform/internal/platform/id"
)

// ArtifactsUploadArgs defines inputs for artifacts.upload.
type ArtifactsUploadArgs struct {
	AppID          string `json:"app_id" jsonschema:"Prefixed application ID (app_...)"`
	ArchiveBase64  string `json:"archive_base64,omitempty" jsonschema:"Base64-encoded .tar.gz application bundle"`
	FilePath       string `json:"file_path,omitempty" jsonschema:"Local file system path to .tar.gz bundle"`
	IdempotencyKey string `json:"idempotency_key" jsonschema:"Unique client-generated key"`
}

func (s *Server) registerArtifactTools() {
	mcp.AddTool(s.mcpServer, &mcp.Tool{
		Name:        "artifacts.upload",
		Description: "Upload, validate, and store a content-addressed application artifact bundle",
	}, func(ctx context.Context, req *mcp.CallToolRequest, args ArtifactsUploadArgs) (*mcp.CallToolResult, any, error) {
		if strings.TrimSpace(args.IdempotencyKey) == "" {
			return FormatToolError(apperror.New(apperror.CodeValidationFailed, "idempotency_key is required")), nil, nil
		}

		appUUID, err := id.Parse(id.PrefixApp, args.AppID)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		var reader io.Reader
		if args.ArchiveBase64 != "" {
			data, err := base64.StdEncoding.DecodeString(args.ArchiveBase64)
			if err != nil {
				return FormatToolError(apperror.New(apperror.CodeValidationFailed, "invalid base64 archive encoding")), nil, nil
			}
			reader = bytes.NewReader(data)
		} else if args.FilePath != "" {
			file, err := os.Open(args.FilePath)
			if err != nil {
				return FormatToolError(apperror.New(apperror.CodeArtifactInvalid, "failed to open local artifact bundle: "+err.Error())), nil, nil
			}
			defer file.Close()
			reader = file
		} else {
			return FormatToolError(apperror.New(apperror.CodeValidationFailed, "either archive_base64 or file_path is required")), nil, nil
		}

		art, err := s.artSvc.Upload(ctx, s.actor, appUUID, reader)
		if err != nil {
			return FormatToolError(err), nil, nil
		}

		return FormatToolResult(artifacts.FormatResponse(art)), nil, nil
	})
}
