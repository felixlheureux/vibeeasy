# Backend Engineering Contract & Guidelines

This document details the software engineering guidelines for backend development in `vibeeasy/platform`.

---

## 1. Human Maintainability & Single Source of Truth

Agent-first development must never become human-hostile. The codebase optimizes for:
- One obvious implementation path.
- One source of truth.
- Small local reasoning surface.
- Minimal behavioral duplication.
- Predictable naming and straightforward tests.

### The Authoritative Rule
> A concept should have one authoritative implementation and many callers, not many implementations that must stay synchronized.

This rule applies especially to:
- Business logic and authorization rules.
- Public identifier prefixes (`platform/id`).
- Error codes and status mapping (`apperror`).
- Service instantiation and routing (`internal/bootstrap`).
- Provider capability abstractions.

### Avoid Speculative DRY
Do not create generic mapper frameworks, generic repository layers, generic cloud abstractions, or "utils" dumping grounds just to eliminate a few lines of superficial repetition. Prefer:
- Domain-owned helpers.
- Narrow, capability-oriented interfaces.
- Canonical registries.
- Explicit functions and single service methods.

---

## 2. Package Organization & Constructor Injection

### Vertical Domain Slices
All business features reside in domain packages under `internal/`:
- `internal/apps/`
- `internal/source/`
- `internal/builds/`
- `internal/artifacts/`
- `internal/deployments/`
- `internal/operations/`
- `internal/audit/`

Do not create horizontal global folders like `controllers/`, `services/`, `repositories/`, or `models/`. Each slice owns its queries, state transitions, and business invariants.

### Explicit Constructor Injection
Dependencies must be passed explicitly into constructor functions. Never use package globals, hidden singletons, or runtime dependency injection containers:

```go
type Service struct {
    db       *bun.DB
    storage  Storage
    clock    clock.Clock
}

func NewService(db *bun.DB, storage Storage, clock clock.Clock) *Service {
    return &Service{
        db:      db,
        storage: storage,
        clock:   clock,
    }
}
```

---

## 3. Centralized Bootstrap (`internal/bootstrap`)

To prevent divergence between test and production environments, all service construction and route registration lives in `internal/bootstrap`:
- `bootstrap.NewServices(db, storage, clk)`: Instantiates all domain application services.
- `bootstrap.NewAPIServer(services, cfg)`: Configures Echo v5 router, middleware, and registers all HTTP endpoints.
- `bootstrap.NewWorkerEngine(cfg)`: Configures the background worker runtime and registers all workflow handlers.
- `bootstrap.NewMCPServer(db, services, cf, actor)`: Configures the MCP server and registers all agent tools.

Entrypoints (`cmd/api`, `cmd/worker`, `cmd/mcp`) and test harnesses (`internal/testapp`) share these exact constructor functions.

---

## 4. Capability Interfaces Over Cloud Abstractions

Introduce interfaces only at meaningful capability boundaries owned by the consuming domain:
```go
// Good: Narrow capability interface owned by deployments slice
type CloudflareClient interface {
    EnsureDatabase(ctx context.Context, appID uuid.UUID, envName string) (string, error)
    ApplyMigrations(ctx context.Context, dbID string, artID string, migrations []Migration) error
    DeployWorker(ctx context.Context, req DeployWorkerRequest) (DeployWorkerResult, error)
}
```
Do not build a universal "lowest-common-denominator" multi-cloud interface. Keep provider details inside provider adapters (`internal/providers/*`).
