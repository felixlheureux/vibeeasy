-- +goose Up
ALTER TABLE artifacts DROP CONSTRAINT IF EXISTS uq_artifacts_workspace_sha;
ALTER TABLE artifacts ADD CONSTRAINT uq_artifacts_workspace_app_sha UNIQUE (workspace_id, app_id, sha256);

-- +goose Down
ALTER TABLE artifacts DROP CONSTRAINT IF EXISTS uq_artifacts_workspace_app_sha;
ALTER TABLE artifacts ADD CONSTRAINT uq_artifacts_workspace_sha UNIQUE (workspace_id, sha256);
