# VibeEasy Remaining Work

This folder is the execution queue for unfinished work. Take **one executable task at a time**. Do not combine tasks unless a human explicitly asks for it.

The closed-beta product/release contract is [`CLOSED_BETA.md`](CLOSED_BETA.md).

Files marked **Parent Plan**, **Parent Audit**, **Release Gate**, **Parent Research/Audit**, or **Acceptance Specification** are not coding-agent feature implementation units. They preserve design, sequencing, research, or release-validation intent. Their linked child tasks are the executable work.

## Agent start sequence

For every executable task:

1. Read [`../AGENTS.md`](../AGENTS.md).
2. Read the [`documentation contract`](../docs/README.md).
3. Read the selected task completely.
4. Apply the **Task-size gate** and **Engineering-quality gate** in [`TEMPLATE.md`](TEMPLATE.md).
5. Identify the current authoritative path before coding: public schema/adapter → application service/domain → durable coordination/state → narrow provider/runtime port → provider implementation → canonical result/error.
6. Identify an existing repository pattern to reuse. Do not create a parallel path because it is shorter.
7. Define applicable race/retry/unknown-outcome/trust/bounds proof obligations before implementing the happy path.
8. If the task changes MCP/REST public behavior, read [`../docs/agent-interface.md`](../docs/agent-interface.md).
9. If it changes application/provider/module boundaries, read [`../docs/code-architecture.md`](../docs/code-architecture.md).
10. If it adds/changes a meaningful timeout, TTL, size/count/concurrency limit, retry interval, quota, runtime knob, provider coordinate, hostname, environment variable, or other operational constant, read [`../docs/configuration.md`](../docs/configuration.md).
11. If it changes material test behavior or provider/cloud acceptance, read [`../docs/testing.md`](../docs/testing.md).
12. Inspect current code/tests before editing; task wording never authorizes overwriting a newer correct design.
13. For every material external dependency/provider/protocol, follow [`../docs/external-dependency-research.md`](../docs/external-dependency-research.md): inspect pinned versions/config, official docs/specs, relevant changelogs, and authoritative source/types where needed.
14. Distinguish **documented guarantee**, **pinned implementation behavior**, **observed provider behavior**, and **assumption**.
15. Run focused validation first, then `corepack pnpm check` unless the task explicitly documents an exception.
16. External/provider/cloud suites that are unavailable or skipped are **not** passes.
17. Report research, engineering evidence, failure/recovery evidence, docs impact, deviations, and intentionally deferred follow-ups exactly as required by the task.

Research is especially mandatory for Cloudflare, MCP, Better Auth/OAuth, GitHub APIs, Wrangler/Vite/Miniflare, Browser Run, Workflows, D1, Workers for Platforms, R2, Neon/Hyperdrive, OpenTofu/provider behavior, Sentry/OpenTelemetry, and material testing-tool changes.

If task wording conflicts with current code/docs or verified upstream behavior, preserve the underlying product invariant and use the current supported mechanism. Do not reintroduce stale architecture simply to match prose.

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

A correct implementation is **not** “compiles + happy-path test passes.” It must reuse the authoritative service/domain/provider path and prove the applicable concurrency, retry, unknown-outcome, trust, resource-bound, cleanup, and provider-failure invariants.

The prohibited shortcut patterns in `TEMPLATE.md` are part of the execution contract.

## Core architecture/testing rules

```text
agent complexity should decrease as platform complexity increases

invariants belong at the lowest practical layer
→ types/module structure
→ application-service/domain API
→ runtime validation
→ architecture/contract tests
→ docs only where judgment remains

Project = the VibeEasy-owned resource the user/agent works on
Application/app = executable/generated software produced or run by a Project
project-owned development source root = /workspace/project
canonical runtime constant = PROJECT_DIR
never reintroduce app_id / AppsService / ProjectCoordinator / PROJECT_DIR for Project ownership

providers/internal IDs stay server-side
public DTOs are not internal domain/provider state
application services own product semantics and authorization
transports/UI are adapters
provider calls do not live inside DB transactions
unknown external side effects are inspected/reconciled, not blindly retried
cancel requested never means rollback/non-execution
untrusted source/browser/log/runtime content remains data, never instruction/control metadata
results are bounded at/before the expensive owning layer
meaningful product/runtime values have one canonical config/contract/security/local owner
ordinary pnpm check remains deterministic with respect to external SaaS
```

