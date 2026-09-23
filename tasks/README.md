# VibeEasy Remaining Work

This folder is the execution queue for unfinished work. Take **one task at a time**. Do not combine tasks unless a human explicitly asks for it.

The closed-beta product/release contract is [`CLOSED_BETA.md`](CLOSED_BETA.md). It defines the target outcome and explicit non-goals; numbered task files define the implementation work.

## Agent start sequence

For every task:

1. Read [`../AGENTS.md`](../AGENTS.md).
2. Read the [`documentation contract`](../docs/README.md).
3. Read the selected task file completely.
4. If the task adds or changes MCP/REST agent-facing tools, schemas, results, retry semantics, editing primitives, tool discovery, trust/consequence semantics, cancellation, or public compatibility, read [`../docs/agent-interface.md`](../docs/agent-interface.md) before editing.
5. If the task changes application-service boundaries, public/internal types, provider adapters, broad Worker `Env` access, IDs, result/error shaping, dependency direction, or module structure, read [`../docs/code-architecture.md`](../docs/code-architecture.md) before editing.
6. If the task adds, moves, renames, configures, or materially changes tests, fixtures, mocks, test secrets/configuration, browser/provider acceptance, or test commands, read [`../docs/testing.md`](../docs/testing.md) before editing.
7. Inspect the current implementation and tests before editing; tasks describe desired outcomes, not permission to overwrite newer correct work.
8. Identify every material external dependency/protocol/provider touched by the task. If any are involved, follow [`../docs/external-dependency-research.md`](../docs/external-dependency-research.md) **before coding**: inspect pinned versions/config, research current official documentation, check relevant changelogs/migration notes, inspect authoritative source/types when needed, and reconcile any differences with the task's product invariant. Do not implement fast-moving external behavior from model memory alone.
9. Write down the concise implementation-relevant research conclusions before changing code when the task materially depends on external behavior.
10. Identify documentation impact using the ownership map in `docs/README.md`.
11. Run the narrow tests listed in the task first.
12. Run `corepack pnpm check` before considering the task complete unless the task explicitly says otherwise.
13. Report exactly what passed, failed, or was skipped.
14. For tasks that triggered external research, report a concise `Research: ...` summary including what authoritative sources/capabilities were checked and whether task assumptions changed.
15. Report `Docs impact: ...` explicitly.
16. Do not weaken tests or replace real production paths with mocks merely to make the task pass.

Research is particularly mandatory for Cloudflare, MCP, Better Auth/OAuth, GitHub APIs, Wrangler/Vite/Miniflare, Neon/Hyperdrive, OpenTofu/provider behavior, OpenAI/Claude/Gemini interoperability, and material changes to Vitest/Cloudflare testing/Testcontainers/Playwright/provider-test behavior, as well as security-sensitive networking/auth/persistence/deployment work.

If a task contradicts current `AGENTS.md`, active docs, code, or verified current upstream behavior, stop treating the implementation wording as authoritative. Preserve the intended product invariant, reconcile it with the current supported mechanism, update the necessary tests/docs, and report the discrepancy instead of reintroducing stale architecture or unsupported APIs.

## Agent-first + code/testing-architecture rule

Every beta task that adds or changes MCP/REST surface must follow [`docs/agent-interface.md`](../docs/agent-interface.md) even before Task 37 performs the final audit.

Every task that changes domain/provider/module boundaries must follow [`docs/code-architecture.md`](../docs/code-architecture.md) even before Task 40 is implemented completely.

Every task that adds or changes material test behavior/structure must follow [`docs/testing.md`](../docs/testing.md), including the distinction between deterministic local tiers and explicit real-provider/cloud/evaluation tiers.

Core rule:

```text
agent complexity should decrease as platform complexity increases
```

And structurally:

```text
enforce invariants at the lowest practical layer
→ types/module structure
→ application-service/domain API
→ runtime validation
→ architecture/contract tests
→ documentation where judgment is still required
```

For testing:

