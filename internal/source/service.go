package source

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"path"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/apps"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/idempotency"
	"github.com/vibeeasy/platform/internal/platform/identity"
)

// Service coordinates source workspace and revision operations.
type Service struct {
	db        *bun.DB
	store     *Store
	storage   Storage
	appsSvc   *apps.Service
	idemStore idempotency.Store
}

// NewService constructs a new source Service.
func NewService(db *bun.DB, storage Storage, appsSvc *apps.Service, idemStore idempotency.Store) *Service {
	if storage == nil {
		localStorage, _ := NewLocalStorage(".data/source")
		storage = localStorage
	}
	if idemStore == nil && db != nil {
		idemStore = idempotency.NewSQLStore(db)
	}
	return &Service{
		db:        db,
		store:     NewStore(db),
		storage:   storage,
		appsSvc:   appsSvc,
		idemStore: idemStore,
	}
}

// SetStorage allows swapping the storage backend (e.g. for test isolation).
func (s *Service) SetStorage(storage Storage) {
	s.storage = storage
}

// GetOrCreateWorkspace ensures an app has an initialized source workspace.
func (s *Service) GetOrCreateWorkspace(ctx context.Context, actor identity.Actor, appID uuid.UUID) (*SourceWorkspace, error) {
	app, err := s.appsSvc.Get(ctx, actor, appID)
	if err != nil {
		return nil, err
	}

	ws, err := s.store.GetWorkspaceByAppID(ctx, appID)
	if err == nil {
		return ws, nil
	}

	var appErr *apperror.Error
	if !errors.As(err, &appErr) || appErr.Code != apperror.CodeSourceWorkspaceNotFound {
		return nil, err
	}

	newWS := &SourceWorkspace{
		ID:          uuid.Must(uuid.NewV7()),
		AppID:       appID,
		WorkspaceID: app.WorkspaceID,
	}

	if err := s.store.CreateWorkspace(ctx, newWS); err != nil {
		// In case of concurrent creation race, re-query
		existing, getErr := s.store.GetWorkspaceByAppID(ctx, appID)
		if getErr == nil {
			return existing, nil
		}
		return nil, err
	}

	return newWS, nil
}

// GetWorkspace returns the source workspace for an application.
func (s *Service) GetWorkspace(ctx context.Context, actor identity.Actor, appID uuid.UUID) (*SourceWorkspace, error) {
	return s.GetOrCreateWorkspace(ctx, actor, appID)
}

// List lists files in the given revision (or current head if revisionID is nil).
func (s *Service) List(ctx context.Context, actor identity.Actor, appID uuid.UUID, revID *uuid.UUID, prefix string) ([]FileEntry, error) {
	ws, err := s.GetOrCreateWorkspace(ctx, actor, appID)
	if err != nil {
		return nil, err
	}

	targetRevID := revID
	if targetRevID == nil {
		targetRevID = ws.HeadRevisionID
	}

	if targetRevID == nil {
		return []FileEntry{}, nil
	}

	manifest, err := s.loadManifest(ctx, ws.WorkspaceID, *targetRevID)
	if err != nil {
		return nil, err
	}

	var entries []FileEntry
	for filePath, f := range manifest.Files {
		if prefix == "" || strings.HasPrefix(filePath, prefix) {
			entries = append(entries, FileEntry{
				Path:     filePath,
				Size:     f.Size,
				BlobHash: f.Blob,
				Mode:     f.Mode,
			})
		}
	}

	sort.Slice(entries, func(i, j int) bool {
		return entries[i].Path < entries[j].Path
	})

	return entries, nil
}

