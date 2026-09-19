-- +goose Up
CREATE TABLE IF NOT EXISTS previews (
    id UUID PRIMARY KEY,
    app_id UUID NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
    source_workspace_id UUID NOT NULL REFERENCES source_workspaces(id) ON DELETE CASCADE,
    desired_revision_id UUID REFERENCES source_revisions(id) ON DELETE SET NULL,
    current_revision_id UUID REFERENCES source_revisions(id) ON DELETE SET NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'starting',
    url VARCHAR(255),
    last_error_code VARCHAR(64),
    access_policy VARCHAR(32) NOT NULL DEFAULT 'private',
    sync_generation BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_activity_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ,
    CONSTRAINT previews_app_id_key UNIQUE (app_id),
    CONSTRAINT chk_previews_status CHECK (status IN ('starting', 'ready', 'syncing', 'error', 'stopping', 'stopped')),
    CONSTRAINT chk_previews_access_policy CHECK (access_policy IN ('private', 'shareable', 'public'))
);

CREATE INDEX idx_previews_source_workspace_id ON previews(source_workspace_id);

-- +goose Down
DROP TABLE IF EXISTS previews CASCADE;
