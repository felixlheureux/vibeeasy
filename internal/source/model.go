package source

import (
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/platform/id"
)

// Canonical source outbox topics and events
const (
	TopicSourceRevision      = "source_revision"
	EventTypeRevisionCreated = "source.revision_created"
)

// SourceWorkspace represents an app's editable source workspace.
type SourceWorkspace struct {
	bun.BaseModel `bun:"table:source_workspaces,alias:sw"`

	ID             uuid.UUID  `bun:"id,pk,type:uuid"`
	AppID          uuid.UUID  `bun:"app_id,type:uuid"`
	WorkspaceID    uuid.UUID  `bun:"workspace_id,type:uuid"`
	HeadRevisionID *uuid.UUID `bun:"head_revision_id,type:uuid"`
	CreatedAt      time.Time  `bun:"created_at,nullzero,notnull,default:current_timestamp"`
	UpdatedAt      time.Time  `bun:"updated_at,nullzero,notnull,default:current_timestamp"`
}

// SourceWorkspaceResponse is the public JSON representation.
type SourceWorkspaceResponse struct {
	ID             string    `json:"id"`
	Object         string    `json:"object"`
	AppID          string    `json:"app_id"`
	WorkspaceID    string    `json:"workspace_id"`
	HeadRevisionID *string   `json:"head_revision_id"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

// ToResponse converts SourceWorkspace into its public API shape.
func (sw *SourceWorkspace) ToResponse() SourceWorkspaceResponse {
	var headRev *string
	if sw.HeadRevisionID != nil {
		h := id.Format(id.PrefixRevision, *sw.HeadRevisionID)
		headRev = &h
	}

	return SourceWorkspaceResponse{
		ID:             id.Format(id.PrefixSource, sw.ID),
		Object:         "source_workspace",
		AppID:          id.Format(id.PrefixApp, sw.AppID),
		WorkspaceID:    id.Format(id.PrefixWorkspace, sw.WorkspaceID),
		HeadRevisionID: headRev,
		CreatedAt:      sw.CreatedAt,
		UpdatedAt:      sw.UpdatedAt,
	}
}

// SourceRevision represents an immutable, content-addressed snapshot of code.
type SourceRevision struct {
	bun.BaseModel `bun:"table:source_revisions,alias:sr"`

	ID                uuid.UUID  `bun:"id,pk,type:uuid"`
	SourceWorkspaceID uuid.UUID  `bun:"source_workspace_id,type:uuid"`
	ParentRevisionID  *uuid.UUID `bun:"parent_revision_id,type:uuid"`
	ContentHash       string     `bun:"content_hash,notnull"`
	StorageKey        string     `bun:"storage_key,notnull"`
	Message           string     `bun:"message,notnull"`
	CreatedBy         string     `bun:"created_by,notnull"`
	CreatedAt         time.Time  `bun:"created_at,nullzero,notnull,default:current_timestamp"`
}

// SourceRevisionResponse is the public JSON representation.
type SourceRevisionResponse struct {
	ID                string    `json:"id"`
	Object            string    `json:"object"`
	SourceWorkspaceID string    `json:"source_workspace_id"`
	ParentRevisionID  *string   `json:"parent_revision_id"`
	ContentHash       string    `json:"content_hash"`
	Message           string    `json:"message"`
	CreatedBy         string    `json:"created_by"`
	CreatedAt         time.Time `json:"created_at"`
}

// ToResponse converts SourceRevision into its public API shape.
func (sr *SourceRevision) ToResponse() SourceRevisionResponse {
	var parentID *string
	if sr.ParentRevisionID != nil {
		p := id.Format(id.PrefixRevision, *sr.ParentRevisionID)
		parentID = &p
	}

	return SourceRevisionResponse{
		ID:                id.Format(id.PrefixRevision, sr.ID),
		Object:            "source_revision",
		SourceWorkspaceID: id.Format(id.PrefixSource, sr.SourceWorkspaceID),
		ParentRevisionID:  parentID,
		ContentHash:       sr.ContentHash,
		Message:           sr.Message,
		CreatedBy:         sr.CreatedBy,
		CreatedAt:         sr.CreatedAt,
	}
}

// FileEntry represents a file in a source tree manifest.
type FileEntry struct {
	Path     string `json:"path"`
	Size     int64  `json:"size"`
	BlobHash string `json:"blob_hash"`
	Mode     string `json:"mode"`
}

// FileContent represents full file contents and metadata.
type FileContent struct {
	Path     string `json:"path"`
	Content  string `json:"content"`
	Size     int64  `json:"size"`
	BlobHash string `json:"blob_hash"`
	IsBinary bool   `json:"is_binary"`
}

// Provisional limits defined in Section 2.1 of workspace-contract.md
const (
	MaxFilesPerWorkspace = 5000
	MaxSingleFileSize    = 10 * 1024 * 1024 // 10 MiB
	MaxTotalLogicalSize  = 50 * 1024 * 1024 // 50 MiB
	MaxChangesetPayload  = 5 * 1024 * 1024  // 5 MiB
	MaxHistoryLimit      = 1000
)

// FileOperation specifies a file mutation in an atomic changeset.
// Supports create, modify, delete, rename, and write.
type FileOperation struct {
	Type    string `json:"type,omitempty"` // "create", "modify", "delete", "rename", "write"
	Op      string `json:"op,omitempty"`   // alias for Type
	Path    string `json:"path,omitempty"`
	OldPath string `json:"old_path,omitempty"` // used for "rename"
	NewPath string `json:"new_path,omitempty"` // used for "rename"
	Content string `json:"content,omitempty"`
	Mode    string `json:"mode,omitempty"` // "0644" or "0755"
}

// Action returns the normalized operation type ("create", "modify", "delete", "rename", "write").
func (fo FileOperation) Action() string {
	if fo.Type != "" {
		return strings.ToLower(fo.Type)
	}
	return strings.ToLower(fo.Op)
}

// ApplyChangesCommand represents the input for an atomic changeset mutation.
type ApplyChangesCommand struct {
	AppID          uuid.UUID       `json:"app_id"`
	BaseRevisionID *uuid.UUID      `json:"base_revision_id"`
	Message        string          `json:"message"`
	Operations     []FileOperation `json:"operations"`
	Changes        []FileOperation `json:"changes,omitempty"` // alias for Operations
	IdempotencyKey string          `json:"idempotency_key"`
}

// Ops returns the slice of operations regardless of whether Operations or Changes was populated.
func (cmd ApplyChangesCommand) Ops() []FileOperation {
	if len(cmd.Operations) > 0 {
		return cmd.Operations
	}
	return cmd.Changes
}

// ApplyChangesResponse is the normative return shape for source.apply_changes.
type ApplyChangesResponse struct {
	RevisionID       string    `json:"revision_id"`
	ParentRevisionID *string   `json:"parent_revision_id"`
	TreeDigest       string    `json:"tree_digest"`
	CreatedAt        time.Time `json:"created_at"`
	FilesChanged     int       `json:"files_changed"`
}

// FileContentResponse is the normative return shape for source.read.
type FileContentResponse struct {
	RevisionID string `json:"revision_id"`
	Path       string `json:"path"`
	Content    string `json:"content"`
	Encoding   string `json:"encoding"` // "utf-8" or "base64"
	Hash       string `json:"hash"`
	SizeBytes  int64  `json:"size_bytes"`
}

// SearchMatch represents a grep search hit in source code.
type SearchMatch struct {
	File            string `json:"file"`
	Line            int    `json:"line"`
	Column          int    `json:"column"`
	MatchedLineText string `json:"matched_line_text"`
}

// DiffResult represents the file changes between two revisions.
type DiffResult struct {
	BaseRevisionID   *string    `json:"base_revision_id"`
	TargetRevisionID string     `json:"target_revision_id"`
	Files            []FileDiff `json:"files"`
}

// FileDiff describes changes to an individual file.
type FileDiff struct {
	Path    string `json:"path"`
	Status  string `json:"status"` // "added", "modified", "deleted", "renamed"
	OldSize int64  `json:"old_size"`
	NewSize int64  `json:"new_size"`
}