```text
test at the lowest-cost, highest-fidelity boundary that proves the behavior
remote/provider/model tests stay explicit
ordinary pnpm check stays deterministic with respect to external SaaS
```

In practice:

```text
auth/session derives identity + permissions + default personal ownership context
explicit public IDs select genuinely ambiguous resources such as app_id
provider/internal IDs stay server-side
public DTOs are not internal domain state
application services consume narrow capabilities instead of arbitrary provider environments
application services normalize provider results before transports see them
safe defaults beat required boilerplate
models do not manufacture opaque retry tokens merely for platform correctness
structured results are typed, compact, bounded, and optimized for the next decision
untrusted source/browser/log/runtime content remains data, never trusted platform instruction
consequential operations are structurally classified
cancel requested never means rollback
public tool semantics never drift silently
common platform mechanics collapse behind semantic tools
general coding mechanics stay in Unix
agent-interface changes are evaluated with realistic AX scenarios
tests are classified by the boundary they prove, not the library that happens to run them
```

Do not introduce a field into a public agent schema just because the database/provider has that field. If the platform can safely derive it, derive it. If the agent must genuinely choose a resource, keep the stable VibeEasy public selector explicit.

## Completed foundation

Completed:

- [`01-restore-green-ci.md`](01-restore-green-ci.md)
- [`02-finish-preview-origin.md`](02-finish-preview-origin.md)
- [`03-github-repository-id-hardening.md`](03-github-repository-id-hardening.md)
- [`04-deployment-schema-redesign.md`](04-deployment-schema-redesign.md)
- [`05-canonical-public-ids.md`](05-canonical-public-ids.md)
- [`06-app-coordinator-durable-object.md`](06-app-coordinator-durable-object.md)
- [`07-integrate-sandbox-serialization.md`](07-integrate-sandbox-serialization.md)
- [`08-rest-headless-ide-surface.md`](08-rest-headless-ide-surface.md)
- [`09-mcp-headless-ide-surface.md`](09-mcp-headless-ide-surface.md)
- [`10-docs-and-iac-ci.md`](10-docs-and-iac-ci.md)
- [`11-mcp-oauth-pages.md`](11-mcp-oauth-pages.md)
- [`13-standardize-worker-dev-vars.md`](13-standardize-worker-dev-vars.md)
- [`14-canonical-error-contract.md`](14-canonical-error-contract.md)
- [`15-structured-observability-context.md`](15-structured-observability-context.md)
- [`18-upgrade-node-pnpm-toolchain.md`](18-upgrade-node-pnpm-toolchain.md)
- [`19-testcontainers-postgres-integration-tests.md`](19-testcontainers-postgres-integration-tests.md)
- [`20-high-fidelity-local-test-architecture.md`](20-high-fidelity-local-test-architecture.md)
- [`21-separate-headless-ide-domain.md`](21-separate-headless-ide-domain.md)
- [`22-separate-deployment-domain.md`](22-separate-deployment-domain.md)
- [`23-wrangler-generated-worker-types.md`](23-wrangler-generated-worker-types.md)
- [`46-separate-auth-worker.md`](46-separate-auth-worker.md)

## P0 — Finish the current cloud-development foundation

Complete these before starting the new closed-beta product queue, in this order:

1. [`46-separate-auth-worker.md`](46-separate-auth-worker.md) — split Better Auth/OAuth authorization-server ownership into a dedicated Cloudflare Worker, keep platform as the MCP/REST control/resource server, preserve REST identity semantics, and prove auth-origin OAuth → platform-origin MCP against the real Cloudflare boundary.
2. [`43-centralized-secrets-and-configuration.md`](43-centralized-secrets-and-configuration.md) — simplify configuration after the service split: one checked config contract, safe committed environment config, Doppler only for actual secrets/sensitive operator credentials, derived values kept derived, strict auth/platform/infra/test projection allowlists, no broad `process.env` forwarding, and a small operator command surface.
3. [`12-real-cloud-golden-e2e.md`](12-real-cloud-golden-e2e.md) — prove the OAuth/MCP → real Sandbox → live HMR → checkpoint → destructive recovery development loop against deployed infrastructure using the Task 46 service topology and Task 43 configuration boundary.

