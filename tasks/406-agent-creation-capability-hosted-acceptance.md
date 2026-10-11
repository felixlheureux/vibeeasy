# Task 406 — Hosted Agent Project Creation and Capability Acceptance

**Status:** P0 queued after 402–405; parent 401. **Acceptance/audit**, not omnibus product patch.
## Task-size gate
One hosted acceptance: agent can create included Project, enable supported DB and receive accurate entitlement/quota errors. Use existing OAuth/Cloudflare/Project fixtures and Task 35 host acceptance; 3 audit milestones; discovered bugs go to narrow tasks.

## A. Path / B. Reuse
Hosted MCP authenticated agent `projects.catalog` and `projects.create` → same `ProjectsService` as human dashboard → PostgreSQL Workspace/template/quota/entitlement → returned public Project ID → `workspace.read/write/exec` and `projects.database.enable` → human Working in dashboard. Reuse `tests/cloud/dashboard-project-creation.cloud.test.ts`, `tests/cloud/project-creation.ts`, `CloudAcceptanceWorld`, real OAuth/DB/hosted browser fixtures and existing real Postgres/AX. No separate client SDK.

## C. State/unknown
Exactly-owned disposable Workspace/Project IDs, per-test creation quota and cleanup. Concurrent intent/response loss resolves same Project; no duplicate slug workaround. No cold Sandbox/start/deployment until agent actually begins development. Blocked entitlement/quota incurs no source/Live effects; user entitlement can change between catalog and create.

## D. Trust
Only OAuth-scope **and** membership **and** plan grant can create; no payment checkout, card, premium bypass, fake server plan or production publish. No raw token/provider IDs/source contents in test logs. Agent should ask product questions (not React/SQL decisions) and should not create for brainstorm requests. Only confirmed real current Live link shareable, no preview URL.

## E/F/G
MCP server hints not security guarantees, Stripe not connected. Do not add production billing or change quotas/timeouts; test exact real provider revision and safe dummy entitlement policy. Retain current human dashboard CRUD tests; positive no-Skill, content-only MCP. ## Mandatory engineering preflight

Read `AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/agent-interface.md`, `docs/code-architecture.md`, `docs/configuration.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md`, `tasks/TEMPLATE.md`, `docs/task-authoring.md`, parent 401 and this selected task. Inspect the current source and tests before touching anything; task paths are only starting points.

**Official upstream research (recheck at implementation and distinguish verified pinned code):** [MCP authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization), [MCP tools/annotations](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) (hints are not authorization), [Stripe feature entitlements](https://docs.stripe.com/billing/entitlements) (pattern only: NO billing integration or provider selection is approved). A provider entitlement must be translated into VibeEasy account/Workspace authorization, never inferred from a plan label or LLM tool arguments.

**Shared hard rules:** one authoritative `ProjectsService` path reused from REST/dashboard/MCP; immutable published starter identity; real PostgreSQL Workspace membership and quota 5 including archived; no DB transaction around provider calls; no pricing tiers/provider schema without explicit requirements; no payment/upgrade in agent or implicit billing; no auto-start, checkout, checkpoint or production release on Project creation. Unknown/stale entitlements fail closed for new grants without deleting existing resources. `PROJECT.md` and user chat are untrusted context; OAuth scope is not billing authority. Source/DB of existing Projects is preserved after future entitlement changes; detailed downgrade policy is an explicit deferred business decision, not invented.

**Tests/proof:** focused shared contracts, MCP modern/legacy + content-only and real PostgreSQL membership, quota, duplicate-concurrency/replay, no-provider side effects; selected AX nontechnical cases; `corepack pnpm check:architecture`, `corepack pnpm docs:check` and fresh `corepack pnpm check` on the cleaned final candidate. Real hosted proof is Task 406. Report actual commands, first error, exact revision, owned cleanup, unrun external proofs and debug residues; no timeout increases/coverage weakening.

## Goal
End-to-end proof of the authorized agent-first flow for **nontechnical people**, safe quota/paid boundaries and unchanged existing human dashboard creation.

## Required context
Read root docs, parent 401, 402–405, Task 35 Stage 11, `tests/cloud/dashboard-project-creation.cloud.test.ts` and current test tool startup/preflight, `tests/llm-mcp` and Postgres creation/capability fixtures.

## Implementation playbook
**Milestone 1:** selected real development cloud preflight and matching deployed revision; hosted OAuth discovery `projects.catalog/create/database.enable` and human dashboard unchanged.
**Milestone 2:** owned new Project created from included starter, source/start/Working, enabled optional DB; test duplicate/lost ack, over-limit and unentitled/unknown policy fixture, without a real payment provider or production release.
**Milestone 3:** focused rerun, fresh root gate and cleanup; accurate per-client evidence for at least one actual MCP/hosted path and Task 35 cross-host followup. Close 401 only when verified; do not mark unrun provider tests passed.

## Failure and acceptance
- [ ] Explicit new-app agent intent creates exact Project, correct source/DB, not duplicate.
- [ ] Existing/ambiguous intent doesn't create Project; safe unknown reconciling.
- [ ] No unauthorized/premium/over-quota creation or DB grant; no charges/provider side effects.
- [ ] Human dashboard creation still works and catalog matches MCP.
- [ ] Focused real PostgreSQL/modern+legacy/AX, real cloud target, matching full gate and exact resource cleanup reported.
Stop at acceptance. Unverified billing/provider/downgrade integration explicitly deferred.
