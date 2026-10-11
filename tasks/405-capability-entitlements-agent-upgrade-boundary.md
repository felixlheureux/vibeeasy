# Task 405 — Gate Agent Capability Enabling Without Implicit Payment

**Status:** Complete locally 2026-10-11; parent 401; successor 406 owns integrated hosted acceptance.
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
- [x] Included DB enables through MCP and REST on authorized Project; repeated call no extra effects.
- [x] Premium/unknown denied before DB/source/Live mutation; foreign/archived unavailable.
- [x] Existing enabled Projects preserved under entitlement changes; no generic toggle for nonexistent capabilities.
- [x] Human handles purchase/upgrade separately; no agent charge/checkout.
- [x] Focused DB/MCP/AX, fresh gate/cleanup recorded.
Stop at supported capability only; billing/downgrade future distinct product work.

## Implementation preflight

- Base revision: `6907451f5e27464b10e791de0e0c24b41dadc00a`; worktree initially clean. Git reads disable the unavailable fsmonitor socket.
- Authoritative path: strict `EnableProjectDatabaseInputSchema` → REST/MCP adapters → `ProjectsService.enableDatabase` → PostgreSQL. Task 402 already implements Workspace/membership/Project locks, fresh rights and archive rechecks, and prior-grant convergence. Preserve that path; this task completes explicit tool recovery guidance and actual transport/AX proof.
- State/race/retry: Workspace then membership then Project locks serialize new grants; future policy writers use the Workspace lock. Existing enabled grants return unchanged before rights resolution. Safe retry observes committed truth after response loss. There is no provider effect to reconcile or transaction spanning network calls.
- Trust/bounds/cleanup: OAuth scopes, resource membership and internal rights are independent. Client billing/capability flags are rejected, source is untrusted, and public denial contains no billing/provider selector or invented checkout. Existing framing/model context limits remain unchanged. Only isolated local PostgreSQL and SDK/AX fixtures are used and torn down.
- Docs impact: agent-interface.md + testing.md + generated-app-database-recipe.md. No configuration/schema/migration/provider architecture changes.
- Research: current and legacy official MCP authorization/tools, versioning and Stripe entitlements checked against pinned server/client 2.0.0 and existing registration/error runner. MCP hints are advisory and transport credentials do not supply plan authority. Stripe is illustrative only; no billing integration. The current protocol is 2026-07-28; both protocol eras remain covered. No dependency change.
- Focused experiment: prove excluded/unknown DB rights at the actual REST and modern/legacy SDK handlers using only the existing internal resolver seam, real PostgreSQL, strict fake-payment inputs and unchanged committed rows; then include/enable/restrict/replay. Existing service tests retain lock-wait archive/revocation/policy races. Cheapest sufficient boundary is local protocol + real PostgreSQL; hosted proof belongs to 406.

- Focused results: `vitest --config vitest.root.config.ts tests/ax.test.ts` 20/20; Platform `src/mcp/tools.test.ts` 34/34; real PostgreSQL `mcp-contract-regression.integration.test.ts` + `project-entitlements.integration.test.ts` 32/32, including modern/legacy actual handler denial/replay and service lock-wait races. Platform `tsc --noEmit`, architecture and docs checks passed. Explicit `eval:ax -- --scenario database-capability-recovery` 1/1 plus contract guard passed; scripted evidence, not inference-model proof.
- First failure: sandboxed PostgreSQL setup could not discover Docker; no test executed. Authorized Docker access allowed the unchanged focused command to pass. No product/test failure, speculative correction, timeout change or coverage reduction.
- Final gate preflight: question is whether the cleaned entitlement guidance/error and added fixtures integrate with all retained consumers and deterministic owners. New evidence is focused PostgreSQL/protocol/AX/type/static passes and reviewed diff. Cheaper tests cannot prove the full repository graph. Target `corepack pnpm check` (all Turbo tasks uncached by configuration), local disposable fixtures only; no deploy, real SaaS, billing or image build. Existing teardown settles SDK clients/owned rows/containers. Log is exact `/tmp/vibeeasy-task-405-full-check.log`, removed after recording final evidence. Hosted/provider acceptance remains 406.

## Completion evidence

- Fresh `corepack pnpm check`: **32/32 tasks passed, zero cached**, 3m23.724s. Platform integration 505/505, Platform unit 608/608, root 328/328 and all retained type/build/static/runtime owners passed. No serving revision changed; evidence is base `6907451f5e27464b10e791de0e0c24b41dadc00a` plus this diff.
- Research sources: [current MCP tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools), [current authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization), [versioning](https://modelcontextprotocol.io/specification/versioning) and the legacy sources linked above. Tool annotations remain advisory; actual scope, membership and DB-scoped policy own authorization. Stripe remains a pattern only, with no provider/schema/pricing implementation.
- Deviation: Task 402 already supplied the correct service mutation gate. This task preserves it, completes explicit human-only denial guidance in discovery/canonical unknown-access errors, and adds actual REST/modern/legacy PostgreSQL and content-only AX coverage. No second admission path or capability engine.
- Docs impact: updated agent-interface, testing and generated-app database recipe for current-rights/human-handoff semantics and local proof boundaries. Immutable starter artifacts and published source remain unchanged; recipe guidance is for future authoring.
- Cleanup: fixture finally/global teardown settled SDK clients, exact owned Project rows and disposable PostgreSQL containers. No cloud, browser, native compute or billing resources created. Temporary reading file and full-gate log removed after summarizing evidence; no temporary code/probes/configuration or untracked repository files. Debug residues: removed; none intentionally retained or unresolved for Task 405. Earlier tasks' unknown receipts/cleanup limitations remain untouched.
- No hosted/OAuth-provider or inference-model acceptance claimed. **Next executable: 406**; parent 401 stays open until integrated hosted evidence.
