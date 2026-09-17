-- +goose Up
CREATE TABLE apps (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_apps_workspace_slug UNIQUE (workspace_id, slug)
);

CREATE TABLE environments (
    id UUID PRIMARY KEY,
    app_id UUID NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
    name VARCHAR(50) NOT NULL,
    is_busy BOOLEAN NOT NULL DEFAULT FALSE,
    active_operation_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_environments_app_name UNIQUE (app_id, name)
);

-- +goose Down
DROP TABLE IF EXISTS environments;
DROP TABLE IF EXISTS apps;