// Read returns file content from the given revision (or current head if revisionID is nil).
func (s *Service) Read(ctx context.Context, actor identity.Actor, appID uuid.UUID, filePath string, revID *uuid.UUID) (*FileContentResponse, error) {
	cleanPath, err := validateAndCleanPath(filePath)
	if err != nil {
		return nil, err
	}

	ws, err := s.GetOrCreateWorkspace(ctx, actor, appID)
	if err != nil {
		return nil, err
	}

	targetRevID := revID
	if targetRevID == nil {
		targetRevID = ws.HeadRevisionID
	}

	if targetRevID == nil {
		return nil, apperror.NotFound("file", cleanPath)
	}

	manifest, err := s.loadManifest(ctx, ws.WorkspaceID, *targetRevID)
	if err != nil {
		return nil, err
	}

	mf, ok := manifest.Files[cleanPath]
	if !ok {
		return nil, apperror.NotFound("file", cleanPath)
	}

	blobData, err := s.storage.GetBlob(ctx, ws.WorkspaceID, mf.Blob)
	if err != nil {
		return nil, fmt.Errorf("retrieve blob for %s: %w", cleanPath, err)
	}

	isBin := isBinary(blobData)
	content := ""
	encoding := "utf-8"
	if isBin {
		encoding = "binary"
	} else {
		content = string(blobData)
	}

	return &FileContentResponse{
		RevisionID: id.Format(id.PrefixRevision, *targetRevID),
		Path:       cleanPath,
		Content:    content,
		Encoding:   encoding,
		Hash:       mf.Blob,
		SizeBytes:  mf.Size,
	}, nil
}

// Search performs a substring search across text files in the revision tree.
func (s *Service) Search(ctx context.Context, actor identity.Actor, appID uuid.UUID, query string, revID *uuid.UUID, pathPrefix string) ([]SearchMatch, error) {
	if strings.TrimSpace(query) == "" {
		return nil, apperror.New(apperror.CodeValidationFailed, "search query cannot be empty")
	}

	ws, err := s.GetOrCreateWorkspace(ctx, actor, appID)
	if err != nil {
		return nil, err
	}

	targetRevID := revID
	if targetRevID == nil {
		targetRevID = ws.HeadRevisionID
	}

	if targetRevID == nil {
		return []SearchMatch{}, nil
	}

	manifest, err := s.loadManifest(ctx, ws.WorkspaceID, *targetRevID)
	if err != nil {
		return nil, err
	}

	lowerQuery := strings.ToLower(query)
	var matches []SearchMatch

	// Order files deterministically
	filePaths := make([]string, 0, len(manifest.Files))
	for p := range manifest.Files {
		if pathPrefix == "" || strings.HasPrefix(p, pathPrefix) {
			filePaths = append(filePaths, p)
		}
	}
	sort.Strings(filePaths)

	for _, p := range filePaths {
		mf := manifest.Files[p]
		blobData, err := s.storage.GetBlob(ctx, ws.WorkspaceID, mf.Blob)
		if err != nil {
			continue
		}
		if isBinary(blobData) {
			continue
		}

		lines := strings.Split(string(blobData), "\n")
		for lineNum, line := range lines {
			idx := strings.Index(strings.ToLower(line), lowerQuery)
			if idx >= 0 {
				matches = append(matches, SearchMatch{
					File:            p,
					Line:            lineNum + 1,
					Column:          idx + 1,
					MatchedLineText: line,
				})
				if len(matches) >= 100 {
					return matches, nil
				}
			}
		}
	}

	return matches, nil
}

// ApplyChanges applies an atomic changeset to create an immutable source revision.
// Concurrency is fenced with optimistic locks (base_revision_id == head_revision_id).
// INVARIANT: source edit != execution. This operation never triggers compute/preview.
func (s *Service) ApplyChanges(ctx context.Context, actor identity.Actor, cmd ApplyChangesCommand) (*SourceRevision, error) {
	if err := validateApplyChangesCommand(cmd); err != nil {
		return nil, err
	}

	app, err := s.appsSvc.Get(ctx, actor, cmd.AppID)
	if err != nil {
		return nil, err
	}

	fingerprint, err := idempotency.ComputeFingerprint(cmd.AppID.String(), cmd)
	if err != nil {
		return nil, fmt.Errorf("compute idempotency fingerprint: %w", err)
	}

	// Step 1: Idempotency check (returns cached revision even if workspace head advanced)
	cachedRev, err := s.checkIdempotency(ctx, app.WorkspaceID, cmd.IdempotencyKey, fingerprint)
	if err != nil || cachedRev != nil {
		return cachedRev, err
	}

	ws, err := s.GetOrCreateWorkspace(ctx, actor, cmd.AppID)
	if err != nil {
		return nil, err
	}

	// Step 2: Optimistic Concurrency check
	if err := verifyOptimisticHead(ws, cmd.BaseRevisionID); err != nil {
		return nil, err
	}

	// Step 3: Base manifest retrieval
	manifest, err := s.loadBaseManifest(ctx, ws.WorkspaceID, cmd.BaseRevisionID)
	if err != nil {
		return nil, err
	}

	// Step 4: In-memory changeset application and validation
	if err := s.applyOperations(ctx, ws.WorkspaceID, manifest, cmd.Ops()); err != nil {
		return nil, err
	}

	if err := validateWorkspaceLimits(manifest); err != nil {
		return nil, err
	}

	// Step 5: Upload-First (persist immutable manifest to object storage)
	newRev, err := s.persistRevision(ctx, ws, actor.ID, cmd.Message, manifest)
	if err != nil {
		return nil, err
	}

	// Step 6: Commit-Second (atomic PostgreSQL transaction with idempotency and outbox)
	if err := s.commitRevisionWithIdempotency(ctx, app.WorkspaceID, actor.ID, ws, newRev, cmd.IdempotencyKey, fingerprint); err != nil {
		return nil, err
	}

	return newRev, nil
}