Task 46 lands first because it defines the permanent service ownership. Task 43 follows immediately so the new topology gets one coherent configuration model instead of accumulating another generation of ad-hoc env/secrets plumbing. Task 12 then validates both together against real cloud. Task 12 intentionally remains a **development-loop** acceptance for the current source-only checkpoint behavior; Task 36 later extends checkpoint durability to supported local DB state.

## P0 — Normalize the testing foundation

Immediately after the first real-cloud development acceptance is proven, clean up the repository testing architecture before additional browser/code/deployment/D1 suites multiply:

1. [`41-testing-architecture-and-conventions.md`](41-testing-architecture-and-conventions.md) — classify every existing test, normalize unit/integration/runtime/cloud placement and filename conventions, preserve real PostgreSQL Testcontainers fidelity, clarify Cloudflare Vitest vs whole-Worker `createTestHarness()` ownership, normalize secrets/network/fixture boundaries, finish the `tests/` plural cloud layout, and add lightweight convention regression checks.

Task 41 is a structure/boundary cleanup, not permission to rewrite working tests or lower their fidelity.

## P0 — Lock the agent/code architecture foundation early

Before the beta machine surface becomes much larger, harden the existing interface and code boundaries without redesigning the product architecture:

1. [`38-agent-interface-foundation.md`](38-agent-interface-foundation.md) — establish canonical public schemas in `@vibeeasy/protocol`, remove touched REST/MCP validation drift, add MCP output schemas, stop duplicating full structured JSON into text, make existing agent-facing reads bounded by default, research/support the safe modern+legacy stateless MCP compatibility profile, and baseline tool/schema context cost.
2. [`40-architecture-enforcement-and-boundary-hardening.md`](40-architecture-enforcement-and-boundary-hardening.md) — structurally separate public resources from internal authorized state, move Principal to a neutral boundary, replace broad provider `Env` access with narrow capabilities where justified, make services the provider-leak firewall, add useful typed IDs, consequence/retry-aware tool definitions, typed safe error data, architecture import tests, bounded-result contracts, and a checked normalized public contract manifest.
3. [`39-agent-source-editing-and-ax-evals.md`](39-agent-source-editing-and-ax-evals.md) — use the researched OpenAI/Claude/Gemini comparison to benchmark the leading structured exact-replacement editing contract, add the chosen model-neutral `workspace.edit` primitive, and build the initial Agent Experience evaluation harness/corpus for tool choice, retries, editing, context efficiency, and duplicate-resource avoidance.

These tasks are an **early foundation pass**, not the final audit. They must preserve the existing modular monolith/domain/provider architecture and explicitly avoid framework-heavy cleanup.

## P0 — Closed-beta product implementation

After the current cloud-development, testing, and early agent/code-architecture foundations are complete, implement the closed-beta contract in this order unless a human explicitly reprioritizes it:

