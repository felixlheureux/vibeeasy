# VibeEasy Remaining Work

This folder is the execution queue for unfinished work. Take **one executable task at a time**. Do not combine tasks unless a human explicitly asks for it.

The closed-beta product/release contract is [`CLOSED_BETA.md`](CLOSED_BETA.md). Broad numbered files marked **Parent Plan**, **Parent Audit**, **Release Gate**, or **Acceptance Specification** preserve product/design/validation intent but are **not** coding-agent feature implementation units. Their linked child tasks are the executable work.

## Agent start sequence

For every executable task:

1. Read [`../AGENTS.md`](../AGENTS.md).
2. Read the [`documentation contract`](../docs/README.md).
3. Read the selected task file completely.
4. Read and apply the **Engineering-quality gate** in [`TEMPLATE.md`](TEMPLATE.md): identify the authoritative current path, existing repository pattern, state/race/retry model, trust boundary, proof obligations, and task-specific prohibited shortcuts **before coding**.
5. If the task adds or changes MCP/REST agent-facing tools, schemas, results, retry semantics, editing primitives, tool discovery, trust/consequence semantics, cancellation, or public compatibility, read [`../docs/agent-interface.md`](../docs/agent-interface.md) before editing.
6. If the task changes application-service boundaries, public/internal types, provider adapters, broad Worker `Env` access, IDs, result/error shaping, dependency direction, or module structure, read [`../docs/code-architecture.md`](../docs/code-architecture.md) before editing.
7. If the task adds, moves, renames, configures, or materially changes tests, fixtures, mocks, test secrets/configuration, browser/provider acceptance, or test commands, read [`../docs/testing.md`](../docs/testing.md) before editing.
8. Inspect the current implementation and tests before editing; tasks describe desired outcomes, not permission to overwrite newer correct work.
9. Identify every material external dependency/protocol/provider touched by the task. If any are involved, follow [`../docs/external-dependency-research.md`](../docs/external-dependency-research.md) **before coding**: inspect pinned versions/config, research current official documentation, check relevant changelogs/migration notes, inspect authoritative source/types when needed, and reconcile differences with the product invariant. Do not implement fast-moving external behavior from model memory alone.
10. Write down concise implementation-relevant research conclusions before changing code when external behavior materially drives the task. Distinguish documented guarantee, pinned source/type behavior, observed provider behavior, and assumption.
11. Define the non-happy-path proof before writing the happy path when concurrency, provider side effects, retries, unknown outcomes, trust boundaries, or resource bounds are involved.
12. Identify documentation impact using the ownership map in `docs/README.md`.
13. Run the narrow tests listed in the task first.
14. Run `corepack pnpm check` before considering the task complete unless the task explicitly says otherwise.
15. Report exactly what passed, failed, or was skipped.
16. For tasks that triggered external research, report a concise `Research: ...` summary including authoritative sources/capabilities checked and the implementation consequence.
17. Report `Docs impact: ...` explicitly.
18. Do not weaken tests, replace real production paths with mocks, or choose a shorter parallel architecture merely to make the task superficially green.

Research is particularly mandatory for Cloudflare, MCP, Better Auth/OAuth, GitHub APIs, Wrangler/Vite/Miniflare, Neon/Hyperdrive, OpenTofu/provider behavior, OpenAI/Claude/Gemini interoperability, and material changes to Vitest/Cloudflare testing/Testcontainers/Playwright/provider-test behavior, as well as security-sensitive networking/auth/persistence/deployment work.

If a task contradicts current `AGENTS.md`, active docs, code, or verified current upstream behavior, stop treating the implementation wording as authoritative. Preserve the intended product invariant, reconcile it with the current supported mechanism, update necessary tests/docs, and report the discrepancy instead of reintroducing stale architecture or unsupported APIs.

## Task sizing + engineering-quality rule

[`TEMPLATE.md`](TEMPLATE.md) and [`../docs/task-authoring.md`](../docs/task-authoring.md) are authoritative.

Normal executable task:

```text
one dominant mergeable outcome
~30–90 minutes focused human-equivalent work in the common case
1–3 tightly coupled implementation boundaries
<=3 implementation milestones
one primary failure/recovery model
one reviewable PR-sized green diff
```

A correct implementation is not defined by “compiles + happy-path test passes.” The task must reuse the current authoritative service/domain/provider path and prove the applicable race/retry/failure/trust/bounds invariants. The prohibited shortcuts in `TEMPLATE.md` are part of the execution contract.