func validateApplyChangesCommand(cmd ApplyChangesCommand) error {
	if strings.TrimSpace(cmd.IdempotencyKey) == "" {
		return apperror.New(apperror.CodeValidationFailed, "idempotency_key is required")
	}
	if len(cmd.Ops()) == 0 {
		return apperror.New(apperror.CodeValidationFailed, "at least one operation must be provided")
	}
	return nil
}

func (s *Service) checkIdempotency(ctx context.Context, wsID uuid.UUID, key, fingerprint string) (*SourceRevision, error) {
	if s.idemStore == nil {
		return nil, nil
	}

	existing, err := s.idemStore.Get(ctx, wsID, "source.apply_changes", key)
	if err != nil {
		return nil, err
	}
	if existing == nil {
		return nil, nil
	}

	if existing.RequestFingerprint != fingerprint {
		return nil, apperror.New(apperror.CodeIdempotencyPayloadMismatch, "idempotency key reused with different parameters")
	}

	var cachedRev SourceRevision
	if err := json.Unmarshal(existing.ResponsePayload, &cachedRev); err != nil {
		return nil, fmt.Errorf("unmarshal cached revision: %w", err)
	}
	return &cachedRev, nil
}

func verifyOptimisticHead(ws *SourceWorkspace, baseRevID *uuid.UUID) error {
	if baseRevID == nil {
		if ws.HeadRevisionID != nil {
			return apperror.New(
				apperror.CodeSourceRevisionConflict,
				"source revision conflict: base_revision_id was null but workspace head already exists",
			)
		}
		return nil
	}

	if ws.HeadRevisionID == nil || *ws.HeadRevisionID != *baseRevID {
		return apperror.New(
			apperror.CodeSourceRevisionConflict,
			"source revision conflict: base_revision_id is stale; rebase against current head",
		)
	}
	return nil
}

func (s *Service) loadBaseManifest(ctx context.Context, wsID uuid.UUID, baseRevID *uuid.UUID) (*Manifest, error) {
	manifest := &Manifest{
		FormatVersion:   1,
		ManifestVersion: 1,
		Files:           make(map[string]ManifestFile),
	}

	if baseRevID == nil {
		return manifest, nil
	}

	baseManifest, err := s.loadManifest(ctx, wsID, *baseRevID)
	if err != nil {
		return nil, err
	}
	for k, v := range baseManifest.Files {
		manifest.Files[k] = v
	}
	return manifest, nil
}