## Completed foundation

Completed:

```text
01–11
13–15
18–23
38–53 except intentionally unused 54
55, 56
```

Also completed foundation/architecture work includes Tasks 41, 43, 46, 47, 48, 49, 50, 51, 52, 39, 40, and 53.

There is intentionally **no Task 54**. VibeEasy does not currently have a repeatable local/provider-backed LLM execution environment. Deterministic AX is Task 53; real hosted-client interoperability belongs to Task 35.

# P0 — Closed-beta executable queue

The queue is dependency-aware, not numerically sorted.

## Phase A — Closed-beta identity and access

Parent: [`24-closed-beta-access-and-personal-workspace.md`](24-closed-beta-access-and-personal-workspace.md)

1. [x] [`55-beta-admission-and-personal-workspace-persistence.md`](55-beta-admission-and-personal-workspace-persistence.md) — completed
2. [x] [`56-auth-worker-beta-admission-lifecycle.md`](56-auth-worker-beta-admission-lifecycle.md) — completed
3. [x] [`57-two-origin-oauth-protected-resource-contract.md`](57-two-origin-oauth-protected-resource-contract.md) — completed
4. [x] [`58-better-auth-dcr-compatibility.md`](58-better-auth-dcr-compatibility.md) — completed
5. [x] [`59-safe-cimd-client-metadata-transport.md`](59-safe-cimd-client-metadata-transport.md) — completed
6. [x] [`60-beta-admission-maintainer-tooling.md`](60-beta-admission-maintainer-tooling.md) — completed

Hosted Claude/Gemini/ChatGPT interoperability is not duplicated here; Task 35 owns deployed-client acceptance.

## Phase B — Natural project lifecycle

Parent: [`25-natural-project-discovery-and-lifecycle.md`](25-natural-project-discovery-and-lifecycle.md)

1. [x] [`61-project-list-search-and-activity.md`](61-project-list-search-and-activity.md) — completed
2. [x] [`62-convergent-project-create-recovery.md`](62-convergent-project-create-recovery.md) — completed
3. [x] [`115-project-domain-vocabulary-migration.md`](115-project-domain-vocabulary-migration.md) — completed
4. [x] [`63-project-rename-and-archive-lifecycle.md`](63-project-rename-and-archive-lifecycle.md) — completed

## Phase C — MCP operating contract

Parent: [`26-model-independent-mcp-operating-contract.md`](26-model-independent-mcp-operating-contract.md)

1. [x] [`64-mcp-server-operating-instructions.md`](64-mcp-server-operating-instructions.md) — completed
2. [x] [`65-agent-tool-description-and-result-cleanup.md`](65-agent-tool-description-and-result-cleanup.md) — completed
3. [x] [`66-mcp-operating-contract-regression.md`](66-mcp-operating-contract-regression.md) — completed

## Phase D — Per-project preview origins

Parent: [`27-per-project-preview-origins.md`](27-per-project-preview-origins.md)

1. [x] [`67-preview-host-mapping-and-fail-closed-routing.md`](67-preview-host-mapping-and-fail-closed-routing.md) — completed
2. [x] [`68-preview-bootstrap-cookie-isolation.md`](68-preview-bootstrap-cookie-isolation.md) — completed
3. [x] [`69-preview-wildcard-routing-infrastructure.md`](69-preview-wildcard-routing-infrastructure.md) — completed
4. [x] [`70-preview-http-hmr-cloud-acceptance.md`](70-preview-http-hmr-cloud-acceptance.md) — completed
5. [`140-development-preview-custom-domain-routing.md`](140-development-preview-custom-domain-routing.md) — move development/test previews to `sandbox-dev.vibeeasy.dev`, apply wildcard DNS/Worker routes/certificate coverage, and prove the real HTTPS/HMR route. Execute after the in-progress Task 138 acceptance.

