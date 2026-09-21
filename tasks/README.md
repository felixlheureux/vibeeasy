# VibeEasy Remaining Work

This folder is the execution queue for the remaining work identified after reviewing `main` at commit `ce4bf915a187b711b5c58e8fda225b4cca064827`.

## How to use these tasks

Take **one task at a time**. Do not combine tasks unless a human explicitly asks for it.

For every task:

1. Read `AGENTS.md` first.
2. Read the task file completely.
3. Inspect the current implementation before editing.
4. Preserve unrelated user work.
5. Run the narrow tests listed in the task first.
6. Run `corepack pnpm check` before considering the task complete unless the task explicitly says otherwise.
7. Report exactly what passed, failed, or was skipped.
8. Do not weaken tests or replace real production paths with mocks merely to make the task pass.

## Order

1. [`01-restore-green-ci.md`](01-restore-green-ci.md)
2. [`02-finish-preview-origin.md`](02-finish-preview-origin.md)
3. [`03-github-repository-id-hardening.md`](03-github-repository-id-hardening.md)
4. [`04-deployment-schema-redesign.md`](04-deployment-schema-redesign.md)
5. [`05-canonical-public-ids.md`](05-canonical-public-ids.md)
6. [`06-app-coordinator-durable-object.md`](06-app-coordinator-durable-object.md)
7. [`07-integrate-sandbox-serialization.md`](07-integrate-sandbox-serialization.md)
8. [`08-rest-headless-ide-surface.md`](08-rest-headless-ide-surface.md)
9. [`09-mcp-headless-ide-surface.md`](09-mcp-headless-ide-surface.md)
10. [`10-docs-and-iac-ci.md`](10-docs-and-iac-ci.md)
11. [`11-mcp-oauth-pages.md`](11-mcp-oauth-pages.md)
12. [`12-real-cloud-golden-e2e.md`](12-real-cloud-golden-e2e.md)
13. [`13-standardize-worker-dev-vars.md`](13-standardize-worker-dev-vars.md) — local/deployed Worker secret configuration cleanup; can be done after Task 02 and before real cloud/deployment work.

## Current state

The interrupted migration already landed most cold-workspace hydration work and part of the dedicated preview-origin work. The current `main` commit is not green: CI fails during TypeScript compilation in `apps/platform/test/preview-security.test.ts`.

Do not restart Phase 1 from scratch. Preserve the hydration work that already exists.
