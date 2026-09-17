-- +goose Up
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
