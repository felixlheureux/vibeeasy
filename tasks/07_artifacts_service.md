# Task 07: Artifact Model, Content-Addressed Storage & Manifest Engine

**Target Milestone:** Checkpoint 1  
**Architecture References:** Sections 20, 37  
**Prerequisites:** Task 02, Task 03, Task 04, Task 05  

---

## 1. Objective

Implement the immutable, content-addressed artifact system (`internal/artifacts`), local storage engine, streaming upload pipeline with SHA-256 verification, versioned manifest parser and schema validator, and the atomic finalization workflow that brings artifacts to `ready` status before deployments can be requested.

---

## 2. Technical Requirements & Invariants

### 2.1 Artifact Lifecycle & Invariant
```text
Agent builds locally
      ↓
POST /v1/artifacts (stream upload)
      ↓
Stream to temporary staging location (.data/artifacts/tmp/...)
      ↓
Compute SHA-256 hash & verify archive integrity (tar.gz / zip)
      ↓
Parse & validate manifest.json (schema, entrypoint, files, migrations)
      ↓
Authorize ownership for workspace / app
      ↓
Atomically move file to .data/artifacts/<sha256>.tar.gz
      ↓
Update status = 'ready' in PostgreSQL
      ↓
Deployment operation may now be accepted
```
- **CRITICAL INVARIANT:** An asynchronous deployment operation may NEVER be accepted if the artifact is missing, unfinalized, or in any status other than `ready`. Do not defer artifact upload/validation to background workflows.

### 2.2 Versioned Manifest Specification (`manifest_version: 1`)
Artifacts must bundle a root `manifest.json`:
```json
{
  "manifest_version": 1,
  "runtime": "cloudflare-worker",
  "entrypoint": "worker/index.js",
  "assets": {
    "directory": "assets"
  },
  "bindings": [
    {
      "name": "DB",
      "type": "d1",
      "logical_resource": "primary_database"
    }
  ],
  "migrations": [
    {
      "id": "0001_initial_schema",
      "path": "migrations/0001_initial_schema.sql",
      "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    }
  ]
}
```
- **Logical Bindings Only:** Manifests contain logical bindings (`primary_database`), NEVER provider resource IDs or Cloudflare database UUIDs. The platform resolves logical bindings to concrete infrastructure at deployment time.
- **Integrity Validation:** Every file referenced in `entrypoint`, `assets.directory`, and `migrations[].path` must physically exist inside the uploaded archive, and the computed checksum of each migration file must match its declared `sha256`.

---

## 3. Database Migration & Package Layout

```text
migrations/
└── 00007_create_artifacts.sql
internal/
└── artifacts/
    ├── model.go
    ├── manifest.go
    ├── storage.go
    ├── service.go
    ├── validator.go
    └── service_test.go
```

---

## 4. Implementation Subtasks

- [x] **7.1 Create Migration `00007_create_artifacts.sql`:**
  ```sql
  -- +goose Up
  CREATE TABLE artifacts (
      id UUID PRIMARY KEY,
      workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      app_id UUID NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
      sha256 VARCHAR(64) NOT NULL,
      byte_size BIGINT NOT NULL,
      manifest_version INT NOT NULL DEFAULT 1,
      manifest JSONB NOT NULL,
      status VARCHAR(50) NOT NULL DEFAULT 'uploading',
      storage_path VARCHAR(255) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      finalized_at TIMESTAMPTZ,
      CONSTRAINT uq_artifacts_workspace_sha UNIQUE (workspace_id, sha256)
  );
  CREATE INDEX idx_artifacts_app_ready ON artifacts (app_id, created_at DESC)
  WHERE status = 'ready';
  -- +goose Down
  DROP TABLE artifacts;
  ```

- [x] **7.2 Implement Content-Addressed Storage Adapter (`internal/artifacts/storage.go`):**
  - Storage interface:
    ```go
    type Storage interface {
        SaveTemp(ctx context.Context, reader io.Reader) (tempPath string, sha256 string, size int64, err error)
        Finalize(ctx context.Context, tempPath, sha256 string) (finalPath string, err error)
        Open(ctx context.Context, storagePath string) (io.ReadCloser, error)
    }
    ```
  - Local disk implementation targeting `.data/artifacts/<sha256>.tar.gz`.
  - Atomic rename (`os.Rename`) on POSIX filesystem.

- [x] **7.3 Implement Manifest Parser & Archive Validator (`internal/artifacts/manifest.go`):**
  - Define `ManifestV1` struct with validation tags.
  - Read archive stream:
    - Extract and parse `manifest.json`.
    - Verify entrypoint exists in archive.
    - Verify all migration files exist and match declared SHA-256 hashes.
    - Reject path traversal attempts (`../`) or absolute paths inside archive.

- [x] **7.4 Implement Artifact Application Service (`internal/artifacts/service.go`):**
  - `Upload(ctx, actor, appID, stream) (*Artifact, error)`.
  - Content deduplication: If identical SHA-256 already exists for the workspace in `ready` status, return the existing artifact record immediately.
  - Update status to `ready` upon successful validation.

---

## 5. Verification & Acceptance Criteria

1. **Upload & Finalization Test:**
   - Upload valid `.tar.gz` containing `manifest.json`, `worker/index.js`, and a migration file.
   - Verify artifact status changes to `ready` and record contains parsed manifest.
2. **Deduplication Test:**
   - Uploading the exact same artifact archive twice returns the existing `art_...` record without duplicating storage.
3. **Invalid Manifest Rejection:**
   - Upload archive referencing nonexistent migration file `migrations/missing.sql`.
   - Verify upload is rejected with `CodeArtifactInvalid` (`422 Unprocessable Entity`) and temp files are purged.
4. **Logical Bindings Verification:**
   - Ensure manifests containing hardcoded provider IDs or syntax errors are rejected during validation.
