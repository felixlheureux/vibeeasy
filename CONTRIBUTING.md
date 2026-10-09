# Contributing to VibeEasy Platform

VibeEasy is an agent-first application platform built as a TypeScript/Cloudflare monorepo. Contributors and coding agents must work from the current repository contract, not from historical migration material.

## Start here

Before editing:

1. Read [`AGENTS.md`](AGENTS.md).
2. Read the [`documentation contract`](docs/README.md).
3. If working from the execution queue, read exactly one scoped task from [`tasks/`](tasks/README.md).
4. Read the relevant active domain document.
5. Inspect the current implementation and tests before changing anything.

Historical files under `docs/archive/` or `dicussions/` are context only. They are not implementation contracts.

## Core engineering rules

- **One authoritative implementation path.** REST and MCP adapters call shared application services rather than reimplementing business rules.
- **Explicit architecture boundaries.** `apps/platform` owns the control plane; `apps/dispatch` only routes production traffic; PostgreSQL owns durable VibeEasy state; GitHub owns durable customer source; Sandbox compute is disposable.
- **No speculative abstraction.** Do not add generic repositories, provider frameworks, DI containers, microservices, or infrastructure solely for future possibilities.
- **Provider calls stay outside database transactions.** Persist intent, call the provider, then persist the result/recovery state.
- **Retry behavior must be intentional.** Do not claim idempotency or exactly-once behavior where unknown outcomes are possible.
- **Security boundaries fail closed.** Customer code is untrusted and must never receive platform secrets, auth cookies, provider credentials, or unrelated repository access.

The complete rules live in [`AGENTS.md`](AGENTS.md).

## Current repository ownership

```text
apps/auth           Better Auth identity/session/OAuth authorization server
apps/platform       REST + MCP control plane and headless IDE
apps/preview        development preview ingress
apps/dispatch       production hostname → Workers for Platforms routing
packages/db         PostgreSQL / Drizzle schema and migrations
packages/contracts   shared public-ID and production naming primitives
templates/          retained App, Basic, Website and Game source
infra               OpenTofu long-lived platform infrastructure
docs                active architecture and operational docs
tasks               scoped unfinished work queue
discussions         historical/design context; non-authoritative
```

## Documentation drift is a correctness issue

Before editing, classify documentation impact using [`docs/README.md`](docs/README.md).

If a code/config change invalidates an active document, update that document in the **same change**. Do not leave "update docs later" cleanup.

Completion reports should explicitly say either:

```text
Docs impact: updated docs/architecture.md because preview routing changed.
```

or:

```text
Docs impact: none — internal refactor only; no architecture, setup, infrastructure ownership, public contract, or starter convention changed.
```

`corepack pnpm docs:check` verifies required active docs and local Markdown links. It cannot detect all semantic drift, so the ownership map and completion report remain required.

## Testing and verification

Use the pinned toolchain:

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm check
corepack pnpm --filter vibeeasy-starter build
```

Tests that exercise PostgreSQL-backed code use an ephemeral PostgreSQL 18 Testcontainer and the committed migrations. Keep Docker running for `corepack pnpm check`; no test database URL is needed. Pure local platform tests can run with `corepack pnpm --filter @vibeeasy/platform test:unit`.

When changing infrastructure, also run non-mutating OpenTofu formatting/validation. Ordinary CI and tests must never run `tofu apply`.

When changing Cloudflare provider/Sandbox behavior, distinguish local/unit evidence from real cloud acceptance. A successful bundle or dry-run is not a deployed-cloud success.

## Pull request / task completion checklist

- Read `AGENTS.md` and the relevant active docs.
- Preserved unrelated work.
- Reused the authoritative implementation path.
- Added or updated tests for changed behavior.
- Ran narrow checks first, then `corepack pnpm check`.
- Updated active docs in the same change when required.
- Reported exactly what passed, failed, or was skipped.
- Did not weaken tests or replace real provider paths with mocks merely to claim success.
