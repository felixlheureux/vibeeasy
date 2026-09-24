# Task 40 — Architecture Enforcement and Boundary Hardening

**Priority:** P0

## Goal

Make VibeEasy's important architecture, security, and agent-interface invariants difficult to violate accidentally as the codebase grows.

This is a targeted structural hardening pass, not a rewrite or Clean Architecture migration.

Task 46 and Task 38 must already be complete. The architecture to enforce includes the dedicated auth Worker:

```text
auth Worker     → human identity/session + OAuth authorization server
platform Worker → MCP protected resource + REST + product domains
```

The goal is to harden boundaries **inside and between** those roles without turning the system into a service framework.

## Why now / dependency

Task 38 establishes canonical public schemas, bounded current reads, and the first public contract inventory. Task 46 establishes deployment/auth ownership. Task 40 converts important remaining conventions into enforceable code/module/test boundaries before browser, code intelligence, D1, deployment orchestration, and maintenance expand the surface.

## Required context

Read:

```text
- AGENTS.md
- docs/code-architecture.md
- docs/agent-interface.md
- docs/testing.md
- tasks/46-separate-auth-worker.md + completion report
- completed Task 38 implementation/tests
- current auth/platform module graph
```

## Current implementation / starting map

Inspect the post-Task-46 tree, expected around:

```text
- apps/auth/**
- apps/platform/src/apps/service.ts
- apps/platform/src/apps/http.ts
- apps/platform/src/apps/mcp.ts
- neutral principal/identity boundary created or retained by Task 46
- apps/platform/src/ide/**
- apps/platform/src/deployments/**
- apps/platform/src/mcp/**
- apps/platform/src/errors.ts
- packages/protocol/src/ids.ts
- packages/protocol/src/errors.ts
- Task-38 tool/schema/contract inventory tests
```

Do not assume `apps/platform/src/auth/**` should exist. If Task 46 moved all authorization-server code to `apps/auth`, preserve that ownership.

## Locked decisions / invariants

```text
- auth Worker owns Better Auth/OAuth authorization-server behavior.
- platform Worker owns product/resource-server behavior.
- no platform domain may import the auth Worker implementation to validate business authorization.
- platform consumes only the narrow identity/principal/resource-server contract established by Task 46.
- authentication identity is not product authorization.
- keep the modular TypeScript product architecture and vertical domain ownership.
- REST/MCP remain thin adapters over application services.
- direct Drizzle queries inside application services remain allowed where appropriate.
- provider behavior is abstracted through consuming-domain ports only when it is a real volatile/security boundary.
- public DTOs are not internal authorized/provider state.
- application services normalize provider/runtime results before transports see them.
- principal contains identity/permissions, not mutable current-project state.
- Task 38 canonical public schemas remain the public source of truth.
- no generic DI container/provider framework/repository layer/CQRS/event bus.
```

## Key couplings to remove

Inspect whether these or their post-Task-46 equivalents remain:

```text
- public AppResource reused as internal authorization state
- Actor/Principal type owned by Apps instead of a neutral platform boundary
- services receiving the entire Worker Env instead of narrow capabilities
- transports stripping provider/runtime fields that application services should normalize
- interchangeable raw string IDs after parsing
- MCP registrations missing truthful effect/retry/output metadata
- canonical errors unable to carry typed safe recovery details
- module-dependency direction documented but unenforced
```

## Implementation decisions still open

```text
- exact Principal/AuthorizedApp naming
- exact narrow capability interfaces
- exact branded-ID utility
- exact typed MCP tool-definition registry/helper
- exact lightweight architecture-check implementation
```

Choose the smallest mechanism that makes violations difficult.

## Scope

This task includes:

```text
- neutral platform Principal/identity contract that consumes Task 46 auth/resource verification output
- separation of public DTOs from internal authorized state
- narrow provider/runtime capability injection
- service-owned result sanitization
- useful typed/branded IDs
- typed safe error details
- truthful consequence/retry-aware tool definition infrastructure
- architecture import/dependency checks
- normalized checked public contract manifest extension
```

### Expected to change

```text
- apps/platform/src/apps/**
- neutral platform identity/principal boundary
- apps/platform/src/ide/**
- apps/platform/src/deployments/**
- apps/platform/src/mcp/**
- apps/platform/src/errors.ts
- packages/protocol/src/ids.ts
- packages/protocol/src/errors.ts
- architecture/contract tests
```

### May change if required

```text
- apps/auth/** only to expose/consume a narrow already-approved Task 46 identity/auth contract; not to create product-domain coupling
```

### Do not change in this task

```text
- auth/platform deployment ownership
- OAuth product semantics
- beta admission/personal workspace
- project lifecycle semantics
- browser/code/deployment product features
- generic application framework
```

# Implementation playbook

## Milestone 1 — Neutral principal boundary

### Deliverable

