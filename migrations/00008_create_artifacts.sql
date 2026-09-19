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
    storage_path VARCHAR(500) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finalized_at TIMESTAMPTZ
);

CREATE INDEX idx_artifacts_app ON artifacts (app_id);
CREATE INDEX idx_artifacts_sha ON artifacts (app_id, sha256);

-- +goose Down
DROP TABLE IF EXISTS artifacts;