If a parent plan contains several independently mergeable outcomes, execute its children. **Do not implement the parent plan directly.**

## Agent-first + code/testing-architecture rule

Every beta task that adds or changes MCP/REST surface follows [`docs/agent-interface.md`](../docs/agent-interface.md).

Every task that changes domain/provider/module boundaries follows [`docs/code-architecture.md`](../docs/code-architecture.md).

Every task that adds or changes material test behavior/structure follows [`docs/testing.md`](../docs/testing.md), including the distinction between deterministic local tiers and explicit real-provider/cloud/evaluation tiers.

Core rule:

```text
agent complexity should decrease as platform complexity increases
```

Structurally:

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
unknown external side effects are inspected/reconciled rather than blindly retried
cancel requested never means rollback
public tool semantics never drift silently
common platform mechanics collapse behind semantic tools
general coding mechanics stay in Unix
agent-interface changes are evaluated with realistic deterministic AX scenarios
tests are classified by the boundary they prove, not the library that happens to run them
```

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
- [`43-centralized-secrets-and-configuration.md`](43-centralized-secrets-and-configuration.md)
- [`46-separate-auth-worker.md`](46-separate-auth-worker.md)
- [`47-cloud-e2e-runtime-hardening.md`](47-cloud-e2e-runtime-hardening.md)
- [`48-distributed-runtime-correctness-and-cloud-safety.md`](48-distributed-runtime-correctness-and-cloud-safety.md)
- [`41-testing-architecture-and-conventions.md`](41-testing-architecture-and-conventions.md)
- [`38-agent-interface-foundation.md`](38-agent-interface-foundation.md)
- [`40-architecture-enforcement-and-boundary-hardening.md`](40-architecture-enforcement-and-boundary-hardening.md)
- [`49-protocol-error-schema-hardening.md`](49-protocol-error-schema-hardening.md)
- [`50-typed-telemetry-event-contracts.md`](50-typed-telemetry-event-contracts.md)
- [`51-safe-diagnostic-error-serialization.md`](51-safe-diagnostic-error-serialization.md)
- [`52-agent-human-diagnostic-cli.md`](52-agent-human-diagnostic-cli.md)
- [`39-agent-source-editing-and-ax-evals.md`](39-agent-source-editing-and-ax-evals.md)
- [`53-deterministic-ax-harness-foundation.md`](53-deterministic-ax-harness-foundation.md)

There is intentionally **no Task 54**. The project does not currently have a repeatable local/provider-backed LLM execution environment; deterministic AX is Task 53 and real hosted-client interoperability remains Task 35.

# P0 — Closed-beta executable queue

The queue below is dependency-aware rather than numerically sorted. Parent plans 24–34 and 36 describe the broader product outcome but are not assigned directly.

## Phase A — Closed-beta identity and access

Parent: [`24-closed-beta-access-and-personal-workspace.md`](24-closed-beta-access-and-personal-workspace.md)

1. [`55-beta-admission-and-personal-workspace-persistence.md`](55-beta-admission-and-personal-workspace-persistence.md)
2. [`56-auth-worker-beta-admission-lifecycle.md`](56-auth-worker-beta-admission-lifecycle.md)
3. [`57-two-origin-oauth-protected-resource-contract.md`](57-two-origin-oauth-protected-resource-contract.md)
4. [`58-better-auth-dcr-compatibility.md`](58-better-auth-dcr-compatibility.md)
5. [`59-safe-cimd-client-metadata-transport.md`](59-safe-cimd-client-metadata-transport.md)
6. [`60-beta-admission-maintainer-tooling.md`](60-beta-admission-maintainer-tooling.md)

Hosted Claude/Gemini/ChatGPT interoperability is **not** duplicated here; Task 35 owns the real deployed-client release acceptance.

## Phase B — Natural project lifecycle

Parent: [`25-natural-project-discovery-and-lifecycle.md`](25-natural-project-discovery-and-lifecycle.md)

1. [`61-project-list-search-and-activity.md`](61-project-list-search-and-activity.md)
2. [`62-convergent-project-create-recovery.md`](62-convergent-project-create-recovery.md)
3. [`63-project-rename-and-archive-lifecycle.md`](63-project-rename-and-archive-lifecycle.md)

## Phase C — MCP operating contract

Parent: [`26-model-independent-mcp-operating-contract.md`](26-model-independent-mcp-operating-contract.md)

1. [`64-mcp-server-operating-instructions.md`](64-mcp-server-operating-instructions.md)
2. [`65-agent-tool-description-and-result-cleanup.md`](65-agent-tool-description-and-result-cleanup.md)
3. [`66-mcp-operating-contract-regression.md`](66-mcp-operating-contract-regression.md)

## Phase D — Per-app preview origins

Parent: [`27-per-app-preview-origins.md`](27-per-app-preview-origins.md)

1. [`67-preview-host-mapping-and-fail-closed-routing.md`](67-preview-host-mapping-and-fail-closed-routing.md)
2. [`68-preview-bootstrap-cookie-isolation.md`](68-preview-bootstrap-cookie-isolation.md)
3. [`69-preview-wildcard-routing-infrastructure.md`](69-preview-wildcard-routing-infrastructure.md)
4. [`70-preview-http-hmr-cloud-acceptance.md`](70-preview-http-hmr-cloud-acceptance.md)

## Phase E — Beta guardrail foundation and existing workspace bounds

Parent: [`30-closed-beta-quotas-and-guardrails.md`](30-closed-beta-quotas-and-guardrails.md)

1. [`78-beta-quota-policy-foundation.md`](78-beta-quota-policy-foundation.md)
2. [`79-project-creation-quota.md`](79-project-creation-quota.md)
3. [`82-workspace-execution-and-output-bounds.md`](82-workspace-execution-and-output-bounds.md)

Browser/code/deployment quota children execute after their owning product surfaces exist.

## Phase F — Browser observation

Parent: [`28-browser-observation.md`](28-browser-observation.md)

1. [`71-browser-session-and-open-close.md`](71-browser-session-and-open-close.md)
2. [`80-browser-session-quota.md`](80-browser-session-quota.md) — cap provider session creation immediately after the session primitive exists.
3. [`72-browser-inspect-and-bounded-events.md`](72-browser-inspect-and-bounded-events.md)
4. [`73-browser-interaction-policy.md`](73-browser-interaction-policy.md)
5. [`74-browser-screenshot-and-real-loop-acceptance.md`](74-browser-screenshot-and-real-loop-acceptance.md)

## Phase G — TypeScript code intelligence

Parent: [`29-typescript-code-intelligence.md`](29-typescript-code-intelligence.md)

1. [`75-typescript-semantic-runtime-and-outline.md`](75-typescript-semantic-runtime-and-outline.md)
2. [`76-typescript-definition-and-references.md`](76-typescript-definition-and-references.md)
3. [`77-typescript-diagnostics-and-edit-synchronization.md`](77-typescript-diagnostics-and-edit-synchronization.md)
4. [`83-browser-code-result-bounds.md`](83-browser-code-result-bounds.md) — apply central Task-78 limits after Browser/Code result shapes both exist.

At this point Parent Task 30 is complete except deployment-concurrency limits and development-snapshot retention enforcement.

## Phase H — Recoverable local D1 development state

Parent: [`36-development-d1-preview-state.md`](36-development-d1-preview-state.md)

1. [`84-local-d1-preview-runtime.md`](84-local-d1-preview-runtime.md)
2. [`85-development-db-snapshot-storage.md`](85-development-db-snapshot-storage.md)
3. [`86-checkpoint-source-db-coherence.md`](86-checkpoint-source-db-coherence.md)
4. [`87-development-db-restore-and-cloud-acceptance.md`](87-development-db-restore-and-cloud-acceptance.md)

Tasks 85–87 consume/enforce Task-78 snapshot size/export/import/transfer bounds. Retained-count/age cleanup is enforced later by Task 106.

## Phase I — Production D1

Parent: [`31-production-d1-and-migrations.md`](31-production-d1-and-migrations.md)

1. [`88-production-d1-resource-provisioning.md`](88-production-d1-resource-provisioning.md)
2. [`89-exact-source-d1-migrations.md`](89-exact-source-d1-migrations.md)
3. [`90-production-d1-binding-integration.md`](90-production-d1-binding-integration.md)

## Phase J — Production deployment

Parent: [`32-production-deployment-workflow.md`](32-production-deployment-workflow.md)

1. [`91-production-source-transition-and-deployment-intent.md`](91-production-source-transition-and-deployment-intent.md)
2. [`92-durable-deployment-workflow-orchestration.md`](92-durable-deployment-workflow-orchestration.md)
3. [`81-deployment-concurrency-quota.md`](81-deployment-concurrency-quota.md) — now the durable queued/executing model exists.
4. [`93-clean-exact-sha-deployment-builder.md`](93-clean-exact-sha-deployment-builder.md)
5. [`94-workers-for-platforms-staging-publisher.md`](94-workers-for-platforms-staging-publisher.md) — publish one immutable deployment-specific WfP candidate; publishing does not activate production.
6. [`95-production-health-and-activation.md`](95-production-health-and-activation.md) — health the exact candidate, then atomically update `apps.active_deployment_id`; dynamic dispatch resolves the active candidate.
7. [`96-production-deployment-public-surface.md`](96-production-deployment-public-surface.md)
8. [`97-deployment-cancellation-semantics.md`](97-deployment-cancellation-semantics.md)
9. [`98-production-deployment-cloud-acceptance.md`](98-production-deployment-cloud-acceptance.md)

Task 81 closes the deployment-concurrency portion of Parent Task 30. Snapshot retained-count/age remains open until Task 106.

## Phase K — Human control panel

Parent: [`33-control-panel-mvp.md`](33-control-panel-mvp.md)

1. [`99-control-panel-authenticated-shell.md`](99-control-panel-authenticated-shell.md)
2. [`100-control-panel-projects-page.md`](100-control-panel-projects-page.md)
3. [`101-control-panel-project-overview-and-preview.md`](101-control-panel-project-overview-and-preview.md)
4. [`102-control-panel-deployments.md`](102-control-panel-deployments.md)
5. [`103-control-panel-lifecycle-and-recovery.md`](103-control-panel-lifecycle-and-recovery.md)

## Phase L — Maintenance and reconciliation

Parent: [`34-maintenance-and-reconciliation.md`](34-maintenance-and-reconciliation.md)

1. [`104-maintenance-resource-ownership-foundation.md`](104-maintenance-resource-ownership-foundation.md)
2. [`105-ephemeral-resource-cleanup-workflow.md`](105-ephemeral-resource-cleanup-workflow.md)
3. [`106-development-snapshot-retention-cleanup.md`](106-development-snapshot-retention-cleanup.md) — also closes Parent Task 30's snapshot retained-count/age guardrail.
4. [`107-persistent-resource-purge.md`](107-persistent-resource-purge.md) — **conditional:** execute only if explicit permanent tombstone/delete product semantics exist; archive alone never qualifies.
5. [`108-provider-orphan-quarantine-and-reconciliation.md`](108-provider-orphan-quarantine-and-reconciliation.md)
6. [`109-deployment-outcome-reconciliation.md`](109-deployment-outcome-reconciliation.md) — reconcile under the final truth hierarchy: DB active pointer = cutover truth, exact WfP candidate = resource truth, Workflow = orchestration evidence.

## Phase M — Late complete-surface audit

Parent audit: [`37-agent-first-api-ergonomics.md`](37-agent-first-api-ergonomics.md)

Task 37 is **not** an implementation PR. Run the audit against the final beta surface using actual adapter→service→provider/state paths, Task 40's normalized contract, and Task 53's deterministic AX harness. Every independently actionable finding becomes a new small numbered task following `TEMPLATE.md`; resolve all release-blocking findings before closing the audit.

Do not pre-create speculative Task-37 remediation tasks before evidence exists.

# P1 — Pre-beta observability implementation

Parent: [`16-sentry-and-otel-export.md`](16-sentry-and-otel-export.md) — **do not assign the parent directly.**

After the major beta product flows and Task-37 audit are stable, execute:

1. [`110-worker-otel-export-and-correlation.md`](110-worker-otel-export-and-correlation.md) — Cloudflare-native auth/platform logs + automatic traces → Sentry OTLP with safe service/release/correlation context.
2. [`111-sentry-defect-capture-and-source-maps.md`](111-sentry-defect-capture-and-source-maps.md) — reportable defect workflow exactly once + immutable release/source-map proof without duplicate OTel/SDK capture.
3. [`112-control-panel-observability-and-privacy.md`](112-control-panel-observability-and-privacy.md) — browser defect capture/source maps with strict auth/preview/customer-data privacy; replay off unless separately proven safe.
4. [`113-beta-observability-alerts-and-runbook.md`](113-beta-observability-alerts-and-runbook.md) — small actionable alert set + real alert→diagnosis/runbook proof.

# P1 — Final observability release gate

After Tasks 110–113:

1. [`17-pre-beta-observability-validation.md`](17-pre-beta-observability-validation.md) — deployed validation gate for reportable/expected auth/platform/control-panel failures, workspace/exec/deployment/maintenance diagnostics, redaction/source maps, customer-app separation, and real alert→diagnosis evidence. This is a validation task; product defects route back to small owning tasks.

# P0 — Final closed-beta product acceptance

After Task 17 passes:

1. [`35-closed-beta-product-golden-e2e.md`](35-closed-beta-product-golden-e2e.md) — final public-path real-cloud acceptance: admitted user → modern two-origin OAuth/MCP → natural project recovery → exact editing/HMR/local D1 → source+DB checkpoint destructive recovery → code/browser trust → exact-source production D1 + immutable WfP candidate → DB-pointer cutover → failed-deploy preservation → fresh-session/control-panel continuity → hosted Claude/Gemini/ChatGPT interoperability in eligible environments.

Task 35 is an acceptance specification, not permission to fold missing feature implementation into the golden test. Real product defects route back to the owning executable task/follow-up and the affected stage is rerun.

## Closed-beta release gate

Do not invite the cohort until all of the following are true:

```text
Task 46 auth/platform Worker separation is complete and its real-cloud auth-origin OAuth → platform-origin MCP smoke passes
Task 43 configuration/secrets simplification is complete and least-privilege
Task 47 cloud E2E/runtime hardening is complete
Task 48 distributed runtime correctness/cloud safety is complete
Task 41 testing architecture cleanup is complete
Tasks 38, 39, 40, 49, 50, 51, 52, and 53 foundation work is complete
Parent Task 24 is complete via Tasks 55–60
Parent Task 25 is complete via Tasks 61–63
Parent Task 26 is complete via Tasks 64–66
Parent Task 27 is complete via Tasks 67–70
Parent Task 28 is complete via Tasks 71–74 plus Task 80 quota enforcement
Parent Task 29 is complete via Tasks 75–77 plus Task 83 result-bound enforcement
Parent Task 30 is complete via Tasks 78–83, Tasks 85–87 snapshot size/time/transfer enforcement, and Task 106 snapshot retention enforcement
Parent Task 36 is complete via Tasks 84–87
Parent Task 31 is complete via Tasks 88–90
Parent Task 32 is complete via Tasks 91–98 plus Task 81 deployment concurrency enforcement
Parent Task 33 is complete via Tasks 99–103
Parent Task 34 is complete via Tasks 104–109 as applicable to implemented resource/lifecycle features; Task 107 is not required unless permanent-delete semantics exist
Task 37 final audit is complete and all release-blocking child findings are resolved
Task 16 parent is complete via Tasks 110–113
Task 17 observability validation passes
Task 35 passes against the configured beta environment
Task 35 proves ordinary agent flows require no workspace/user/provider IDs or caller-generated opaque idempotency keys
Task 35 proves precise source editing through the model-neutral exact focused-edit contract
Task 35 proves lost-response/retry recovery for durable mutations without duplicate provider resources
Task 35 proves preview DB use/recovery with zero real D1 before deployment
Task 35 proves production uses immutable deployment-specific WfP candidates and atomic apps.active_deployment_id cutover
Task 35 proves a broken later deployment preserves the prior production candidate + production D1 data
Task 35 proves untrusted browser/source/runtime content cannot alter VibeEasy authorization/tool/control policy
Task 35 proves consequential tool metadata and deployment cancellation semantics match actual effects/outcomes
Task 35 interoperability succeeds with Claude hosted client, Gemini hosted client, and ChatGPT/OpenAI hosted client using eligible accounts/regions
Task 35 cross-session/cross-host continuity succeeds on the same VibeEasy project
Task 53 deterministic AX regression suite passes
architecture import + normalized agent-contract + testing-convention checks are green
corepack pnpm check is green
```

A provider or vendor interoperability check that was skipped because credentials, plan eligibility, geography, or configuration were absent is **not** a passing release gate. Record external vendor limitations accurately and use an eligible test environment rather than changing VibeEasy's architecture around a rollout restriction.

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
