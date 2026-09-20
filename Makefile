.PHONY: all setup test test-cloud test-cloud-recovery test-cloud-full check migrate migration db-start db-stop db-reset build clean help

SHELL := /bin/bash
DOCKER_COMPOSE := docker compose -f docker/docker-compose.yml

all: build

help:
	@echo "VibeEasy Platform Build & Dev Commands"
	@echo ""
	@echo "  make setup            Validate prerequisites, init .env, install deps, start DB, run migrations"
	@echo "  make build            Build all 4 binaries (api, worker, mcp, migrate)"
	@echo "  make test             Run test suite with race detector"
	@echo "  make test-cloud       Run the golden real-cloud development loop"
	@echo "  make test-cloud-recovery Run destructive real-cloud recovery invariants"
	@echo "  make test-cloud-full  Run every real-cloud E2E (pre-merge/nightly)"
	@echo "  make check            Run linter (golangci-lint/go vet) and test suite"
	@echo "  make db-start         Start PostgreSQL container in background"
	@echo "  make db-stop          Stop PostgreSQL container"
	@echo "  make db-reset         Drop and recreate local development database"
	@echo "  make migrate          Run pending database migrations"
	@echo "  make migration NAME=x Create a new migration file"
	@echo "  make clean            Clean build artifacts and temporary files"
	@echo ""

setup:
	@echo "==> Verifying toolchain prerequisites..."
	@which go >/dev/null || (echo "ERROR: 'go' is not installed" && exit 1)
	@which docker >/dev/null || (echo "ERROR: 'docker' is not installed" && exit 1)
	@if [ ! -f .env ]; then \
		echo "==> Creating .env from .env.example..."; \
		cp .env.example .env; \
	fi
	@echo "==> Downloading Go dependencies..."
	@go mod download
	@echo "==> Starting local PostgreSQL..."
	@$(DOCKER_COMPOSE) up -d postgres
	@echo "==> Waiting for PostgreSQL to be healthy..."
	@until $(DOCKER_COMPOSE) exec -T postgres pg_isready -U postgres -d vibeeasy_dev >/dev/null 2>&1; do \
		sleep 1; \
	done
	@echo "==> Applying database migrations..."
	@go run ./cmd/migrate up
	@echo "==> Seeding baseline development data..."
	@go run ./cmd/migrate seed
	@echo "==> Setup completed successfully."

build:
	@mkdir -p bin
	@echo "==> Building executables into bin/..."
	@go build -o bin/api ./cmd/api
	@go build -o bin/worker ./cmd/worker
	@go build -o bin/mcp ./cmd/mcp
	@go build -o bin/migrate ./cmd/migrate
	@echo "==> Build complete."

test:
	@echo "==> Running test suite..."
	@go test -v -race ./...

test-cloud:
	@echo "==> Running golden real-cloud development loop..."
	@VIBEEASY_CLOUD_TESTS=true go test -v -count=1 -timeout=10m ./tests/e2e/cloudflare/... -run '^TestE2E_SandboxDevelopmentLoop$$'

test-cloud-recovery:
	@echo "==> Running destructive real-cloud recovery invariants..."
	@VIBEEASY_CLOUD_TESTS=true go test -v -count=1 -timeout=10m ./tests/e2e/cloudflare/... -run '^TestE2E_SandboxUncheckpointedChangesAreEphemeral$$'

test-cloud-full:
	@echo "==> Running every real-cloud E2E..."
	@VIBEEASY_CLOUD_TESTS=true go test -v -p=1 -count=1 -timeout=15m ./tests/e2e/cloudflare/... -run '^TestE2E_'

check:
	@echo "==> Checking sandbox bridge package..."
	@(cd packages/sandbox-bridge && pnpm check)
	@echo "==> Running static analysis..."
	@go vet ./...
	@if which golangci-lint >/dev/null 2>&1; then \
		golangci-lint run ./...; \
	fi
	@echo "==> Running test suite..."
	@go test -v -race ./...

db-start:
	@$(DOCKER_COMPOSE) up -d postgres

db-stop:
	@$(DOCKER_COMPOSE) stop postgres

db-reset:
	@set -e; \
	ENV="$${ENVIRONMENT:-$$(grep -E '^ENVIRONMENT=' .env 2>/dev/null | cut -d '=' -f2)}"; \
	ENV="$${ENV:-development}"; \
	if [ "$$ENV" != "development" ]; then \
		echo "ERROR: db-reset is strictly blocked when ENVIRONMENT is not 'development' (current: $$ENV)"; \
		exit 1; \
	fi; \
	echo "==> Resetting development database..."; \
	$(DOCKER_COMPOSE) exec -T postgres psql -U postgres -c "DROP DATABASE IF EXISTS vibeeasy_dev;"; \
	$(DOCKER_COMPOSE) exec -T postgres psql -U postgres -c "CREATE DATABASE vibeeasy_dev;"; \
	echo "==> Reapplying migrations..."; \
	go run ./cmd/migrate up; \
	echo "==> Seeding development data..."; \
	go run ./cmd/migrate seed; \
	echo "==> Database reset complete."

migrate:
	@go run ./cmd/migrate up

migration:
	@if [ -z "$(NAME)" ]; then \
		echo "Usage: make migration NAME=your_migration_name"; \
		exit 1; \
	fi
	@go run ./cmd/migrate create $(NAME) sql

clean:
	@rm -rf bin/ tmp/ *.out

openapi-gen:
	@echo "==> Generating OpenAPI models..."
	@go run github.com/oapi-codegen/oapi-codegen/v2/cmd/oapi-codegen@v2.4.1 --config=api/oapi-codegen.cfg.yaml api/openapi.yaml
	@echo "==> OpenAPI generation complete."

openapi-check: openapi-gen
	@git diff --exit-code api/openapi.gen.go || (echo "ERROR: Generated OpenAPI code is out of date with api/openapi.yaml. Run 'make openapi-gen'." && exit 1)