1. [`24-closed-beta-access-and-personal-workspace.md`](24-closed-beta-access-and-personal-workspace.md) — closed-beta admission + Better Auth human identity + standards-based **public remote MCP OAuth** for web-hosted clients, including PKCE/resource binding, safe CIMD, DCR compatibility, named Claude/Gemini/ChatGPT auth smokes, and exactly one internally resolved personal workspace; no permanent account-wide agent API key.
2. [`25-natural-project-discovery-and-lifecycle.md`](25-natural-project-discovery-and-lifecycle.md) — natural list/search/create/reopen/rename/archive project semantics with recent activity, no required/returned workspace ID in the ordinary personal flow, and no caller-generated opaque idempotency key in ordinary MCP create.
3. [`26-model-independent-mcp-operating-contract.md`](26-model-independent-mcp-operating-contract.md) — encode VibeEasy's cross-tool workflow in standards-compliant MCP server instructions/tool contracts so any capable client can operate the headless IDE without a hidden VibeEasy prompt or internal-ID/retry-plumbing coaching; use protocol-era-neutral discovery language and, once Task 36 lands, include recoverable local DB state.
4. [`27-per-app-preview-origins.md`](27-per-app-preview-origins.md) — isolate browser state per generated app and prove signed routing + Vite HMR WebSockets on the real preview path.
5. [`28-browser-observation.md`](28-browser-observation.md) — persistent Browser Run/CDP observation with compact bounded DOM/console/network/page-error inspection, interaction, screenshots, cursors, and explicit untrusted-content isolation from VibeEasy control/instruction metadata.
6. [`29-typescript-code-intelligence.md`](29-typescript-code-intelligence.md) — small bounded TypeScript semantic layer (`outline`, `definition`, `references`, `diagnostics`) that augments rather than replaces the shell and treats source-derived content as untrusted result data.
7. [`30-closed-beta-quotas-and-guardrails.md`](30-closed-beta-quotas-and-guardrails.md) — hard beta cost/safety limits for projects, browser sessions, deployments, command duration, bounded agent output, auth abuse surface, and Task 36 development DB snapshot size/time/retention.
8. [`36-development-d1-preview-state.md`](36-development-d1-preview-state.md) — make preview use local D1 simulation through the canonical `DB` binding with **zero real D1 provisioning**, and make `workspace.checkpoint` durably snapshot/restore local DB state together with source after physical Sandbox recreation.
9. [`31-production-d1-and-migrations.md`](31-production-d1-and-migrations.md) — provision the first real per-app D1 only during production deployment, apply exact-source migrations, keep preview data separate, and attach the canonical `DB` binding.
10. [`32-production-deployment-workflow.md`](32-production-deployment-workflow.md) — finish the existing deployment domain with durable orchestration, clean exact-SHA build, Workers for Platforms publishing, staged health verification, activation, REST/MCP transports, bounded public history, truthful `PRODUCTION_WRITE` semantics, and honest cooperative cancellation where cancel never means rollback; normal deploy input is app-level intent rather than Git/SHA/provider plumbing, and deployment uses migrations without importing Task 36 preview rows.
11. [`33-control-panel-mvp.md`](33-control-panel-mvp.md) — minimal human ownership/oversight UI for projects, live preview, development/production state, deployments, rename/archive, safe recovery, and optional vendor connection guidance; explicitly not a browser IDE or AI chat.
12. [`34-maintenance-and-reconciliation.md`](34-maintenance-and-reconciliation.md) — scheduled conservative cleanup/reconciliation for ephemeral compute, Task 36 development DB snapshots, provider resources, tombstones, orphans, and uncertain deployment/cancellation activation outcomes.
13. [`37-agent-first-api-ergonomics.md`](37-agent-first-api-ergonomics.md) — perform the **late complete-surface audit** after all beta tools exist: derivable/internal parameters, provider-ID leakage, idempotency/retry friction, result/schema bloat, tool overlap, context budget, effect/cancellation semantics, public contract drift, error recovery, and cross-client project selection. Reuse/extend Tasks 38–40 schema/contract inventory and Task 39 AX harness rather than inventing a second evaluation path.

## P1 — Pre-beta observability completion

These remain release blockers, but intentionally happen after the major beta product flows they need to observe exist:

1. [`16-sentry-and-otel-export.md`](16-sentry-and-otel-export.md) — wire Sentry/OTel, source maps, release metadata, and alerts across the now-stable workspace, browser, deployment, maintenance, control-panel, and final agent-facing API flows.

Do not move Task 16 earlier merely because it has a lower task number. Tasks 14–15 already established the contracts later product work must use.

## P0 — Final closed-beta product acceptance

After Task 16 is wired:

1. [`35-closed-beta-product-golden-e2e.md`](35-closed-beta-product-golden-e2e.md) — prove the complete real-cloud public product path: beta user → remote MCP OAuth → minimal-context natural project discovery/create → precise source editing → live headless IDE → local-D1 preview without real D1 → source+DB checkpoint recovery after Sandbox destruction → code/browser debugging → first production D1 provisioning → lost-response/retry recovery without duplicate provider resources → failed-deploy preservation → fresh-session recovery, plus control-panel smoke and **Claude web + Gemini web + ChatGPT/OpenAI web** interoperability against the same public endpoint, including cross-host continuity.

