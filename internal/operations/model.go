package operations

import (
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/platform/id"
)

// Standard workflow phases for deployment operations
const (
	PhaseInitialized      = "initialized"
	PhaseValidateArtifact = "validate_artifact"
	PhaseEnsureDatabase   = "ensure_database"
	PhaseMigrate          = "migrate"
	PhaseUploadAssets     = "upload_assets"
	PhaseDeployWorker     = "deploy_worker"
	PhaseHealthCheck      = "health_check"
	PhaseComplete         = "complete"
)

// Canonical operation outbox topics and events
const (
	TopicOperation   = "operation"
	EventTypeCreated = "operation.created"

	TypeDeploySandbox = "deploy_sandbox"
)

// Standard status values for operations and steps
const (
	StatusPending   = "pending"
	StatusRunning   = "running"
	StatusSucceeded = "succeeded"
	StatusFailed    = "failed"
	StatusCancelled = "cancelled"
	StatusWaiting   = "waiting"
)

// Operation represents an asynchronous workflow execution.
type Operation struct {
	bun.BaseModel `bun:"table:operations,alias:op"`

	ID                    uuid.UUID  `bun:"id,pk,type:uuid"`
	Type                  string     `bun:"type"`
	WorkspaceID           uuid.UUID  `bun:"workspace_id,type:uuid"`
	AppID                 uuid.UUID  `bun:"app_id,type:uuid"`
	EnvironmentID         uuid.UUID  `bun:"environment_id,type:uuid"`
	Status                string     `bun:"status"`
	CurrentPhase          string     `bun:"current_phase"`
	IdempotencyKey        *string    `bun:"idempotency_key"`
	RequestedBy           string     `bun:"requested_by"`
	RequestedAt           time.Time  `bun:"requested_at"`
	StartedAt             *time.Time `bun:"started_at"`
	CompletedAt           *time.Time `bun:"completed_at"`
	WaitingReason         *string    `bun:"waiting_reason"`
	ErrorCode             *string    `bun:"error_code"`
	ErrorMessage          *string    `bun:"error_message"`
	WorkflowVersion       int        `bun:"workflow_version"`
	CancellationRequested bool       `bun:"cancellation_requested"`
	Attempt               int        `bun:"attempt"`
	MaxAttempts           int        `bun:"max_attempts"`
	NextRunAt             *time.Time     `bun:"next_run_at"`
	LeaseOwner            *string        `bun:"lease_owner"`
	LeaseExpiresAt        *time.Time     `bun:"lease_expires_at"`
	LeaseGeneration       int            `bun:"lease_generation"`
	Input                 map[string]any `bun:"input,type:jsonb" json:"-"`
}

// PublicID returns the prefixed public identifier (e.g. "op_01k...").
func (o *Operation) PublicID() string {
	return id.Format(id.PrefixOperation, o.ID)
}

// OperationResponse is the public Stripe-like JSON representation.
type OperationResponse struct {
	ID                    string     `json:"id"`
	Object                string     `json:"object"`
	Type                  string     `json:"type"`
	WorkspaceID           string     `json:"workspace_id"`
	AppID                 string     `json:"app_id"`
	EnvironmentID         string     `json:"environment_id"`
	Status                string     `json:"status"`
	CurrentPhase          string     `json:"current_phase"`
	RequestedBy           string     `json:"requested_by"`
	RequestedAt           time.Time  `json:"requested_at"`
	StartedAt             *time.Time `json:"started_at,omitempty"`
	CompletedAt           *time.Time `json:"completed_at,omitempty"`
	WaitingReason         *string    `json:"waiting_reason,omitempty"`
	ErrorCode             *string    `json:"error_code,omitempty"`
	ErrorMessage          *string    `json:"error_message,omitempty"`
	CancellationRequested bool       `json:"cancellation_requested"`
	Attempt               int        `json:"attempt"`
	MaxAttempts           int        `json:"max_attempts"`
	WorkflowVersion       int        `json:"workflow_version"`
	NextRunAt             *time.Time `json:"next_run_at,omitempty"`
}

// ToResponse formats an Operation entity into its public API shape.
func (o *Operation) ToResponse() OperationResponse {
	return OperationResponse{
		ID:                    o.PublicID(),
		Object:                "operation",
		Type:                  o.Type,
		WorkspaceID:           id.Format(id.PrefixWorkspace, o.WorkspaceID),
		AppID:                 id.Format(id.PrefixApp, o.AppID),
		EnvironmentID:         id.Format(id.PrefixEnvironment, o.EnvironmentID),
		Status:                o.Status,
		CurrentPhase:          o.CurrentPhase,
		RequestedBy:           o.RequestedBy,
		RequestedAt:           o.RequestedAt,
		StartedAt:             o.StartedAt,
		CompletedAt:           o.CompletedAt,
		WaitingReason:         o.WaitingReason,
		ErrorCode:             o.ErrorCode,
		ErrorMessage:          o.ErrorMessage,
		CancellationRequested: o.CancellationRequested,
		Attempt:               o.Attempt,
		MaxAttempts:           o.MaxAttempts,
		WorkflowVersion:       o.WorkflowVersion,
		NextRunAt:             o.NextRunAt,
	}
}

// OperationStep represents a durable checkpoint for an individual phase step.
type OperationStep struct {
	bun.BaseModel `bun:"table:operation_steps,alias:os"`

	ID          uuid.UUID      `bun:"id,pk,type:uuid"`
	OperationID uuid.UUID      `bun:"operation_id,type:uuid"`
	Name        string         `bun:"name"`
	Status      string         `bun:"status"`
	Attempt     int            `bun:"attempt"`
	StartedAt   *time.Time     `bun:"started_at"`
	CompletedAt *time.Time     `bun:"completed_at"`
	HeartbeatAt *time.Time     `bun:"heartbeat_at"`
	ErrorCode   *string        `bun:"error_code"`
	Input       map[string]any `bun:"input,type:jsonb"`
	Output      map[string]any `bun:"output,type:jsonb"`
}

// OperationStepResponse is the public Stripe-like JSON representation.
type OperationStepResponse struct {
	ID          string         `json:"id"`
	Object      string         `json:"object"`
	OperationID string         `json:"operation_id"`
	Name        string         `json:"name"`
	Status      string         `json:"status"`
	Attempt     int            `json:"attempt"`
	StartedAt   *time.Time     `json:"started_at,omitempty"`
	CompletedAt *time.Time     `json:"completed_at,omitempty"`
	HeartbeatAt *time.Time     `json:"heartbeat_at,omitempty"`
	ErrorCode   *string        `json:"error_code,omitempty"`
	Input       map[string]any `json:"input,omitempty"`
	Output      map[string]any `json:"output,omitempty"`
}

// ToResponse formats an OperationStep entity into its public API shape.
func (s *OperationStep) ToResponse() OperationStepResponse {
	return OperationStepResponse{
		ID:          id.Format(id.PrefixOperation, s.ID),
		Object:      "operation_step",
		OperationID: id.Format(id.PrefixOperation, s.OperationID),
		Name:        s.Name,
		Status:      s.Status,
		Attempt:     s.Attempt,
		StartedAt:   s.StartedAt,
		CompletedAt: s.CompletedAt,
		HeartbeatAt: s.HeartbeatAt,
		ErrorCode:   s.ErrorCode,
		Input:       s.Input,
		Output:      s.Output,
	}
}

