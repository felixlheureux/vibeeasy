-- +goose Up
CREATE TABLE operations (
    id UUID PRIMARY KEY,
    type VARCHAR(100) NOT NULL,
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    app_id UUID NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
    environment_id UUID NOT NULL REFERENCES environments(id) ON DELETE CASCADE,
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    current_phase VARCHAR(100) NOT NULL DEFAULT 'initialized',
    idempotency_key VARCHAR(255),
    requested_by VARCHAR(100) NOT NULL,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    waiting_reason VARCHAR(255),
    error_code VARCHAR(100),
    error_message TEXT,
    workflow_version INT NOT NULL DEFAULT 1,
    cancellation_requested BOOLEAN NOT NULL DEFAULT FALSE,
    attempt INT NOT NULL DEFAULT 0,
    max_attempts INT NOT NULL DEFAULT 5,
    next_run_at TIMESTAMPTZ,
    lease_owner VARCHAR(100),
    lease_expires_at TIMESTAMPTZ,
    lease_generation INT NOT NULL DEFAULT 0,
    input JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX idx_operations_env_active ON operations (environment_id)
WHERE status IN ('pending', 'running', 'waiting');

CREATE TABLE operation_steps (
    id UUID PRIMARY KEY,
    operation_id UUID NOT NULL REFERENCES operations(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    attempt INT NOT NULL DEFAULT 0,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    heartbeat_at TIMESTAMPTZ,
    error_code VARCHAR(100),
    input JSONB,
    output JSONB,
    CONSTRAINT uq_operation_steps_op_name UNIQUE (operation_id, name)
);

-- +goose Down
DROP TABLE IF EXISTS operation_steps;
DROP TABLE IF EXISTS operations;
