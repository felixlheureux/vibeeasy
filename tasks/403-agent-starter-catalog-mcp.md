# Task 403 — Agent-Readable, Entitlement-Aware Project Starter Catalog

**Status:** Complete locally 2026-10-11; parent 401; next executable 404. Hosted integrated proof remains Task 406.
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
- [x] Dashboard/MCP share one authorized truth, no public/internal divergence.
- [x] Agent can distinguish available vs restricted without fabricated prices.
- [x] Read has no source/provider effects; modern/legacy MCP and real Postgres prove.
- [x] Focused/fresh tests and cleanup recorded.
Stop at catalog; 404 handles creation.


## Implementation and validation record

- Candidate base: `ac3ad3032b3674f1c0a263718aa66018919d77dd`; initial worktree clean. Git status uses `-c core.fsmonitor=false` for the unavailable ambient fsmonitor socket.
- Authoritative path: `ProjectsService.creationCatalog` → shared `ProjectCreationCatalogSchema` → scoped DB capability → `projects.catalog` through `registerVibeEasyTool`. PostgreSQL owns membership/publication; server policy owns inclusion. Dashboard BFF remains human-cookie-only/no-store. No creation tool, provider, migration, paid offer or billing integration was added.
- Bounded contract: at most four published eligible keys, with safe best-for copy and explicit starter availability/reasons; Database/Accounts distinguish support, inclusion, availability, default and required truth. Disabled/unpublished entries stay absent. Query selection hides explicitly unavailable rows. New fields are optional for new-dashboard/old-server compatibility; old strict consumers require a matched rollout/refresh in Task 406.
- Race/retry/trust: this is an advisory, safe-to-repeat observation; current membership, rights and quota are rechecked by existing transactional mutations. Restricted or unknown rows cannot grant authority. No user-supplied plans, internal source identities, provider resources, pricing or upgrade URLs. Existing duplicate/quota/unknown-grant proofs are retained.
- Research: official [MCP tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) and [authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization), plus [Stripe entitlements](https://docs.stripe.com/billing/entitlements) as pattern only. Repo pins server/client 2.0.0; actual modern 2026-07-28 and legacy SDK HTTP proof verifies strict empty-object inputs, schemas and advisory annotations. Scope enforcement remains in the runner and membership in the service. No SDK or protocol upgrade. Manifest grows by 299 characters to 7,032 / 1,758 estimated tokens and 32 tools; narrow regression ceilings are 7,100 / 1,775.
- Focused evidence: SDK tools 34/34; real PostgreSQL catalog/entitlement/MCP files 33/33; dashboard creation 31/31; scripted AX 18/18 including four novice goals with server instructions omitted and structured content discarded. This is deterministic contract evidence, not inference-model behavior or hosted host acceptance. Architecture/docs and Platform TypeScript passed.
- First failures retained: initial protocol inventory edited incorrectly (duplicate/missing catalog entry), corrected without removing assertions. Manifest guard needed the explicitly added bounded tool and measured context budget. One new test had an unchecked optional result access, corrected; no product runtime failure or timeout change. Sandbox Docker preflight could not access the runtime; approved local Docker execution passed and fixtures disposed.
- Full-gate preflight: question is whether the final catalog/schema/scoped capability and dashboard selection integrate with every unchanged deterministic owner. New evidence is all focused seams passing and the cleaned reviewed diff. Cheaper tests cannot prove the complete repository/type/build/static graph. Target is local, fresh `corepack pnpm check`; no SaaS/deployment/native image reset. Existing fixture finally blocks own DB/container cleanup; log is bounded temporary evidence under `/tmp` and removed after its result is recorded.
- Docs impact: updated agent-interface, architecture, code-architecture, control-panel-frontend and testing for implemented catalog projection/selection/proof. No new RuntimeConfig, quota, environment flag or wire allocation; existing four-row/string/model-text bounds remain authoritative.
- Follow-ups intentionally not done: Task 404 creation, 405 capability upgrade boundary, 406 matched hosted rollout/OAuth/AX acceptance. No completed historical task reopened.

- First full gate stopped at contracts manifest inventory: three stale 31-tool/context/bounded-tool assertions, plus the generic assumption that every tool takes an argument. Updated the exact inventory and no-input catalog case; kept all other assertions and added direct catalog input/output privacy/bounds corpus. Full failure was a missed consumer fixture, not a protocol/product defect. Next experiment is the contracts package alone, then a fresh complete gate; no timeout/coverage reduction.

- Second full gate found a dashboard Query inference error: adding `select` ahead of `queryFn` inferred unknown catalog data, despite behavioral tests passing. The correction explicitly annotates the selector with the canonical schema-derived `ProjectCreationCatalog` type; no duplicated shape or cast. Focused dashboard typecheck and behavior tests precede the next full gate. This is a distinct owning boundary with new evidence, not a repeated unexplained gate failure.

- Third complete run: 31/32 tasks, zero cached, all test/type/build owners passed; final aggregate stopped on one AX harness formatter error. Formatting only was corrected and complete static validation selected before the required final aggregate. This preserves the measured first failures; no speculative runtime corrections, retries, resource resets or timeout changes were made.

- Final fresh `corepack pnpm check`: **32/32 tasks passed, zero cached**, 3m17.566s. Complete `check:static`, explicit architecture/docs checks, Platform and dashboard TypeScript, focused protocols/PostgreSQL/dashboard/AX and contracts 61/61 passed. No cloud/provider deployment or inference-model acceptance claimed; Task 406 owns those explicit proofs.
- Debug residues: removed temporary focused/full/static/typecheck logs after preserving the redacted failures and results above. No diagnostic code, bypasses, scratch files, changed timeouts or owned hosted resources. Testcontainers and request clients use existing fixture teardown. Final diff/status inspected; only intentional catalog/tests/docs changes remain. Post-cleanup focused SDK/AX and docs checks passed.
