# Task 404 — Authorized MCP Project Creation for Explicit New-App Requests

**Status:** Complete locally — 2026-10-11. Parent 401; successor 405. Hosted acceptance remains Task 406.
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
- [x] Agent creates an included Project **only upon explicit new-app request**, returns stable ID; no automatic publish/runtime.
- [x] Membership, immutable template, quota, idempotent natural recovery and paid denial enforced identically by dashboard/MCP.
- [x] Existing/ambiguous intent doesn't create a duplicate; unknown response gets inspection guidance.
- [x] No agent checkout or billing upgrade, no forged authorization.
- [x] Focused Postgres/AX/MCP and clean fresh full check recorded.
Stop at creation tool and agent guidance; Task 405 handles capability.

## Implementation and validation record

- Authoritative path: shared strict `CreateProjectInputSchema` (dashboard alias retains the same schema object) → MCP scope runner → existing `createScopedProjects`/`ProjectsService.create`. PostgreSQL Workspace lock, membership, natural slug recovery, immutable starter, entitlement and quota remain the only admission authority; no provider/network work or new business state.
- Tool: `projects:write`, durable development consequence, conservative `inspect_first` retry and non-idempotent advisory hint; no open-world side effects. Exact service replay converges but agents inspect a lost response before repeating. Stable public ID/Database and source-read continuation do not certify Working/Live readiness.
- Guidance: explicit new-app intent permits catalog-guided included creation; connection, brainstorm and existing/ambiguous continuation do not. Restricted/unknown policy directs human dashboard action; no purchase, billing fields or bearer dashboard bypass. No hosted deployment.
- Research: checked official [current MCP tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools)/[authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization), versioning and legacy changelog, plus Stripe entitlements (pattern only), pinned server/client 2.0.0 and existing registration/runner. Annotations are advisory; actual scope/service admission enforce authority. No SDK/protocol or billing-provider change. Modern/legacy SDK HTTP tests prove both protocol paths.
- Context: 33 tools, compact manifest 7,381 characters / 1,846 estimated tokens; narrow ceilings 7,400 / 1,850 account for one new tool. Instructions measure 1,976 bytes within the unchanged 2,048-byte bound.
- First failures: initial unit registration inventory omitted the new tool; subsequent new denial fixture used an invalid error-code name. Exact inventory and canonical `project.entitlement_required` fixed. Initial AX context exceeded proposed headroom; shortened only the new description rather than expanding the measured ceiling again.
- PostgreSQL preflight initially failed because sandbox denied the Docker socket; authorized local Docker access allowed real tests. First executed PostgreSQL run: 35/38 passed; new test incorrectly expected Database-choice replay to conflict, plus stale 32-tool discovery assertion. Existing service intentionally preserves capability on replay; corrected test proves preservation plus starter/description conflicts, and updated exact inventory. No service semantics, timeouts or coverage weakened.
- Focused proof: Platform modern/legacy unit file 34/34; contracts manifest/Project files 19/19; real PostgreSQL `mcp-contract-regression`, `projects`, `project-entitlements` files 39/39, including independent concurrent clients, cancelled SSE create response followed by search/replay, archive conflict, membership/quota/rights and no Sandbox/checkpoint/deployment effects. AX root 18/18 and explicit runner 17/17 pass; scripted decisions are not inference-model acceptance. Platform TypeScript and architecture/docs checks pass.
- Cleanup: existing finally/global teardown owns exact Project identities, SDK clients and disposable PostgreSQL containers. No cloud resource, deployment, native runtime, source reset or persistent probe is created. Temporary test logs under `/tmp` are removed after recording results.
- Docs impact: architecture, agent-interface, code-architecture, testing, documentation index and task-authoring example updated for shared authorized creation; historical completed Tasks 301/302 preserved. Configuration/runtime limits unchanged.
- Full-gate preflight: question is whether the cleaned creation contract/registration/instructions and migrated consumers integrate across the complete deterministic graph. New evidence is focused protocol/PostgreSQL/AX/contracts/type/static passes and reviewed diff. Cheaper selected tests cannot prove all retained owners and compiled consumers. Target: local fresh `corepack pnpm check`, using Docker only for existing isolated fixtures; no SaaS/deploy/image reset. Existing teardown owns resources; temporary log removed on completion. Hosted/OAuth provider acceptance remains Task 406.

- Final fresh `corepack pnpm check`: **32/32 tasks passed, zero cached**, 3m29.829s. Entire retained deterministic graph/type/build/static gate passed; Platform PostgreSQL 503/503, Platform unit 608/608, plus all other owners. Base revision: `930eec8d30f6cc3592431c5bea1d818b41e2bdfc` with this Task-404 diff; no serving revision changed. No broader cloud/provider or inference-model proof claimed.
- Final review caught misleading readiness wording on an existing-Project replay; the result now says creation does not establish Working/Live readiness, rather than asserting either is unavailable. Focused clean-candidate protocol/AX proof passed before the fresh full gate.
- Cleanup verified: no temporary code/probes/flags or untracked repository files; exact `/tmp/vibeeasy-task-404-{postgres,full-check}.log` removed after summary recording. Existing fixture teardown settled owned clients/Project rows/PostgreSQL containers. No intentionally retained or unresolved Task-404 debug residue. Earlier task resource limits remain untouched.
- Current next executable: **405**.