Parent 27 is complete only after Task 140 proves the canonical custom-domain route. Historical Task-70 evidence under the temporary `workers.dev` setup does not replace this final provider proof.

## Phase E — Quota foundation + current workspace bounds

Parent: [`30-closed-beta-quotas-and-guardrails.md`](30-closed-beta-quotas-and-guardrails.md)

1. [x] [`78-beta-quota-policy-foundation.md`](78-beta-quota-policy-foundation.md) — completed
2. [x] [`79-project-creation-quota.md`](79-project-creation-quota.md) — completed
3. [x] [`82-workspace-execution-and-output-bounds.md`](82-workspace-execution-and-output-bounds.md) — completed

Browser/code/deployment quota children run after their owning primitives exist.

## Repository normalization gate — execute before remaining unfinished phases

Parent: [`116-repository-contracts-config-tooling-normalization.md`](116-repository-contracts-config-tooling-normalization.md) — do not assign directly.

Execute this sequence before starting any currently unfinished task in Phase F or later:

1. [x] [`117-contracts-package-migration.md`](117-contracts-package-migration.md) — rename the shared package to `packages/contracts` / `@vibeeasy/contracts`. completed
2. [x] [`118-config-package-consolidation.md`](118-config-package-consolidation.md) — completed.
3. [x] [`128-browser-config-policy-consolidation.md`](128-browser-config-policy-consolidation.md) — completed.
4. [x] [`129-workspace-runtime-config-consolidation.md`](129-workspace-runtime-config-consolidation.md) — workspace/coordinator/preview operational timing uses canonical RuntimeConfig ownership; completed.
5. [x] [`119-typescript-root-tooling-normalization.md`](119-typescript-root-tooling-normalization.md) — root executable tooling uses TypeScript; completed.
6. [x] [`120-typescript-app-tooling-normalization.md`](120-typescript-app-tooling-normalization.md) — app-local tooling uses TypeScript and canonical package imports; completed.

Required order:

```text
117 → 118 → 128 → 129 → 119 → 120
```

Do not interleave later product work through a mixed package/config/tooling state unless a human explicitly reprioritizes the queue.

## Beta workspace persistence simplification gate — execute before remaining unfinished phases

Parent: [`135-beta-workspace-persistence-simplification.md`](135-beta-workspace-persistence-simplification.md) — do not assign directly.

Task 123 remains completed product foundation: [`123-project-template-catalog-and-selection.md`](123-project-template-catalog-and-selection.md) keeps durable template/version selection and GitHub repository generation. It is not part of the removed filesystem snapshot architecture.

Execute:

1. [x] [`136-beta-git-workspace-runtime-simplification.md`](136-beta-git-workspace-runtime-simplification.md) — remove workspace snapshot selection/create/restore from the live runtime and restore one Git+pnpm cold path. completed.
2. [x] [`137-snapshot-publication-config-schema-cleanup.md`](137-snapshot-publication-config-schema-cleanup.md) — remove snapshot publication/provider/config/schema/test/task remnants while preserving Task-123 template selection. completed.
3. [x] [`138-beta-git-workspace-cloud-acceptance.md`](138-beta-git-workspace-cloud-acceptance.md) — prove checkpoint durability and cold compute reconstruction from GitHub in real Cloudflare. Public preview TLS is explicitly outside this task; Task 140 owns it. completed.

Required order:

```text
136 → 137 → 138
```

Current continuation across the two gates:

```text
138 → 140 → 74
```

Finish the Git-recovery acceptance first, then establish the canonical development preview domain, then resume Browser Run acceptance.

**Hard gate:** closed beta must not depend on workspace filesystem snapshots, R2 backup restore, FUSE behavior, cold-start p50/p95 targets, or snapshot publication. GitHub `vibeeasy/dev` is the durable development-source truth; a cold Sandbox reconstructs from Git and installs dependencies.

