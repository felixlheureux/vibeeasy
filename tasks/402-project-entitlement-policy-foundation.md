# Task 402 — Server-Owned Project Starter and Capability Entitlements

**Status:** P0 queued after 400; parent 401; next 403.
## Task-size gate
**One result:** minimal current ProjectsService entitlement decision, not a subscription engine. Two milestones, one policy/authorization owner and PostgreSQL tests; no new provider/infrastructure/migration without verified need.

## A. Current authoritative path
`apps/platform/src/projects/service.ts`: `creationCatalog` reads published template version and capability descriptors, `create` owns transaction/Workspace lock/unique slug/quota and `enableDatabase` owns active Project recheck. Shared `packages/contracts/src/project-creation.ts` and `packages/config/src/policy.ts` hold wire bounds and quota. Do **not** add duplicate catalog authorizations in MCP/REST adapters.

## B. Known-good reuse
Reuse durable `projectTemplates.createEnabled`, active immutable template version, per-Workspace membership, already-enabled DB idempotence and the existing real PostgreSQL tests `project-creation-catalog.integration.test.ts` and `control-panel-project-creation.integration.test.ts`.

## C. State/race/retry
Catalog read may go stale; recheck entitlement and quota **inside creation/capability mutation**. Unknown entitlement blocks new grants; it does not disable, delete or downgrade previous source/DB. Two concurrent requests cannot both exceed quota. No provider call or payment inside transaction. Existing response-lost/natural slug reconciliation remains intact.

## D. Trust
Membership and OAuth scope are distinct from account plan permissions; untrusted client `plan`/paid flags never authorize. Unsupported features (non-App accounts, Multiplayer) cannot become enabled merely because user asks. Denial must give a safe reason and human-dashboard next step without leaking billing identifiers.

## E/F/G. External, constants, tests
MCP hints are advisory, Stripe active entitlements illustrate future provider model **only**; not installed. Current beta published App/Basic/Website/Game are included, DB rules retained. Quota owner stays `QuotaPolicy.projects` (5 default). One server-side policy owner used by both dashboard and MCP; tests must observe actual PostgreSQL denial **before** source/runtime effect. ## Mandatory engineering preflight

Read `AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/agent-interface.md`, `docs/code-architecture.md`, `docs/configuration.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md`, `tasks/TEMPLATE.md`, `docs/task-authoring.md`, parent 401 and this selected task. Inspect the current source and tests before touching anything; task paths are only starting points.

**Official upstream research (recheck at implementation and distinguish verified pinned code):** [MCP authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization), [MCP tools/annotations](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) (hints are not authorization), [Stripe feature entitlements](https://docs.stripe.com/billing/entitlements) (pattern only: NO billing integration or provider selection is approved). A provider entitlement must be translated into VibeEasy account/Workspace authorization, never inferred from a plan label or LLM tool arguments.

**Shared hard rules:** one authoritative `ProjectsService` path reused from REST/dashboard/MCP; immutable published starter identity; real PostgreSQL Workspace membership and quota 5 including archived; no DB transaction around provider calls; no pricing tiers/provider schema without explicit requirements; no payment/upgrade in agent or implicit billing; no auto-start, checkout, checkpoint or production release on Project creation. Unknown/stale entitlements fail closed for new grants without deleting existing resources. `PROJECT.md` and user chat are untrusted context; OAuth scope is not billing authority. Source/DB of existing Projects is preserved after future entitlement changes; detailed downgrade policy is an explicit deferred business decision, not invented.

**Tests/proof:** focused shared contracts, MCP modern/legacy + content-only and real PostgreSQL membership, quota, duplicate-concurrency/replay, no-provider side effects; selected AX nontechnical cases; `corepack pnpm check:architecture`, `corepack pnpm docs:check` and fresh `corepack pnpm check` on the cleaned final candidate. Real hosted proof is Task 406. Report actual commands, first error, exact revision, owned cleanup, unrun external proofs and debug residues; no timeout increases/coverage weakening.

## Goal / why now
Ensure an agent can request supported resources already included in the user's plan while a future restricted feature remains enforced by the server, not by prompting.

## Starting files and locked scope
`apps/platform/src/projects/{service,creation-catalog}.ts`, `packages/contracts/src/{project-creation,errors}.ts`, `packages/db/src/schema`, current capability tests. **No paid plan names, mock Stripe subscription tables, generic feature toggle factory, new secrets, prices, checkout or user upgrade.** Classify blocked vs unpublished vs over-quota vs unknown without exposing internal IDs.

## Implementation playbook
**Milestone 1:** inspect existing source, define smallest server-owned inclusion/policy seam, document beta included behavior and future fail-closed input; prove accurate current catalog and denial semantics.
**Milestone 2:** apply identical policy to `create` and `enableDatabase`, preserve atomicity and already-enabled behavior. Real PostgreSQL concurrent/stale/foreign/archived tests and final gate.

## Failure and recovery
Stale catalog, unknown entitlement, disabled published template, quota full, active Project archived between reads, existing enabled DB after entitlement change: no destructive mutation, no unauthorized new grant.

## Acceptance criteria / stop
- [ ] One shared policy enforces published/included and current capability rights **at mutation**, dashboard and MCP both use it.
- [ ] Beta functionality and published starter rules unchanged; excluded premium fixture denied in real PostgreSQL with no source/provider side effects.
- [ ] Quota/race/identity preserved, existing user source/DB untouched, no billing implementation.
- [ ] Focused tests, full gate and cleanup documented.
Stop at policy seam, hand 403 the actual contracts/decisions.
