-- +goose Up
CREATE TABLE repositories (
    id UUID PRIMARY KEY,
    app_id UUID NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL DEFAULT 'github',
    provider_repository_id VARCHAR(255) NOT NULL,
    default_branch VARCHAR(100) NOT NULL DEFAULT 'main',
    development_branch VARCHAR(100) NOT NULL DEFAULT 'vibeeasy/dev',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_repositories_app_id UNIQUE (app_id)
);

-- +goose Down
DROP TABLE IF EXISTS repositories;