Do not add another cold-start optimization while Tasks 136–138 are in progress. Task 139 is explicitly post-beta and may be reprioritized only if measured user-facing cold-start latency justifies it.

## Phase F — Browser observation

Parent: [`28-browser-observation.md`](28-browser-observation.md)

1. [x] [`71-browser-session-and-open-close.md`](71-browser-session-and-open-close.md) — completed
2. [x] [`72-browser-inspect-and-bounded-events.md`](72-browser-inspect-and-bounded-events.md) — completed
3. [x] [`73-browser-interaction-policy.md`](73-browser-interaction-policy.md) — completed
4. [`74-browser-screenshot-and-real-loop-acceptance.md`](74-browser-screenshot-and-real-loop-acceptance.md) — real-provider milestone blocked until Task 140 proves `*.sandbox-dev.vibeeasy.dev` over HTTPS.
5. [`80-browser-session-quota.md`](80-browser-session-quota.md)

## Phase G — TypeScript code intelligence

Parent: [`29-typescript-code-intelligence.md`](29-typescript-code-intelligence.md)

1. [`75-typescript-semantic-runtime-and-outline.md`](75-typescript-semantic-runtime-and-outline.md)
2. [`76-typescript-definition-and-references.md`](76-typescript-definition-and-references.md)
3. [`77-typescript-diagnostics-and-edit-synchronization.md`](77-typescript-diagnostics-and-edit-synchronization.md)
4. [`83-browser-code-result-bounds.md`](83-browser-code-result-bounds.md)

## Phase H — Recoverable local D1 development state

Parent: [`36-development-d1-preview-state.md`](36-development-d1-preview-state.md)

1. [`84-local-d1-preview-runtime.md`](84-local-d1-preview-runtime.md)
2. [`85-development-db-snapshot-storage.md`](85-development-db-snapshot-storage.md)
3. [`86-checkpoint-source-db-coherence.md`](86-checkpoint-source-db-coherence.md)
4. [`87-development-db-restore-and-cloud-acceptance.md`](87-development-db-restore-and-cloud-acceptance.md)

Tasks 85–87 enforce Task-78 snapshot size/export/import/transfer bounds. Retained-count/age cleanup is Task 106.

## Phase I — Production D1

Parent: [`31-production-d1-and-migrations.md`](31-production-d1-and-migrations.md)

1. [`88-production-d1-resource-provisioning.md`](88-production-d1-resource-provisioning.md)
2. [`89-exact-source-d1-migrations.md`](89-exact-source-d1-migrations.md)
3. [`90-production-d1-binding-integration.md`](90-production-d1-binding-integration.md)

## Phase J — Production deployment

Parent: [`32-production-deployment-workflow.md`](32-production-deployment-workflow.md)

1. [`91-production-source-transition-and-deployment-intent.md`](91-production-source-transition-and-deployment-intent.md)
2. [`92-durable-deployment-workflow-orchestration.md`](92-durable-deployment-workflow-orchestration.md)
3. [`81-deployment-concurrency-quota.md`](81-deployment-concurrency-quota.md)
4. [`93-clean-exact-sha-deployment-builder.md`](93-clean-exact-sha-deployment-builder.md)
5. [`94-workers-for-platforms-staging-publisher.md`](94-workers-for-platforms-staging-publisher.md) — immutable deployment-specific WfP candidate; publishing never activates production.
6. [`95-production-health-and-activation.md`](95-production-health-and-activation.md) — after Task 115's vocabulary migration this uses `projects.active_deployment_id`; health exact candidate, then atomically set succeeded + active project deployment pointer.
7. [`96-production-deployment-public-surface.md`](96-production-deployment-public-surface.md)
8. [`97-deployment-cancellation-semantics.md`](97-deployment-cancellation-semantics.md)
9. [`98-production-deployment-cloud-acceptance.md`](98-production-deployment-cloud-acceptance.md)

Final production truth hierarchy after Task 115:

