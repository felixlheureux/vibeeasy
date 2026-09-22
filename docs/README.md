# Documentation contract

This is the **start-here index for coding agents** working in `vibeeasy/platform`.

The repository intentionally keeps the authoritative documentation set small. Active docs describe what is true now. Historical design notes explain how decisions were reached. Tasks describe work that is not finished yet.

## 90-second agent boot sequence

Before changing code:

1. Read [`../AGENTS.md`](../AGENTS.md) — engineering contract and hard architecture rules.
2. Read this file — documentation map and drift rules.
3. If the work came from the queue, read exactly one file from [`../tasks/`](../tasks/README.md).
4. Read the relevant active domain document below.
5. Inspect the current implementation and tests before editing.

Do **not** start by reading migration logs or design discussions. They are context, not current truth.

## Authoritative active docs

| Document | Owns |
| --- | --- |
| [`../AGENTS.md`](../AGENTS.md) | Engineering rules, architecture invariants, security/testing/change discipline |
| [`architecture.md`](architecture.md) | Runtime boundaries, transport/domain adapters, source model, Sandbox/production model, public architecture contracts |
| [`local-development.md`](local-development.md) | Developer setup, local commands, local Worker/database configuration |
| [`platform-infrastructure.md`](platform-infrastructure.md) | OpenTofu vs runtime API ownership, long-lived platform infrastructure |
| [`app-standard.md`](app-standard.md) | Customer application shape actually supported by `templates/starter` |
| [`../tasks/README.md`](../tasks/README.md) | Current execution queue and unfinished work |
| [`../README.md`](../README.md) | Human-facing repository overview and quick start |

`templates/starter` is the executable source of truth for the customer app template. `packages/db` migrations are the executable source of truth for the database schema. Tests are evidence for implemented behavior.

If active documentation and code disagree, treat that as **documentation drift**, not permission to pick whichever version is convenient. Determine the intended contract from the current task + `AGENTS.md`, then reconcile code, tests, and docs in the same change.

## Non-authoritative material

These are useful for history only:

```text
dicussions/
docs/rebuild-progress.md
docs/unified-platform-worker.md
```

They may contain superseded Go, Sandbox Bridge, migration, or intermediate architecture details. Do not implement behavior from them unless a current task or active document explicitly revives that decision.

Task 10 archives the remaining historical files under `docs/archive/`.

## Documentation ownership map

Use this table during every change. It does **not** mean every edit requires a docs edit; it tells you which document owns the contract if your change alters it.

| Code/config area changed | Re-check/update when behavior changes |
| --- | --- |
| `apps/platform/src/index.ts`, `apps/platform/src/http/**` | `architecture.md` when top-level host routing, API composition, request middleware, or transport/domain boundaries change; keep `index.ts` limited to Worker exports/composition/host routing |
| `apps/platform/src/apps/http.ts`, `apps/platform/src/apps/mcp.ts`, `apps/platform/src/ide/http.ts`, `apps/platform/src/ide/mcp.ts`, `apps/platform/src/mcp/**` | `architecture.md` when REST/MCP surface, scopes, result mapping, retry semantics, or adapter ownership changes |
| `apps/platform/src/ide/**`, `apps/platform/src/sandbox/**` | `architecture.md` when workspace behavior or the IDE/runtime boundary changes; `local-development.md` when host/config/setup changes |
| `apps/platform/src/sandbox/preview-app.ts`, `apps/platform/src/sandbox/proxy.ts` | `architecture.md` for preview routing/trust-boundary changes; `local-development.md` for preview host/config/setup changes |
| `apps/platform/src/auth/**` | `architecture.md` when auth/OAuth trust boundaries change; `local-development.md` for setup/config changes |
| `apps/platform/src/deployments/**` | `architecture.md` when exact-source deployment semantics, activation, provider/build boundaries, or recovery behavior changes |
| `apps/platform/wrangler*.jsonc`, `apps/platform/src/env.ts`, Worker scripts | `local-development.md`; `platform-infrastructure.md` when deployed bindings/ownership change |
| `apps/dispatch/**` | `architecture.md`; `platform-infrastructure.md` when namespace/domain/binding requirements change |
| `packages/protocol/**` | `architecture.md` when public IDs, host routing, shared errors, or transport-neutral external contracts change |
| `packages/db/src/schema/**`, `packages/db/migrations/**` | `architecture.md` only when durable ownership or a platform invariant changes; migrations themselves remain schema truth |
| `templates/starter/**` | **Always re-check `app-standard.md`** when dependencies, directory shape, runtime bindings, scripts, or supported app conventions change |
| `infra/**` | `platform-infrastructure.md`; `local-development.md` if developer setup/validation changes |
| root/package scripts, Docker/local tooling, CI commands | `local-development.md` when the documented developer workflow changes |
| any security/trust-boundary change | `architecture.md` and the relevant operational doc |

## Documentation impact protocol

Every agent change must classify its documentation impact before editing:

```text
Docs impact: none
```

or:

```text
Docs impact: architecture.md + local-development.md
```

A docs update belongs in the **same commit/change** as the behavior that invalidates it. Do not leave "update docs later" as cleanup.

At completion, report one of:

```text
Docs impact: updated docs/architecture.md because preview routing changed.
```

or:

```text
Docs impact: none — internal refactor only; no public contract, architecture, setup, infrastructure ownership, or starter convention changed.
```

If you cannot explain why docs are unaffected, re-check the ownership table.

## Keep docs durable, not verbose

Prefer documenting:

```text
why a boundary exists
who owns state
public/runtime invariants
security boundaries
supported workflows
required configuration
failure/recovery semantics
```

Avoid copying volatile implementation details that code already expresses better, such as every function name, every table column, or phase-by-phase progress.

Temporal information belongs in the task queue or CI results, not in architecture docs.

## Automated checks

`corepack pnpm docs:check` validates the active documentation set and local Markdown links. `corepack pnpm check` includes this check.

Automation can catch broken references and stale active links to historical docs. It cannot determine whether a semantic code change should have updated architecture documentation; that remains part of the engineering contract and completion report above.
