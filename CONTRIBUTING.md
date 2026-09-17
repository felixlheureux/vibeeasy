# Contributing to VibeEasy Platform

Thank you for contributing to VibeEasy.

This project enforces strict engineering invariants to maintain a clean, machine-operable, and human-maintainable architecture. Before making contributions, please review [`AGENTS.md`](AGENTS.md) and the guidelines below.

---

## 1. Architectural Philosophy

### Single Source of Truth
- **One concept, one authoritative implementation**: Avoid having multiple implementations that must stay synchronized.
- **Shared services across adapters**: HTTP handlers (`internal/platform/http`) and MCP tools (`internal/mcp`) must call the exact same application domain services (`internal/bootstrap/bootstrap.go`).
- **No speculative DRY**: Do not invent generic repository frameworks, generic workflow DSLs, or utility dumping grounds. Prefer small domain-owned helpers and explicit functions.

### Agent-First, Human-Maintainable
The platform is built for AI coding agents as principal actors, but the codebase must remain understandable, concise, and reviewable by a human engineer.

---

## 2. Code Organization & Standards

1. **Vertical Slices**: Business logic belongs in domain slices (`internal/apps`, `internal/deployments`, `internal/artifacts`, etc.), not arbitrary layered folders like `services/` or `controllers/`.
2. **Constructor Injection**: All dependencies must be explicitly passed into constructor functions (`NewService(...)`). Avoid package globals and runtime DI containers.
3. **Application Errors**: Domain code returns typed `apperror.Error` values (`APP_NOT_FOUND`, `VALIDATION_FAILED`, etc.). Never return Echo HTTP errors or leak raw PostgreSQL/Cloudflare error structures from domain services.
4. **Canonical Resource IDs**: Always use prefixed UUIDv7 identifiers from `internal/platform/id` (`app_...`, `op_...`, `req_...`). Never create ad-hoc ID generators.

---

## 3. Testing Requirements

- **Real PostgreSQL 18**: Persistence and API integration tests must use Testcontainers for Go. Never mock the database or substitute SQLite in control-plane tests.
- **Fast Snapshot & Template Database Cloning**: Integration suites boot a single container, apply Goose migrations to `vibeeasy_template`, and fast-clone per test with `CREATE DATABASE ... TEMPLATE vibeeasy_template`.
- **Drain Protocol**: Tests must invoke `app.Drain()` to stop HTTP listeners, cancel worker contexts, and join background goroutines before database teardown.
- **Realistic Critical-Path Tests**: We favor realistic end-to-end integration tests over duplicated unit tests mocking every intermediate layer.

---

## 4. Verification Checklist Before Opening a PR

Ensure all local checks pass:

```bash
# 1. Format code
go fmt ./...

# 2. Run full test suite (unit, integration, acceptance)
make test

# 3. Verify resiliency of tests
go test -count=5 -timeout 120s ./tests/acceptance/...

# 4. Approximates CI checks
make check
```