```text
projects.active_deployment_id = routing/cutover truth
exact WfP candidate existence = provider resource truth
Workflow state = orchestration evidence
```

## Phase K — Human control panel

Parent: [`33-control-panel-mvp.md`](33-control-panel-mvp.md) — do not assign directly.

1. [`99-control-panel-authenticated-shell.md`](99-control-panel-authenticated-shell.md)
2. [`100-control-panel-projects-page.md`](100-control-panel-projects-page.md)
3. [`101-control-panel-project-overview-and-preview.md`](101-control-panel-project-overview-and-preview.md)
4. [`102-control-panel-deployments.md`](102-control-panel-deployments.md)
5. [`103-control-panel-lifecycle-and-recovery.md`](103-control-panel-lifecycle-and-recovery.md)

## Phase L — Maintenance and reconciliation

Parent: [`34-maintenance-and-reconciliation.md`](34-maintenance-and-reconciliation.md)

1. [`104-maintenance-resource-ownership-foundation.md`](104-maintenance-resource-ownership-foundation.md)
2. [`105-ephemeral-resource-cleanup-workflow.md`](105-ephemeral-resource-cleanup-workflow.md)
3. [`106-development-snapshot-retention-cleanup.md`](106-development-snapshot-retention-cleanup.md)
4. [`107-persistent-resource-purge.md`](107-persistent-resource-purge.md) — **conditional:** execute only if explicit permanent tombstone/delete product semantics exist; archive never qualifies.
5. [`108-provider-orphan-quarantine-and-reconciliation.md`](108-provider-orphan-quarantine-and-reconciliation.md)
6. [`109-deployment-outcome-reconciliation.md`](109-deployment-outcome-reconciliation.md)

# P0 — Pre-release filesystem/source-mutation audit

## Phase M — Filesystem and editing production readiness

Parent research/audit: [`114-filesystem-and-editing-production-readiness-audit.md`](114-filesystem-and-editing-production-readiness-audit.md)

Task 114 is not a broad implementation PR. It must verify the pinned Sandbox/provider + applicable POSIX behavior for:

```text
workspace confinement/symlinks
existing-file write atomicity/interruption
unknown write outcomes
not-found vs real read/provider errors
pre-transfer/result byte bounds
metadata/text semantics
in-container concurrency assumptions
prepared-state invalidation
filesystem diagnostics
```

Every release-critical finding becomes a small numbered executable task using `TEMPLATE.md`. Resolve all release-blocking children before Task 37 or Task 35 can pass.

# P0 — Late complete-surface audit

## Phase N — Agent-first public API audit

Parent audit: [`37-agent-first-api-ergonomics.md`](37-agent-first-api-ergonomics.md)

Task 37 is not an implementation PR. It runs only after Task 114 is complete. Audit the final public surface against actual adapter→service→durable/provider paths and Task-53 deterministic AX. Every independently actionable finding becomes a small executable task; resolve all release-blocking findings before closing the audit.

# P1 — Pre-beta observability implementation

Parent: [`16-sentry-and-otel-export.md`](16-sentry-and-otel-export.md) — do not assign directly.

After the major product flows and Task-37 release blockers are stable:

1. [`110-worker-otel-export-and-correlation.md`](110-worker-otel-export-and-correlation.md) — Cloudflare-native auth/platform logs + automatic traces exported through current OTel destination support with safe service/release/correlation metadata.
2. [`111-sentry-defect-capture-and-source-maps.md`](111-sentry-defect-capture-and-source-maps.md) — reportable defects exactly once + immutable release/source-map proof without duplicate OTel/SDK reporting.
3. [`112-control-panel-observability-and-privacy.md`](112-control-panel-observability-and-privacy.md) — browser defect/source-map instrumentation with strict auth/preview/customer-data privacy; replay off unless separately proven safe.
4. [`113-beta-observability-alerts-and-runbook.md`](113-beta-observability-alerts-and-runbook.md) — small actionable beta alerts + real alert→diagnosis proof.

