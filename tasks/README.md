# VibeEasy Remaining Work

This folder is the execution queue for unfinished work. Take **one task at a time**. Do not combine tasks unless a human explicitly asks for it.

## Agent start sequence

For every task:

1. Read [`../AGENTS.md`](../AGENTS.md).
2. Read the [`documentation contract`](../docs/README.md).
3. Read the selected task file completely.
4. Inspect the current implementation and tests before editing; tasks describe desired outcomes, not permission to overwrite newer correct work.
5. Identify documentation impact using the ownership map in `docs/README.md`.
6. Run the narrow tests listed in the task first.
7. Run `corepack pnpm check` before considering the task complete unless the task explicitly says otherwise.
8. Report exactly what passed, failed, or was skipped.
9. Report `Docs impact: ...` explicitly.
10. Do not weaken tests or replace real production paths with mocks merely to make the task pass.

If a task contradicts current `AGENTS.md`, active docs, or code that has clearly moved forward, stop treating the task text as authoritative. Reconcile the intended outcome instead of reintroducing old architecture.

## P1 — Implement now: error + telemetry foundation

Complete these before returning to the normal product queue. They establish the contracts that all later Sandbox, REST, MCP, deployment, maintenance, SDK, and control-panel work should reuse rather than retrofit later.

Completed: [`15-structured-observability-context.md`](15-structured-observability-context.md).

Completed: [`14-canonical-error-contract.md`](14-canonical-error-contract.md).

Completed: [`01-restore-green-ci.md`](01-restore-green-ci.md).

Completed: [`02-finish-preview-origin.md`](02-finish-preview-origin.md).

## Normal execution queue

Task 03 is currently in progress. Do not interrupt or re-scope it for the toolchain migration.

Continue product implementation in this order unless a human explicitly reprioritizes it:

1. [`03-github-repository-id-hardening.md`](03-github-repository-id-hardening.md) — **in progress**
2. [`18-upgrade-node-pnpm-toolchain.md`](18-upgrade-node-pnpm-toolchain.md) — upgrade to current Node LTS and stable pnpm immediately after Task 03, while the project is still young
3. [`04-deployment-schema-redesign.md`](04-deployment-schema-redesign.md)
4. [`05-canonical-public-ids.md`](05-canonical-public-ids.md)
5. [`06-app-coordinator-durable-object.md`](06-app-coordinator-durable-object.md)
6. [`07-integrate-sandbox-serialization.md`](07-integrate-sandbox-serialization.md)
7. [`08-rest-headless-ide-surface.md`](08-rest-headless-ide-surface.md)
8. [`09-mcp-headless-ide-surface.md`](09-mcp-headless-ide-surface.md)
9. [`10-docs-and-iac-ci.md`](10-docs-and-iac-ci.md)
10. [`11-mcp-oauth-pages.md`](11-mcp-oauth-pages.md)
11. [`12-real-cloud-golden-e2e.md`](12-real-cloud-golden-e2e.md)
12. [`13-standardize-worker-dev-vars.md`](13-standardize-worker-dev-vars.md)

## P1 — Pre-beta observability completion

These remain release blockers, but should happen **after the major product flows they need to observe exist**. Do not interrupt core product implementation to wire vendor/export details too early.

1. [`16-sentry-and-otel-export.md`](16-sentry-and-otel-export.md) — wire Sentry/OTel, source maps, release metadata, and alerts once the critical flows are implemented/stable enough to instrument.
2. [`17-pre-beta-observability-validation.md`](17-pre-beta-observability-validation.md) — final integrated observability gate immediately before private beta.

## Live status policy

This queue, current CI results, and the code/tests are the live implementation-status sources. Do not duplicate phase percentages or "currently implemented" checklists into architecture docs; those become stale quickly.

When a task is completed, either remove/mark it complete in this queue in the same change or make the completion state unambiguous. Do not leave finished tasks looking pending indefinitely.

Historical migration notes belong under `docs/archive/` or `dicussions/`, not here.