func (s *Service) applyOperations(ctx context.Context, wsID uuid.UUID, manifest *Manifest, ops []FileOperation) error {
	for _, op := range ops {
		if err := s.applySingleOperation(ctx, wsID, manifest, op); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) applySingleOperation(ctx context.Context, wsID uuid.UUID, manifest *Manifest, op FileOperation) error {
	action := op.Action()
	switch action {
	case "create":
		cleanPath, err := validateAndCleanPath(op.Path)
		if err != nil {
			return err
		}
		if _, exists := manifest.Files[cleanPath]; exists {
			return apperror.New(
				apperror.CodeValidationFailed,
				fmt.Sprintf("cannot create file '%s': file already exists", cleanPath),
			)
		}
		return s.writeFileToManifest(ctx, wsID, manifest, cleanPath, op.Content, op.Mode)

	case "modify":
		cleanPath, err := validateAndCleanPath(op.Path)
		if err != nil {
			return err
		}
		if _, exists := manifest.Files[cleanPath]; !exists {
			return apperror.NotFound("file", cleanPath)
		}
		return s.writeFileToManifest(ctx, wsID, manifest, cleanPath, op.Content, op.Mode)

	case "write":
		cleanPath, err := validateAndCleanPath(op.Path)
		if err != nil {
			return err
		}
		return s.writeFileToManifest(ctx, wsID, manifest, cleanPath, op.Content, op.Mode)

	case "delete":
		cleanPath, err := validateAndCleanPath(op.Path)
		if err != nil {
			return err
		}
		if _, exists := manifest.Files[cleanPath]; !exists {
			return apperror.NotFound("file", cleanPath)
		}
		delete(manifest.Files, cleanPath)
		return nil

	case "rename":
		oldClean, err := validateAndCleanPath(op.OldPath)
		if err != nil {
			return err
		}
		newClean, err := validateAndCleanPath(op.NewPath)
		if err != nil {
			return err
		}
		oldFile, exists := manifest.Files[oldClean]
		if !exists {
			return apperror.NotFound("file", oldClean)
		}
		if _, exists := manifest.Files[newClean]; exists && oldClean != newClean {
			return apperror.New(
				apperror.CodeValidationFailed,
				fmt.Sprintf("cannot rename '%s' to '%s': destination file already exists", oldClean, newClean),
			)
		}
		delete(manifest.Files, oldClean)
		manifest.Files[newClean] = oldFile
		return nil

	default:
		return apperror.New(
			apperror.CodeValidationFailed,
			fmt.Sprintf("invalid operation type '%s': must be 'create', 'modify', 'write', 'delete', or 'rename'", action),
		)
	}
}

func validateWorkspaceLimits(manifest *Manifest) error {
	if len(manifest.Files) > MaxFilesPerWorkspace {
		return apperror.New(
			apperror.CodeValidationFailed,
			fmt.Sprintf("workspace file limit exceeded: %d files (max %d)", len(manifest.Files), MaxFilesPerWorkspace),
		)
	}

	var totalSize int64
	for _, f := range manifest.Files {
		totalSize += f.Size
	}
	if totalSize > MaxTotalLogicalSize {
		return apperror.New(
			apperror.CodeValidationFailed,
			fmt.Sprintf("workspace size limit exceeded: %d bytes (max %d bytes)", totalSize, MaxTotalLogicalSize),
		)
	}
	return nil
}

func (s *Service) persistRevision(ctx context.Context, ws *SourceWorkspace, actorID string, message string, manifest *Manifest) (*SourceRevision, error) {
	treeDigest, manifestBytes, err := manifest.ComputeContentHash()
	if err != nil {
		return nil, fmt.Errorf("compute manifest hash: %w", err)
	}

	newRevUUID := uuid.Must(uuid.NewV7())
	storageKey := fmt.Sprintf("manifests/%s/%s", ws.WorkspaceID.String(), newRevUUID.String())

	if err := s.storage.PutManifest(ctx, ws.WorkspaceID, newRevUUID.String(), manifestBytes); err != nil {
		return nil, fmt.Errorf("put manifest: %w", err)
	}

	return &SourceRevision{
		ID:                newRevUUID,
		SourceWorkspaceID: ws.ID,
		ParentRevisionID:  ws.HeadRevisionID,
		ContentHash:       treeDigest,
		StorageKey:        storageKey,
		Message:           message,
		CreatedBy:         actorID,
	}, nil
}

func (s *Service) commitRevisionWithIdempotency(ctx context.Context, tenantWsID uuid.UUID, actorID string, ws *SourceWorkspace, newRev *SourceRevision, key, fingerprint string) error {
	return s.store.CommitRevisionTx(ctx, newRev, ws.HeadRevisionID, func(txCtx context.Context, tx bun.Tx) error {
		if s.idemStore == nil {
			return nil
		}
		respBytes, err := json.Marshal(newRev)
		if err != nil {
			return fmt.Errorf("marshal revision for idempotency: %w", err)
		}
		rec := &idempotency.Record{
			ID:                 uuid.Must(uuid.NewV7()),
			WorkspaceID:        tenantWsID,
			ActorID:            actorID,
			Action:             "source.apply_changes",
			Key:                key,
			RequestFingerprint: fingerprint,
			ResultType:         "source_revision",
			ResultID:           newRev.ID,
			ResponsePayload:    respBytes,
			CreatedAt:          time.Now().UTC(),
			ExpiresAt:          time.Now().UTC().Add(24 * time.Hour),
		}
		if err := s.idemStore.Save(txCtx, tx, rec); err != nil {
			return fmt.Errorf("save idempotency record: %w", err)
		}
		return nil
	})
}

func (s *Service) writeFileToManifest(ctx context.Context, wsID uuid.UUID, manifest *Manifest, cleanPath string, content string, mode string) error {
	contentBytes := []byte(content)
	if len(contentBytes) > MaxSingleFileSize {
		return apperror.New(
			apperror.CodeValidationFailed,
			fmt.Sprintf("file '%s' exceeds max size: %d bytes (max %d bytes)", cleanPath, len(contentBytes), MaxSingleFileSize),
		)
	}

	h := sha256.Sum256(contentBytes)
	hashStr := hex.EncodeToString(h[:])
	blobRef := "sha256:" + hashStr

	// Persist immutable blob in tenant namespace
	if err := s.storage.PutBlob(ctx, wsID, hashStr, contentBytes); err != nil {
		return fmt.Errorf("put blob for %s: %w", cleanPath, err)
	}

	fileMode := "0644"
	if mode == "0755" {
		fileMode = "0755"
	}

	manifest.Files[cleanPath] = ManifestFile{
		Blob: blobRef,
		Size: int64(len(contentBytes)),
		Mode: fileMode,
	}

	return nil
}

// Diff compares file trees between two revisions.
func (s *Service) Diff(ctx context.Context, actor identity.Actor, appID uuid.UUID, baseRevID *uuid.UUID, targetRevID uuid.UUID) (*DiffResult, error) {
	ws, err := s.GetOrCreateWorkspace(ctx, actor, appID)
	if err != nil {
		return nil, err
	}

	targetManifest, err := s.loadManifest(ctx, ws.WorkspaceID, targetRevID)
	if err != nil {
		return nil, err
	}

	baseFiles := make(map[string]ManifestFile)
	var baseRevStr *string
	if baseRevID != nil {
		str := id.Format(id.PrefixRevision, *baseRevID)
		baseRevStr = &str
		baseManifest, err := s.loadManifest(ctx, ws.WorkspaceID, *baseRevID)
		if err != nil {
			return nil, err
		}
		baseFiles = baseManifest.Files
	}

	var diffs []FileDiff
	allPaths := make(map[string]struct{})
	for p := range baseFiles {
		allPaths[p] = struct{}{}
	}
	for p := range targetManifest.Files {
		allPaths[p] = struct{}{}
	}

	for p := range allPaths {
		baseFile, inBase := baseFiles[p]
		targetFile, inTarget := targetManifest.Files[p]

		if inBase && !inTarget {
			diffs = append(diffs, FileDiff{
				Path:    p,
				Status:  "deleted",
				OldSize: baseFile.Size,
				NewSize: 0,
			})
		} else if !inBase && inTarget {
			diffs = append(diffs, FileDiff{
				Path:    p,
				Status:  "added",
				OldSize: 0,
				NewSize: targetFile.Size,
			})
		} else if inBase && inTarget && baseFile.Blob != targetFile.Blob {
			diffs = append(diffs, FileDiff{
				Path:    p,
				Status:  "modified",
				OldSize: baseFile.Size,
				NewSize: targetFile.Size,
			})
		}
	}

	sort.Slice(diffs, func(i, j int) bool {
		return diffs[i].Path < diffs[j].Path
	})

	return &DiffResult{
		BaseRevisionID:   baseRevStr,
		TargetRevisionID: id.Format(id.PrefixRevision, targetRevID),
		Files:            diffs,
	}, nil
}

// History returns the revision history for an application.
func (s *Service) History(ctx context.Context, actor identity.Actor, appID uuid.UUID, limit int, startingAfter *uuid.UUID) ([]SourceRevisionResponse, error) {
	ws, err := s.GetOrCreateWorkspace(ctx, actor, appID)
	if err != nil {
		return nil, err
	}

	revs, err := s.store.ListRevisions(ctx, ws.ID, limit, startingAfter)
	if err != nil {
		return nil, err
	}

	responses := make([]SourceRevisionResponse, len(revs))
	for i, r := range revs {
		responses[i] = r.ToResponse()
	}

	return responses, nil
}

func (s *Service) loadManifest(ctx context.Context, wsID uuid.UUID, revID uuid.UUID) (*Manifest, error) {
	rev, err := s.store.GetRevision(ctx, revID)
	if err != nil {
		return nil, err
	}

	manifestBytes, err := s.storage.GetManifest(ctx, wsID, rev.ID.String())
	if err != nil {
		return nil, fmt.Errorf("read manifest for revision %s: %w", revID, err)
	}

	manifest := new(Manifest)
	if err := json.Unmarshal(manifestBytes, manifest); err != nil {
		return nil, fmt.Errorf("unmarshal manifest for revision %s: %w", revID, err)
	}

	if manifest.Files == nil {
		manifest.Files = make(map[string]ManifestFile)
	}

	return manifest, nil
}

func validateAndCleanPath(filePath string) (string, error) {
	clean := path.Clean(filePath)
	if clean == "." || clean == "/" || strings.HasPrefix(clean, "../") || strings.HasPrefix(clean, "/") {
		return "", apperror.New(apperror.CodeValidationFailed, fmt.Sprintf("invalid file path '%s': cannot escape workspace root", filePath))
	}
	return clean, nil
}

func isBinary(data []byte) bool {
	checkLen := len(data)
	if checkLen > 512 {
		checkLen = 512
	}
	return bytes.IndexByte(data[:checkLen], 0) != -1
}

// ReadRevisionFiles loads all files for a given revision and returns a map of clean path -> file content.
func (s *Service) ReadRevisionFiles(ctx context.Context, appID uuid.UUID, revID uuid.UUID) (map[string][]byte, error) {
	files, _, err := s.ReadRevisionFilesWithModes(ctx, appID, revID)
	return files, err
}

// ReadRevisionFilesWithModes preserves the immutable manifest's permission bits.
func (s *Service) ReadRevisionFilesWithModes(ctx context.Context, appID uuid.UUID, revID uuid.UUID) (map[string][]byte, map[string]string, error) {
	ws, err := s.store.GetWorkspaceByAppID(ctx, appID)
	if err != nil {
		return nil, nil, err
	}

	manifest, err := s.loadManifest(ctx, ws.WorkspaceID, revID)
	if err != nil {
		return nil, nil, err
	}

	files := make(map[string][]byte, len(manifest.Files))
	modes := make(map[string]string, len(manifest.Files))
	for filePath, fileInfo := range manifest.Files {
		blobBytes, err := s.storage.GetBlob(ctx, ws.WorkspaceID, fileInfo.Blob)
		if err != nil {
			return nil, nil, fmt.Errorf("read blob %s for %s: %w", fileInfo.Blob, filePath, err)
		}
		files[filePath] = blobBytes
		modes[filePath] = fileInfo.Mode
	}

	return files, modes, nil
}

// ValidateRevisionBelongsToApp verifies that revID exists and belongs to app's source workspace.
func (s *Service) ValidateRevisionBelongsToApp(ctx context.Context, appID uuid.UUID, revID uuid.UUID) (*SourceRevision, *SourceWorkspace, error) {
	ws, err := s.store.GetWorkspaceByAppID(ctx, appID)
	if err != nil {
		return nil, nil, err
	}

	rev, err := s.store.GetRevision(ctx, revID)
	if err != nil {
		return nil, nil, err
	}

	if rev.SourceWorkspaceID != ws.ID {
		return nil, nil, apperror.New(apperror.CodeValidationFailed, "revision does not belong to this application's source workspace")
	}

	return rev, ws, nil
}
