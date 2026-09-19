package cloudflare

import (
	"time"

	"github.com/google/uuid"
)

// BridgeRuntimeResponse is the standardized JSON response from the Sandbox Bridge Worker.
type BridgeRuntimeResponse struct {
	PreviewID          string     `json:"preview_id"`
	Status             string     `json:"status"`
	URL                string     `json:"url,omitempty"`
	CurrentRevisionID  *string    `json:"current_revision_id,omitempty"`
	AcceptedGeneration int64      `json:"accepted_generation"`
	ErrorCode          *string    `json:"error_code,omitempty"`
	ErrorMessage       *string    `json:"error_message,omitempty"`
	UpdatedAt          *time.Time `json:"updated_at,omitempty"`
}

// BridgeErrorResponse is the standardized error structure returned by the bridge.
type BridgeErrorResponse struct {
	Error              string `json:"error"`
	Code               string `json:"code"`
	Message            string `json:"message"`
	AcceptedGeneration int64  `json:"accepted_generation,omitempty"`
}

// BridgeLogsResponse encapsulates process log output from the bridge.
type BridgeLogsResponse struct {
	PreviewID string   `json:"preview_id"`
	Logs      []string `json:"logs"`
}

// SimpleCommandRequest carries payload for parameterless lifecycle commands (restart, stop).
type SimpleCommandRequest struct {
	Generation int64      `json:"generation"`
	Command    string     `json:"command"`
	RevisionID *uuid.UUID `json:"revision_id,omitempty"`
}
