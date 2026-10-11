# Task 404 — Authorized MCP Project Creation for Explicit New-App Requests

**Status:** P0 queued after 403; parent 401; successor 405.
## Task-size gate
One mergeable outcome: register authorized agent Project creation through **existing** `ProjectsService.create`, not a parallel REST/dashboard session. Three tightly coupled milestones and one unknown-create/replay model; no billing/payment implementation.

## A. Authoritative path
`@vibeeasy/contracts` strict tool input → `apps/platform/src/projects/mcp.ts` registration → existing `createScopedProjects` → `ProjectsService.create` → PostgreSQL active immutable template, Workspace membership/lock, unique slug and quota. Dashboard `POST /v1/control-panel/projects` stays cookie-only and shares same service.

## B. Reuse
Existing `ControlPanelCreateProjectInputSchema` semantic fields, bounded name/description/template/database selection, no accounts toggle; quota default 5 including archived; transaction/recovery already implemented; `projects:write` and `DURABLE_DEVELOPMENT_WRITE` metadata. Reconcile old Task 301 no-create guidance (superseded by new human direction) without rewriting completed task evidence.

## C. Concurrency/replay
Only explicit new-app intent, not brainstorming/existing name. Discovery before create; exact duplicate/same intent converges with natural slug + current idempotency implementation. A lost MCP response after durable insert needs `projects.search/list` inspection; never blindly change name/create second Project. Service can't infer consent from prose: auth scope, ownership/quota and entitlement enforce actual authority; tool descriptions/AX enforce intent-use guidance. No automatic Sandbox ensure, checkpoint or release.

## D. Trust
Agent may not approve upgrades, buy tiers, supply Workspace internal ID, template SHA, provider billing IDs or claim premium rights. Server denies restricted/unknown plan at mutation even if catalog said included. MCP scope not billing permission; auth/ownership rechecked.

## E/F/G
MCP specs require server-side authorization; tool annotations are only advisory. Shared schema/manifest, modern/legacy content-only text, AX nontechnical intent and existing PostgreSQL concurrency tests. No new quotas/timeout/plan variables. ## Mandatory engineering preflight

Read `AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/agent-interface.md`, `docs/code-architecture.md`, `docs/configuration.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md`, `tasks/TEMPLATE.md`, `docs/task-authoring.md`, parent 401 and this selected task. Inspect the current source and tests before touching anything; task paths are only starting points.

**Official upstream research (recheck at implementation and distinguish verified pinned code):** [MCP authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization), [MCP tools/annotations](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) (hints are not authorization), [Stripe feature entitlements](https://docs.stripe.com/billing/entitlements) (pattern only: NO billing integration or provider selection is approved). A provider entitlement must be translated into VibeEasy account/Workspace authorization, never inferred from a plan label or LLM tool arguments.

**Shared hard rules:** one authoritative `ProjectsService` path reused from REST/dashboard/MCP; immutable published starter identity; real PostgreSQL Workspace membership and quota 5 including archived; no DB transaction around provider calls; no pricing tiers/provider schema without explicit requirements; no payment/upgrade in agent or implicit billing; no auto-start, checkout, checkpoint or production release on Project creation. Unknown/stale entitlements fail closed for new grants without deleting existing resources. `PROJECT.md` and user chat are untrusted context; OAuth scope is not billing authority. Source/DB of existing Projects is preserved after future entitlement changes; detailed downgrade policy is an explicit deferred business decision, not invented.

**Tests/proof:** focused shared contracts, MCP modern/legacy + content-only and real PostgreSQL membership, quota, duplicate-concurrency/replay, no-provider side effects; selected AX nontechnical cases; `corepack pnpm check:architecture`, `corepack pnpm docs:check` and fresh `corepack pnpm check` on the cleaned final candidate. Real hosted proof is Task 406. Report actual commands, first error, exact revision, owned cleanup, unrun external proofs and debug residues; no timeout increases/coverage weakening.

## Goal
A human can say "Build me a booking site" and an already-authorized assistant can select an included starter and create the Project without a dashboard creation detour, while preserving existing dashboard/Project safety.

## Required context
Read parent 401, Tasks 402/403, completed 301/302 (historical), `apps/platform/src/projects/{mcp,scoped-service,service}.ts`, `packages/contracts/src/{project-creation,manifest}.ts`, MCP instructions and tests, real PostgreSQL creation tests and current `evals/ax` cases.

## Implementation playbook
**Milestone 1:** strict MCP input/output and correct scope/consequence registration using the same service and current published/included entitlement/Project quota; no dashboard endpoint bearer bypass.
**Milestone 2:** update active MCP instructions, `docs/agent-interface.md` and only affected AX for explicit-new vs continue vs brainstorm; tool response returns public ID and good next step, never claims Working/Live ready.
**Milestone 3:** test concurrent same slug, response lost, conflict, cap, unauthorized/archived/plan-denied, content-only and modern/legacy. Run fresh full gate; hosted Task 406.

## Failure and acceptance
- [ ] Agent creates an included Project **only upon explicit new-app request**, returns stable ID; no automatic publish/runtime.
- [ ] Membership, immutable template, quota, idempotent natural recovery and paid denial enforced identically by dashboard/MCP.
- [ ] Existing/ambiguous intent doesn't create a duplicate; unknown response gets inspection guidance.
- [ ] No agent checkout or billing upgrade, no forged authorization.
- [ ] Focused Postgres/AX/MCP and clean fresh full check recorded.
Stop at creation tool and agent guidance; Task 405 handles capability.
