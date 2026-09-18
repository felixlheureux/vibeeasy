-- +goose Up
CREATE TABLE IF NOT EXISTS source_workspaces (
    id UUID PRIMARY KEY,
    app_id UUID NOT NULL UNIQUE REFERENCES apps(id) ON DELETE CASCADE,
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    head_revision_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS source_revisions (
    id UUID PRIMARY KEY,
    source_workspace_id UUID NOT NULL REFERENCES source_workspaces(id) ON DELETE CASCADE,
    parent_revision_id UUID REFERENCES source_revisions(id) ON DELETE SET NULL,
    content_hash VARCHAR(128) NOT NULL,
    storage_key VARCHAR(255) NOT NULL,
    message TEXT NOT NULL DEFAULT '',
    created_by VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE source_workspaces
    ADD CONSTRAINT fk_source_workspaces_head_revision
    FOREIGN KEY (head_revision_id) REFERENCES source_revisions(id)
    DEFERRABLE INITIALLY DEFERRED;

CREATE INDEX idx_source_workspaces_workspace_id ON source_workspaces(workspace_id);
CREATE INDEX idx_source_revisions_workspace_created ON source_revisions(source_workspace_id, created_at DESC);

-- +goose Down
DROP TABLE IF EXISTS source_revisions CASCADE;
DROP TABLE IF EXISTS source_workspaces CASCADE;