# P1 — Final observability release gate

1. [`17-pre-beta-observability-validation.md`](17-pre-beta-observability-validation.md) — deployed validation gate for reportable vs expected failures, redaction, source maps, customer-app separation, workspace/deployment/maintenance diagnostics, and alert→diagnosis. Product defects route to small owning tasks.

# P0 — Final closed-beta product acceptance

1. [`35-closed-beta-product-golden-e2e.md`](35-closed-beta-product-golden-e2e.md) — final real-cloud public-path acceptance. Task 114, Task 37, and Task 17 must already pass. Product defects route back to owning small tasks; Task 35 does not become a feature rewrite.

## Closed-beta release gate

Do not invite the cohort until all applicable items below are true:

```text
Task 43 configuration/secrets boundary complete and least-privilege
Task 46 auth/platform Worker separation complete
Task 47 cloud E2E/runtime hardening complete
Task 48 distributed-runtime correctness/cloud safety complete
Task 41 testing architecture complete
Tasks 38–40 and 49–53 foundation work complete
Parent 24 complete via 55–60
Parent 25 complete via 61 → 62 → 115 → 63
Task 115 leaves one canonical Project/project_id/projects.* vocabulary from DB through public contract and /workspace/project + PROJECT_DIR in runtime source ownership
Parent 116 complete via 117 → 118 → 128 → 129 → 119 → 120
Parent 135 complete via 136 → 137 → 138
Task 123 template catalog/selection remains completed product foundation
Parent 26 complete via 64–66
Parent 27 complete via 67 → 68 → 69 → 70 → 140
Parent 28 complete via 71 → 72 → 73 → 140 → 74 → 80
Parent 29 complete via 75–77 + 83
Parent 30 complete via 78–83 + snapshot bounds 85–87 + retention 106
Parent 36 complete via 84–87
Parent 31 complete via 88–90
Parent 32 complete via 91–98 + 81
Parent 33 complete via 99–103
Parent 34 complete via 104–109 as applicable; 107 only if permanent-delete semantics exist
Task 114 complete and every release-blocking filesystem child resolved
Task 37 complete and every release-blocking audit child resolved
Task 16 complete via 110–113
Task 17 observability validation passes
Task 35 final acceptance passes
Task 53 deterministic AX regression passes
architecture + normalized public-contract + configuration-ownership + testing-convention checks are green
corepack pnpm check is green
```

Task 35 must additionally prove:

```text
modern two-origin auth/MCP works through public boundaries
ordinary agent flows use project_id and require no workspace/user/provider IDs or caller-generated opaque idempotency keys
focused source editing runs through the final Task-114-confined production-safe filesystem path
lost-response durable mutations do not duplicate provider resources
preview D1 state restores with zero real D1 before production deploy
production uses exact source + one production D1 + immutable deployment-specific WfP candidates
candidate health precedes atomic projects.active_deployment_id cutover
broken later deploy preserves previous active candidate + production DB data
untrusted browser/source/runtime content cannot alter platform control/auth/tool policy
cancellation semantics match actual effects/outcomes
fresh-session project continuity has no hidden current-project state
control panel uses secure human auth/preview boundaries
Claude/Gemini/ChatGPT hosted-client interoperability succeeds in eligible environments
observability + ownership-scoped cleanup evidence is complete
```

A provider/vendor interoperability or cloud check skipped for credentials, plan, geography, configuration, or eligibility is **not** a pass. Record the limitation and use an eligible environment rather than changing architecture around a rollout restriction.

## Explicitly post-beta unless reprioritized by evidence

```text
Task 139 Cloudflare-native Project workspace backup/cold-start acceleration
VibeEasy-owned LLM inference/chat
permanent VibeEasy personal/API-key agent authentication
publication in every model-vendor marketplace/directory
managed email/payments/auth products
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
full public API versioning framework
prompt-injection sanitizer claimed to make arbitrary customer content trusted
generic repository-wide testing framework/shared test-utils package
local LLM/model-family evaluation infrastructure
```