## P1 — Final observability/release gate

Immediately before inviting testers:

1. [`17-pre-beta-observability-validation.md`](17-pre-beta-observability-validation.md) — exercise realistic workspace, exec, deployment, customer-app, and expected-error failures through the final product and prove they are diagnosable/redacted/correlated in production observability.

## Closed-beta release gate

Do not invite the cohort until all of the following are true:

```text
Task 46 auth/platform Worker separation is complete and its real-cloud auth-origin OAuth → platform-origin MCP smoke passes
Task 43 configuration/secrets simplification is complete; auth/platform/infra/test projections are least-privilege and normal workflows have one coherent config boundary
Task 12 passes against real cloud using the Task 46 topology and Task 43 configuration boundary
Task 41 testing architecture cleanup is complete and deterministic local test boundaries are enforced
Tasks 38, 40, and 39 early agent/code-architecture foundation are complete
Tasks 24–34 plus Tasks 36–37 are complete
Task 16 is complete
Task 35 passes against the configured beta environment
Task 35 proves ordinary agent flows require no workspace/user/provider IDs or caller-generated opaque idempotency keys
Task 35 proves precise source editing through the chosen model-neutral focused-edit contract
Task 35 proves lost-response/retry recovery for a durable mutation without duplicate provider resources
Task 35 proves preview DB use/recovery with zero real D1 before deployment
Task 35 proves untrusted browser/source/runtime content cannot alter VibeEasy authorization/tool/control policy
Task 35 proves consequential tool metadata and deployment cancellation semantics match actual effects/outcomes
Task 35 interoperability succeeds with Claude web, Gemini web, and ChatGPT/OpenAI web using eligible accounts/regions
Task 35 cross-host continuity succeeds on the same VibeEasy project
AX regression scenarios show no known critical agent-interface regression across the named model families/eligible clients
architecture import + normalized agent-contract + testing-convention checks are green
Task 17 observability validation passes
corepack pnpm check is green
```

A provider or vendor interoperability check that was skipped because credentials, plan eligibility, geography, or configuration were absent is not a passing release gate. Record external vendor limitations accurately and use an eligible test environment rather than changing VibeEasy's architecture around a rollout restriction.

## Explicitly post-beta unless reprioritized by evidence

The first closed beta does not require:

```text
VibeEasy-owned LLM inference/chat
permanent VibeEasy personal/API-key agent authentication
publication in every LLM vendor marketplace/directory
@vibeeasy/sdk managed runtime capability product
managed email/payments/auth
R2/KV/Queues customer capability marketplace
custom domains
team/org administration
billing/paid plans
bring-your-own GitHub repo
Git/branch UI
browser VS Code / Monaco / terminal UI
multi-language app standards
provider portability
full analytics warehouse
automatic preview-data → production-data copy
generalized checkpoint snapshots for every future binding
hidden current-project state in auth/MCP sessions
model-specific source-editing APIs
full public API versioning/migration framework
prompt-injection sanitizer claimed to make arbitrary app/web content trustworthy
generic repository-wide testing framework or shared test-utils package
```

Vendor-specific install/connect UX may be added for distribution/onboarding when useful, but it must remain an adapter over the shared public MCP/OAuth contract rather than a second platform implementation.

Do not implement a historical `dicussions/` idea merely because it exists. Promote it into a numbered task only when a current product requirement revives it.

## Live status policy

This queue, current CI results, and the code/tests are the live implementation-status sources. Do not duplicate phase percentages or "currently implemented" checklists into architecture docs; those become stale quickly.

When a task is completed, either remove/mark it complete in this queue in the same change or make the completion state unambiguous. Do not leave finished tasks looking pending indefinitely.

Historical migration notes and unresolved design explorations belong under `docs/archive/` or `dicussions/`, not here.