# Task 405 — Gate Agent Capability Enabling Without Implicit Payment

**Status:** P0 queued after 404; parent 401; successor 406.
## Task-size gate
One result: `projects.database.enable` and initial database selection obey account entitlements and provide honest human-upgrade denial. ≤2 milestones, service/error tests. No arbitrary capability engine/billing UI.

## A. Path and B. Reuse
Current `ProjectsService.enableDatabase` → REST and MCP `projects.database.enable` → existing atomic update/active/authorized Project check. New Project DB selection already managed by 402/404. Keep canonical `EnableProjectDatabaseInputSchema`, `projects:write`, safe idempotent effect, `DURABLE_DEVELOPMENT_WRITE`, and `docs/database.md` recipe. Accounts are App starter-owned, not a generic toggle; Game multiplayer not offered yet.

## C. State/replay
Entitlement can change after catalog read; recheck at DB enable mutation and after archival races. Already enabled remains enabled/idempotent if future account downgrades; **do not auto-disable or delete DB/source**. A denied attempt must leave Project, DB, source, D1 and Live untouched. Unknown entitlement fails closed only for new grant; no hidden charge/provider side effect.

## D. Trust
OAuth scope + membership + plan are separate checks. Agent cannot present a fake premium flag, payment approval, Stripe customer ID or arbitrary capability name. Paid/unentitled returns safe after-user-action with guidance to user's VibeEasy dashboard (no invented checkout URL). Never delegate subscription upgrade or card authorization to the assistant.

## E/F/G
Stripe entitlements are a future pattern, not an installed provider. Reuse Project service policy from 402 and existing canonical error/catalog, no new env or magic eligibility. Real PostgreSQL active/archived/concurrent/update and modern/legacy MCP tests, no actual billing resources. ## Mandatory engineering preflight

Read `AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/agent-interface.md`, `docs/code-architecture.md`, `docs/configuration.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md`, `tasks/TEMPLATE.md`, `docs/task-authoring.md`, parent 401 and this selected task. Inspect the current source and tests before touching anything; task paths are only starting points.

**Official upstream research (recheck at implementation and distinguish verified pinned code):** [MCP authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization), [MCP tools/annotations](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) (hints are not authorization), [Stripe feature entitlements](https://docs.stripe.com/billing/entitlements) (pattern only: NO billing integration or provider selection is approved). A provider entitlement must be translated into VibeEasy account/Workspace authorization, never inferred from a plan label or LLM tool arguments.

**Shared hard rules:** one authoritative `ProjectsService` path reused from REST/dashboard/MCP; immutable published starter identity; real PostgreSQL Workspace membership and quota 5 including archived; no DB transaction around provider calls; no pricing tiers/provider schema without explicit requirements; no payment/upgrade in agent or implicit billing; no auto-start, checkout, checkpoint or production release on Project creation. Unknown/stale entitlements fail closed for new grants without deleting existing resources. `PROJECT.md` and user chat are untrusted context; OAuth scope is not billing authority. Source/DB of existing Projects is preserved after future entitlement changes; detailed downgrade policy is an explicit deferred business decision, not invented.

**Tests/proof:** focused shared contracts, MCP modern/legacy + content-only and real PostgreSQL membership, quota, duplicate-concurrency/replay, no-provider side effects; selected AX nontechnical cases; `corepack pnpm check:architecture`, `corepack pnpm docs:check` and fresh `corepack pnpm check` on the cleaned final candidate. Real hosted proof is Task 406. Report actual commands, first error, exact revision, owned cleanup, unrun external proofs and debug residues; no timeout increases/coverage weakening.

## Goal
Agent autonomously enables **currently supported, included database capability** when user needs shared persistence, without asking technical user for routine DB choices or charging money.

## Required context
Read parent 401, 402–404, `apps/platform/src/projects/service.ts`, `apps/platform/src/projects/mcp.ts`, `packages/contracts/src/errors.ts`, `docs/generated-app-database-recipe.md`, existing capability tests.

## Implementation playbook
**Milestone 1:** use canonical entitlement policy in active Project database toggle; no effect on denied/unknown, preserve idempotent already-enabled.
**Milestone 2:** model-safe premium human-handoff error and concise MCP tool recovery guidance, tests and fresh full gate.

## Failure/acceptance
- [ ] Included DB enables through MCP and REST on authorized Project; repeated call no extra effects.
- [ ] Premium/unknown denied before DB/source/Live mutation; foreign/archived unavailable.
- [ ] Existing enabled Projects preserved under entitlement changes; no generic toggle for nonexistent capabilities.
- [ ] Human handles purchase/upgrade separately; no agent charge/checkout.
- [ ] Focused DB/MCP/AX, fresh gate/cleanup recorded.
Stop at supported capability only; billing/downgrade future distinct product work.
