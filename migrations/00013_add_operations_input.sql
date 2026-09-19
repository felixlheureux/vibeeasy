-- +goose Up
ALTER TABLE operations
ADD COLUMN input JSONB NOT NULL DEFAULT '{}'::jsonb;

-- +goose Down
ALTER TABLE operations
DROP COLUMN input;
