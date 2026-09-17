-- +goose Up
CREATE TABLE deployments (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    app_id UUID NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
    environment_id UUID NOT NULL REFERENCES environments(id) ON DELETE CASCADE,
    artifact_id UUID NOT NULL REFERENCES artifacts(id),
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    url VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deployed_at TIMESTAMPTZ
);

-- +goose Down
DROP TABLE deployments;
