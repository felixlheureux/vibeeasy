-- +goose Up
CREATE TABLE dev_queue_messages (
    id UUID PRIMARY KEY,
    queue_name VARCHAR(100) NOT NULL,
    payload JSONB NOT NULL,
    available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    claimed_by VARCHAR(100),
    claim_expires_at TIMESTAMPTZ,
    attempts INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    acknowledged_at TIMESTAMPTZ
);

CREATE INDEX idx_dev_queue_available ON dev_queue_messages (queue_name, available_at)
WHERE acknowledged_at IS NULL;

CREATE TABLE scheduled_tasks (
    id UUID PRIMARY KEY,
    task_type VARCHAR(100) NOT NULL,
    payload JSONB NOT NULL,
    run_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    attempts INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_scheduled_tasks_due ON scheduled_tasks (run_at)
WHERE status = 'pending';

-- +goose Down
DROP TABLE IF EXISTS scheduled_tasks;
DROP TABLE IF EXISTS dev_queue_messages;
