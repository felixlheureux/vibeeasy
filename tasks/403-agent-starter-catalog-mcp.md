# Task 403 — Agent-Readable, Entitlement-Aware Project Starter Catalog

**Status:** P0 queued after 402; parent 401; successor 404.
## Task-size gate
One outcome: single read-only MCP catalog tool backed by the existing server catalog, ≤2 milestones and bounded schemas/tests. No Project creation, payment UI or new data store.

## A. Path and B. Reuse
`ProjectsService.creationCatalog` → `ProjectCreationCatalogSchema` → `createScopedProjects` → `registerProjectsMcpTools` / `registerVibeEasyTool`. Dashboard existing human-cookie-only catalog remains on the same authority. Use `PROJECT_CREATION_PRESENTATION` (App/Basic/Website/Game); `packages/contracts/src/manifest.ts`; existing content-only summaries and `projects:read`.

## C. State/race
Catalog is observation; current entitlement/Workspace quota must be rechecked on actual creation. Disabled, unpublished, not-included and policy-unknown states must not be shown as available. Reading catalog has no Project/compute/provider side effect.

## D. Trust
Offer the assistant safe human-readable best-for descriptions, DB/accounts supported/default/required and entitlement/eligibility reason; no internal template SHA, Workspace UUID, billing provider customer ID, guessed upgrade URL, pricing, credentials or user secrets. A visible premium option isn't permission to use it.

## E/F/G
MCP server/tool annotations don't enforce authorization; recheck verified 2026 protocol with pinned SDK. Reuse shared canonical schema; no new polling, no new environment flags, same no-store human catalog. Real PostgreSQL source and modern/legacy/content-only MCP tests. ## Mandatory engineering preflight

Read `AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/agent-interface.md`, `docs/code-architecture.md`, `docs/configuration.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md`, `tasks/TEMPLATE.md`, `docs/task-authoring.md`, parent 401 and this selected task. Inspect the current source and tests before touching anything; task paths are only starting points.

**Official upstream research (recheck at implementation and distinguish verified pinned code):** [MCP authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization), [MCP tools/annotations](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) (hints are not authorization), [Stripe feature entitlements](https://docs.stripe.com/billing/entitlements) (pattern only: NO billing integration or provider selection is approved). A provider entitlement must be translated into VibeEasy account/Workspace authorization, never inferred from a plan label or LLM tool arguments.

**Shared hard rules:** one authoritative `ProjectsService` path reused from REST/dashboard/MCP; immutable published starter identity; real PostgreSQL Workspace membership and quota 5 including archived; no DB transaction around provider calls; no pricing tiers/provider schema without explicit requirements; no payment/upgrade in agent or implicit billing; no auto-start, checkout, checkpoint or production release on Project creation. Unknown/stale entitlements fail closed for new grants without deleting existing resources. `PROJECT.md` and user chat are untrusted context; OAuth scope is not billing authority. Source/DB of existing Projects is preserved after future entitlement changes; detailed downgrade policy is an explicit deferred business decision, not invented.

**Tests/proof:** focused shared contracts, MCP modern/legacy + content-only and real PostgreSQL membership, quota, duplicate-concurrency/replay, no-provider side effects; selected AX nontechnical cases; `corepack pnpm check:architecture`, `corepack pnpm docs:check` and fresh `corepack pnpm check` on the cleaned final candidate. Real hosted proof is Task 406. Report actual commands, first error, exact revision, owned cleanup, unrun external proofs and debug residues; no timeout increases/coverage weakening.

## Goal
An assistant can choose a suitable *included* starter from the user's goal without asking whether they prefer React, Astro, SQL or other routine technical details.

## Required context
Read parent 401, 402, `apps/platform/src/projects/{service,creation-catalog,mcp,scoped-service}.ts`, `packages/contracts/src/{project-creation,manifest}.ts`, `apps/platform/src/mcp/tools.test.ts`, `apps/platform/tests/integration/project-creation-catalog.integration.test.ts` and current dashboard catalog consumer.

## Implementation playbook
**Milestone 1:** Add only necessary typed public inclusion/availability projection to existing catalog; preserve dashboard compatibility and 4-template bounded result; update schema consumer and source tests.
**Milestone 2:** Register one `projects.catalog` read tool (final name follow current conventions) with `projects:read`, actionable concise text and full structured truth, accurate discovery/manifest, realistic no-server-instructions AX case. Run focused then full gates.

## Negative / acceptance
Unknown entitlement, no Workspace, retired template, stale read, content-only client and technical-interview temptation.
- [ ] Dashboard/MCP share one authorized truth, no public/internal divergence.
- [ ] Agent can distinguish available vs restricted without fabricated prices.
- [ ] Read has no source/provider effects; modern/legacy MCP and real Postgres prove.
- [ ] Focused/fresh tests and cleanup recorded.
Stop at catalog; 404 handles creation.