Platform transports receive a narrow trustworthy principal/claims object from Task 46's authentication/resource-server boundary, and product domains depend on that neutral type rather than Apps or Better Auth implementation types.

### Implementation direction

```text
1. Move/define Principal in a neutral platform module.
2. Keep auth-library-specific token/session types at the Task 46 boundary.
3. Product services consume Principal + explicit resource IDs.
4. Do not put current app/workspace selection into Principal.
```

### Validate before continuing

Architecture/import tests must prove platform domains do not import `apps/auth` implementation or Better Auth server modules.

## Milestone 2 — Separate public resources from internal authorized state

### Deliverable

Internal services no longer parse/extract private authorization data from public DTOs.

Create the smallest internal representations/capabilities needed for authorized app/workspace/deployment operations.

Public results remain canonical Task-38 protocol DTOs and omit internal workspace/provider IDs where the public contract says so.

## Milestone 3 — Narrow broad Env/provider access

### Deliverable

Services receive narrow capabilities rather than arbitrary Worker `Env` when justified.

Use the existing deployment-port style as the model. Examples may include coordinator access, preview URL issuance, GitHub repository capability, runtime operations, etc.

Do not create a generic provider container.

## Milestone 4 — Move provider-result sanitization into services

### Deliverable

Application-service results are already safe/product-shaped before REST/MCP adapters receive them.

Provider/runtime fields such as process/container/provider IDs must not rely on every transport remembering to strip them.

## Milestone 5 — Typed IDs + safe typed error details

### Deliverable

Useful public/internal IDs are harder to interchange accidentally, and canonical errors may expose only explicitly safe structured recovery details.

Do not add brands for every string mechanically; prioritize IDs crossing important domain/provider boundaries.

## Milestone 6 — Typed MCP tool/effect registry

### Deliverable

Tool registration has one checked definition path for:

```text
input/output schemas
consequence/effect class
retry guidance
bounded-result metadata where relevant
safe descriptions/hints
```

Task 39 and later tasks reuse this instead of inventing parallel registration patterns.

## Milestone 7 — Architecture enforcement

### Deliverable

Lightweight deterministic checks enforce important import/dependency rules, including:

```text
- platform product domains cannot import apps/auth implementation
- public protocol cannot import platform/internal/provider modules
- transports do not become provider/business logic owners
- designated provider/runtime modules do not leak into public schema packages
- normalized public contract manifest remains checked
```

Use a small script/test or existing tooling. Do not add a heavy architecture framework.

# Cross-cutting implementation rules

```text
- Task 46 service separation is structural, not documentation-only
- application service owns semantics; transport owns protocol adaptation
- provider/internal IDs stay server-side
- no raw broad Env in services where a narrow capability is practical
- no auth-library implementation types in product domains
- no generic framework/package
```

# Failure / recovery cases to implement

```text
- invalid/missing principal rejected before product action
- wrong app/workspace ownership rejected by domain service
- provider result containing extra internal IDs still produces safe product result
- typed error details omit unsafe internals
- architecture check catches forbidden auth/platform dependency
- tool registry catches missing effect/retry/output metadata
```

# Tests

Required focused coverage:

```text
- neutral principal boundary
- public/internal app resource separation
- provider-result normalization
- typed ID misuse where compile/runtime tests are practical
- safe typed error details
- tool/effect registry
- auth/platform architecture import checks
- normalized contract manifest
```

Follow `docs/testing.md`.

# Verification ladder

```bash
# focused architecture/service/tool tests
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

If auth contract files are touched, run the corresponding auth package checks too.

# Documentation impact

Update `docs/code-architecture.md` for durable enforced boundaries and `docs/agent-interface.md` for tool/error metadata infrastructure. Update `docs/architecture.md` only if the implemented service boundary changes beyond Task 46.

# Acceptance criteria

- [x] platform product domains depend on a neutral Principal, not Better Auth server/app implementation types;
- [x] auth Worker remains the only authorization-server owner;
- [x] public DTOs are not reused as internal authorized/provider state;
- [x] services consume narrow capabilities where justified instead of broad Env;
- [x] application services normalize provider/runtime results before transports;
- [x] useful IDs are typed/branded across important boundaries;
- [x] canonical errors support only typed safe public recovery details;
- [x] MCP tool registry carries checked output/effect/retry metadata;
- [x] architecture import/dependency checks catch Task 46 boundary regressions;
- [x] normalized public contract manifest remains checked;
- [x] focused validation is green;
- [x] `corepack pnpm check` is green;
- [x] docs impact is handled;
- [x] no unrelated framework/refactor work is included.

# Stop condition

Stop when the targeted boundaries are structurally enforced. Do not expand into future domain/product work.

# Non-goals

```text
- No unified auth+platform Worker.
- No Clean Architecture rewrite.
- No DI container/repository/CQRS/event bus framework.
- No beta product feature implementation owned by later tasks.
```

# Completion report

Report exactly:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```