# Consolidated Platform Review & Remediation Plan

**Authoritative Sources Consolidated:**
1. [`reviews/implementation_review.md`](file:///Users/felix/Workspace/vibeeasy/platform/reviews/implementation_review.md) — Comprehensive Master Implementation Review (Tasks 00 to 14)
2. [`reviews/workflow.md`](file:///Users/felix/Workspace/vibeeasy/platform/reviews/workflow.md) — Deployment, Fencing, Lease & Worker Runtime Audit (Consolidated & archived)
3. [`reviews/api.md`](file:///Users/felix/Workspace/vibeeasy/platform/reviews/api.md) — REST API, MCP Server, Identity & Error Contract Audit (Consolidated & archived)
4. [`AGENTS.md`](file:///Users/felix/Workspace/vibeeasy/platform/AGENTS.md) — Authoritative System Operating Contract

---

## Executive Summary & Prioritization Rationale

This document unifies **all findings across Tasks 00 to 14** into an authoritative backlog ordered strictly by architectural risk and severity:

- **Tier 1: Critical (Must Fix Immediately)** — Issues causing cross-tenant data corruption/takeover, broken fencing locks, database transaction deadlocks, cross-app artifact hijacking, or silent code substitution with dummy scripts.
- **Tier 2: High (Must Fix Before Checkpoint 2)** — Issues causing stolen worker operations, lost operations on process restart, silent worker death on transient errors, non-functional cloud deployments, broken cancellations, test suite workspace destruction, or unsafe agent shortcuts.
- **Tier 3: Medium (Consistency, Reliability & Agent Contract)** — Issues causing agent confusion, idempotency inconsistencies, test false-positives, diagnostic failures, information disclosure, or unmapped HTTP 500 errors.
- **Tier 4: Low / Cleanup & Documentation** — Code deduplication, OpenAPI schema alignment, unused database columns, error guidance synchronization, and documentation corrections.

---

## Testing & Remediation Philosophy: Selective TDD

In strict accordance with `AGENTS.md` (Rules 259, 82, and 83):
> *"Tests favor large realistic critical paths over duplicated mocked tests."*  
> *"More tests are not automatically more confidence... Do not chase coverage percentage with meaningless tests."*

We divide remediation into two explicit engineering strategies:

1. **🧪 TDD (Test First — Defect Reproduction)**: Mandatory for concurrency bugs, lease fencing, transaction deadlocks, cross-tenant isolation leaks, and state machine failures. For these issues, writing a failing reproduction test *first* proves that the failure mode exists in the runtime and ensures permanent regression prevention.
2. **⚡ Fix & Verify (Direct Implementation & Verification)**: Applied to deterministic refactoring, code deduplication, security bindings, schema alignment, and documentation updates. These are directly implemented and verified against the comprehensive Testcontainers test suite and compiler checks without artificial ceremony.

---

## Master Priority Task Index

| Priority | Task ID | Subsystem | Issue Summary | Strategy | Primary Target Files |
|---|---|---|---|:---:|---|
| 🚨 **CRITICAL** | [**TASK-R01**](#task-r01-fix-cross-tenant-cloudflare-resource-collision-via-uuidv7-prefix-truncation) | Multitenancy / Cloudflare | Fix UUIDv7 prefix collision overwriting cross-tenant scripts & D1 DBs | 🧪 **TDD** | [`deployments/workflow.go:259`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L259), [`providers/cloudflare/d1.go:15`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/d1.go#L15) |
| 🚨 **CRITICAL** | [**TASK-R02**](#task-r02-prevent-stale-workers-from-clearing-newer-environment-locks-on-failure) | Fencing / Concurrency | Prevent stale workers from clearing newer environment locks on failure | 🧪 **TDD** | [`deployments/workflow.go:392`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L392) |
| 🚨 **CRITICAL** | [**TASK-R03**](#task-r03-atomically-commit-operation-completion-deployment-status-and-environment-unlock) | Operations / Transactions | Atomically commit completion, deployment status, and environment unlock | 🧪 **TDD** | [`deployments/workflow.go:320`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L320), [`operations/store.go:44`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/store.go#L44) |
| 🚨 **CRITICAL** | [**TASK-R04**](#task-r04-fix-cross-app-artifact-deduplication-breaking-deployment-ownership) | Artifacts / Multitenancy | Fix cross-app artifact deduplication breaking deployment ownership | 🧪 **TDD** | [`artifacts/service.go:83`](file:///Users/felix/Workspace/vibeeasy/platform/internal/artifacts/service.go#L83), [`deployments/service.go:125`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/service.go#L125) |
| 🚨 **CRITICAL** | [**TASK-R05**](#task-r05-stop-replacing-unreadable-worker-artifacts-with-fabricated-ok-script) | Deployments / Safety | Stop replacing unreadable worker artifacts with fabricated "OK" script | 🧪 **TDD** | [`deployments/workflow.go:247`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L247) |
| ⚠️ **HIGH** | [**TASK-R06**](#task-r06-implement-managed-lease-heartbeat-loop-during-workflow-execution) | Worker Runtime | Implement managed lease heartbeat loop during workflow execution | 🧪 **TDD** | [`worker/consumer.go:92`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/consumer.go#L92), [`worker/lease.go:49`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/lease.go#L49) |
| ⚠️ **HIGH** | [**TASK-R07**](#task-r07-implement-background-recovery-scanner--stop-eagerly-acking-lease-errors) | Worker Runtime | Implement background recovery scanner & stop eagerly ACKing lease errors | 🧪 **TDD** | [`worker/engine.go:56`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/engine.go#L56), [`worker/consumer.go:65`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/consumer.go#L65) |
| ⚠️ **HIGH** | [**TASK-R08**](#task-r08-supervise-worker-loop-errors-to-prevent-silent-worker-process-hanging) | Worker Runtime | Supervise worker loop errors to prevent silent worker process hanging | 🧪 **TDD** | [`platform/queue/dev_queue.go:99`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/queue/dev_queue.go#L99), [`worker/engine.go:70`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/engine.go#L70) |
| ⚠️ **HIGH** | [**TASK-R09**](#task-r09-attach-script-body-and-d1-bindings-in-cloudflare-wfp-dispatch-adapter) | Cloudflare WfP | Attach script body and D1 bindings in WfP dispatch adapter | ⚡ **Fix & Verify** | [`providers/cloudflare/dispatch.go:27`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/dispatch.go#L27) |
| ⚠️ **HIGH** | [**TASK-R10**](#task-r10-unify-migration-ledger-engine-and-remove-duplicate-logic-in-fakeclient) | Migrations / DRY | Unify migration ledger checking between `migrations.go` and `FakeClient` | ⚡ **Fix & Verify** | [`providers/cloudflare/migrations.go:107`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/migrations.go#L107), [`fake_client.go:124`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/fake_client.go#L124) |
| ⚠️ **HIGH** | [**TASK-R11**](#task-r11-remove-or-properly-implement-dangerous-sandboxreset-mcp-tool) | MCP / Operations | Remove or properly implement dangerous `sandbox.reset` tool | ⚡ **Fix & Verify** | [`mcp/tools_deploy.go:60`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_deploy.go#L60), [`deployments/service.go`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/service.go) |
| ⚠️ **HIGH** | [**TASK-R12**](#task-r12-implement-fenced-safe-operation-cancellation) | Operations / Workflows | Implement atomic, fenced cancellation transition for running workflows | 🧪 **TDD** | [`deployments/workflow.go:373`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L373), [`operations/service.go:63`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/service.go#L63) |
| ⚠️ **HIGH** | [**TASK-R13**](#task-r13-persist-failure-details-on-operations-and-mark-failed-deployments) | Operations / Diagnostics | Persist failure details on operations and mark failed deployments | 🧪 **TDD** | [`deployments/workflow.go:392`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L392), [`operations/store.go:46`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/store.go#L46) |
| ⚠️ **HIGH** | [**TASK-R14**](#task-r14-bind-local-development-api-to-loopback-127001--restrict-dev-auth) | Security / DX | Bind local dev API to `127.0.0.1` and guard development auth tokens | ⚡ **Fix & Verify** | [`cmd/api/main.go:73`](file:///Users/felix/Workspace/vibeeasy/platform/cmd/api/main.go#L73), [`platform/identity/dev_auth.go:73`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/identity/dev_auth.go#L73) |
| ⚠️ **HIGH** | [**TASK-R15**](#task-r15-prevent-database-integration-tests-from-deleting-developers-local-workspace) | Testing Safety | Stop integration tests from deleting developer's local workspace | ⚡ **Fix & Verify** | [`mcp/server_test.go:29`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/server_test.go#L29), [`platform/http/http_test.go:46`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/http/http_test.go#L46) |
| ⚠️ **HIGH** | [**TASK-R16**](#task-r16-implement-real-log-retrieval-or-report-unsupported-instead-of-empty-stub) | Observability | Implement real log retrieval or report unsupported instead of empty stub | ⚡ **Fix & Verify** | [`providers/cloudflare/logs.go:47`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/logs.go#L47) |
| ⚠️ **HIGH** | [**TASK-R17**](#task-r17-consume-normalized-provider-outcomes-in-deployment-workflow) | Providers / Resilience | Consume normalized provider outcomes (`safe_to_retry`, `needs_reconciliation`) | 🧪 **TDD** | [`deployments/workflow.go:155`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L155) |
| 🟡 **MEDIUM** | [**TASK-R18**](#task-r18-synchronize-agent-skill-skillmd-with-actual-mcp-tool-registry) | Agent Contract | Synchronize `SKILL.md` tool names and parameters with MCP implementation | ⚡ **Fix & Verify** | [`agent/skill/SKILL.md:28`](file:///Users/felix/Workspace/vibeeasy/platform/agent/skill/SKILL.md#L28) |
| 🟡 **MEDIUM** | [**TASK-R19**](#task-r19-enforce-service-level-semantic-validation-and-shared-idempotency-on-appscreate--artifactsupload) | Idempotency / Validation | Enforce service-level validation & idempotency on `apps.create` & `artifacts.upload` | 🧪 **TDD** | [`apps/service.go:38`](file:///Users/felix/Workspace/vibeeasy/platform/internal/apps/service.go#L38), [`mcp/tools_apps.go:36`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_apps.go#L36) |
| 🟡 **MEDIUM** | [**TASK-R20**](#task-r20-serialize-concurrent-same-key-requests-in-idempotencyexecute) | Idempotency | Serialize concurrent same-key requests in `idempotency.Execute` | 🧪 **TDD** | [`platform/idempotency/execute.go:70`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/idempotency/execute.go#L70) |
| 🟡 **MEDIUM** | [**TASK-R21**](#task-r21-route-log-search-through-application-service-layer) | Service Boundary | Route log search through domain application service rather than provider HTTP | ⚡ **Fix & Verify** | [`providers/cloudflare/api.go:35`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/api.go#L35), [`mcp/tools_logs.go:24`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_logs.go#L24) |
| 🟡 **MEDIUM** | [**TASK-R22**](#task-r22-fix-acceptance-test-json-tags-masking-crash-recovery-validation) | Testing Audit | Fix acceptance test JSON tags masking crash recovery validation | ⚡ **Fix & Verify** | [`tests/acceptance/crash_recovery_test.go:141`](file:///Users/felix/Workspace/vibeeasy/platform/tests/acceptance/crash_recovery_test.go#L141) |
| 🟡 **MEDIUM** | [**TASK-R23**](#task-r23-expose-created-sandbox-environment-to-http-clients) | API Quality | Return created environment from `POST /v1/apps` for client discovery | ⚡ **Fix & Verify** | [`apps/api.go:46`](file:///Users/felix/Workspace/vibeeasy/platform/internal/apps/api.go#L46), [`apps/model.go`](file:///Users/felix/Workspace/vibeeasy/platform/internal/apps/model.go) |
| 🟡 **MEDIUM** | [**TASK-R24**](#task-r24-fix-appshealth-reporting-idle-as-healthy-and-verify-appenv-binding) | Health Semantics | Fix `apps.health` reporting idle as healthy and verify app/env binding | 🧪 **TDD** | [`mcp/tools_apps.go:94`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_apps.go#L94) |
| 🟡 **MEDIUM** | [**TASK-R25**](#task-r25-stop-masking-error-causes-as-generic-error-in-mcp) | Error Design | Stop exposing internal technical error messages in MCP `FormatToolError` | ⚡ **Fix & Verify** | [`mcp/errors.go:53`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/errors.go#L53) |
| 🟡 **MEDIUM** | [**TASK-R26**](#task-r26-prevent-foreign-tenant-lookups-from-disclosing-workspace-ids) | Tenant Isolation | Prevent foreign resource denials from revealing owning workspace IDs | 🧪 **TDD** | [`platform/identity/authorization.go:16`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/identity/authorization.go#L16) |
| 🟡 **MEDIUM** | [**TASK-R27**](#task-r27-define-and-map-environment_not_found-to-prevent-http-500) | Error Design | Define and map `ENVIRONMENT_NOT_FOUND` to prevent HTTP 500 | 🧪 **TDD** | [`apperror/codes.go`](file:///Users/felix/Workspace/vibeeasy/platform/internal/apperror/codes.go), [`platform/http/errors.go:124`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/http/errors.go#L124) |
| 🟡 **MEDIUM** | [**TASK-R28**](#task-r28-propagate-request-id-through-outbox-events-and-worker-context) | Observability | Propagate Request ID through outbox events and worker context | ⚡ **Fix & Verify** | [`deployments/service.go:246`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/service.go#L246), [`worker/consumer.go:49`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/consumer.go#L49) |
| 🟡 **MEDIUM** | [**TASK-R29**](#task-r29-implement-asset-upload-phase-or-explicitly-validate-asset-stub) | Deployments | Implement asset upload phase or explicitly validate asset stub | ⚡ **Fix & Verify** | [`deployments/workflow.go:219`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L219) |
| 🟡 **MEDIUM** | [**TASK-R30**](#task-r30-enforce-per-probe-context-timeout-on-injected-http-probe-client) | Resilience | Enforce per-probe context timeout on injected HTTP probe client | 🧪 **TDD** | [`deployments/probe.go:14`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/probe.go#L14), [`cmd/worker/main.go:65`](file:///Users/felix/Workspace/vibeeasy/platform/cmd/worker/main.go#L65) |
| 🟡 **MEDIUM** | [**TASK-R31**](#task-r31-implement-backoff-and-poison-event-bounding-on-outbox-publishing) | Queue / Outbox | Implement backoff on failed outbox publishing to prevent poison loops | 🧪 **TDD** | [`worker/publisher.go:70`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/publisher.go#L70) |
| 🟡 **MEDIUM** | [**TASK-R32**](#task-r32-test-production-idempotencyexecute-with-realistic-clock) | Testing Coverage | Test production `idempotency.Execute` with realistic clock | 🧪 **TDD** | [`platform/idempotency/idempotency_test.go:91`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/idempotency/idempotency_test.go#L91) |
| 🟢 **LOW** | [**TASK-R33**](#task-r33-delete-duplicate-workeroperation-and-workeroperationstatus) | DRY / Clean Code | Delete duplicate `worker.Operation` and `worker.OperationStatus` | ⚡ **Fix & Verify** | [`worker/lease.go:18`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/lease.go#L18) |
| 🟢 **LOW** | [**TASK-R34**](#task-r34-unify-duplicate-errfencedout-sentinel-declarations) | DRY / Clean Code | Unify duplicate `ErrFencedOut` sentinel declarations | ⚡ **Fix & Verify** | [`worker/lease.go:16`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/lease.go#L16), [`operations/store.go:15`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/store.go#L15) |
| 🟢 **LOW** | [**TASK-R35**](#task-r35-align-openapi-spec-with-actual-rest-envelopes) | OpenAPI | Align OpenAPI schema field names (`byte_size`) and responses with code | ⚡ **Fix & Verify** | [`api/openapi.yaml`](file:///Users/felix/Workspace/vibeeasy/platform/api/openapi.yaml), [`api/openapi.gen.go`](file:///Users/felix/Workspace/vibeeasy/platform/api/openapi.gen.go) |
| 🟢 **LOW** | [**TASK-R36**](#task-r36-reclaim-expired-idempotency-records) | Database / Storage | Reclaim expired idempotency records | ⚡ **Fix & Verify** | [`platform/idempotency/store.go:58`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/idempotency/store.go#L58) |
| 🟢 **LOW** | [**TASK-R37**](#task-r37-explicitly-wire-or-stub-sqs-queue-adapter) | Queue / AWS | Fail explicitly or wire real AWS SDK SQS adapter | ⚡ **Fix & Verify** | [`platform/queue/sqs_queue.go:22`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/queue/sqs_queue.go#L22) |
| 🟢 **LOW** | [**TASK-R38**](#task-r38-initialize-and-utilize-durable-operation-model-metadata-fields) | Operations | Initialize and utilize durable operation retry and scheduling fields | ⚡ **Fix & Verify** | [`operations/model.go:52`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/model.go#L52) |
| 🟢 **LOW** | [**TASK-R39**](#task-r39-synchronize-next_actions-error-guidance-between-http-and-mcp) | Agent / HTTP DX | Synchronize `next_actions` error guidance between HTTP and MCP | ⚡ **Fix & Verify** | [`platform/http/errors.go:79`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/http/errors.go#L79), [`mcp/errors.go:60`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/errors.go#L60) |
| 🟢 **LOW** | [**TASK-R40**](#task-r40-update-documentation-on-post-deployment-probe-exposure) | Documentation | Update documentation to clarify post-deployment probe exposure | ⚡ **Fix & Verify** | [`docs/app-standard.md:65`](file:///Users/felix/Workspace/vibeeasy/platform/docs/app-standard.md#L65), [`docs/architecture.md:59`](file:///Users/felix/Workspace/vibeeasy/platform/docs/architecture.md#L59) |

---

# Detailed Task Specifications

---

## Tier 1: Critical (Must Fix Immediately)

### TASK-R01: Fix Cross-Tenant Cloudflare Resource Collision via UUIDv7 Prefix Truncation
- **Severity:** 🚨 Critical
- **Component:** `internal/deployments`, `internal/providers/cloudflare`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/cloudflare_naming_test.go`
- **Files:**
  - [`internal/deployments/workflow.go:259`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L259)
  - [`internal/providers/cloudflare/d1.go:15`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/d1.go#L15)
  - [`internal/providers/cloudflare/fake_client.go:49`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/fake_client.go#L49)
- **Problem:**
  Names are generated via `appID.String()[:8]`. For UUIDv7 (`0191eb73-xxxx-7xxx-...`), the first 8 hex characters represent the Unix millisecond timestamp (~65.5-second rollover). Separate apps created in different workspaces during the same minute share identical D1 databases and Worker script names. Deploying App B overwrites App A's live code and binds to App A's database.
- **TDD Reproduction Step:**
  - Write a test creating App 1 (Workspace A) and App 2 (Workspace B) within the same timestamp millisecond; assert that under existing naming logic, `DatabaseName` and `ScriptName` generate identical strings (reproducing the defect).
- **Implementation Steps:**
  1. Define a single, authoritative naming helper in `internal/providers/cloudflare/naming.go`:
     ```go
     func DatabaseName(appID uuid.UUID, envName string) string {
         return fmt.Sprintf("d1_%s_%s", id.Encode(appID), envName)
     }
     func ScriptName(appID uuid.UUID, envName string) string {
         return fmt.Sprintf("app_%s_%s", id.Encode(appID), envName)
     }
     ```
  2. Use this helper across `workflow.go`, `d1.go`, and `fake_client.go`.
- **Verification Criteria:**
  - Verify reproduction test passes with distinct databases, distinct scripts, and tenant isolation preserved.

---

### TASK-R02: Prevent Stale Workers from Clearing Newer Environment Locks on Failure
- **Severity:** 🚨 Critical
- **Component:** `internal/deployments`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/worker_fencing_test.go`
- **Files:**
  - [`internal/deployments/workflow.go:392-410`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L392-L410)
- **Problem:**
  `failOperation` executes an unconditional update `UPDATE environments SET is_busy = false, active_operation_id = NULL WHERE id = ?` without verifying lease generation or active operation ID. If Worker A's lease expires and Worker B claims generation 2, Worker A's eventual failure clears the environment lock while Worker B is actively mutating Cloudflare. A third deployment can then start concurrently. Furthermore, errors from `CheckpointStep` are discarded with `_ =`.
- **TDD Reproduction Step:**
  - Set up an environment locked by Worker A (`op_1`, generation 1). Expire the lease and have Worker B acquire generation 2 (`op_1`). Invoke `failOperation` from Worker A. Assert that Worker A's call clears Worker B's active lock (reproducing the bug).
- **Implementation Steps:**
  1. Refactor `failOperation` to verify lease fencing on `operations`.
  2. Release the environment lock conditionally:
     ```sql
     UPDATE environments 
     SET is_busy = false, active_operation_id = NULL 
     WHERE id = ? AND active_operation_id = ?;
     ```
  3. Ensure failure to fence returns an error and logs a fencing collision.
- **Verification Criteria:**
  - Run the test; assert `environments.active_operation_id` remains held by Worker B and `is_busy` remains true.

---

### TASK-R03: Atomically Commit Operation Completion, Deployment Status, and Environment Unlock
- **Severity:** 🚨 Critical
- **Component:** `internal/deployments`, `internal/operations`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/deployment_completion_test.go`
- **Files:**
  - [`internal/deployments/workflow.go:320-370`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L320-L370)
  - [`internal/operations/store.go:44`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/store.go#L44)
  - [`internal/platform/database/transaction.go:13`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/database/transaction.go#L13)
- **Problem:**
  In Phase 7 (`complete`), `workflow.go` opens an outer `RunInTx`, marks the deployment `active`, and unlocks the environment. It then calls `operationsStore.CheckpointStep`, which opens a **second, independent transaction** on `s.db`.
  - On a 1-connection pool, this deadlocks.
  - If the outer transaction fails after the inner commits, split brain occurs: the operation is `succeeded`, but the deployment is still `pending` and environment is locked.
- **TDD Reproduction Step:**
  - Configure PostgreSQL DB connection pool with `MaxOpenConns(1)` and attempt to execute Phase 7 completion; assert that execution times out / deadlocks (reproducing the issue).
- **Implementation Steps:**
  1. Update `operations.Store` to provide `CheckpointStepTx(ctx, tx bun.Tx, ...)` or accept `bun.IDB`.
  2. In `workflow.go:320-370`, pass the outer `tx` so completion, deployment activation, and environment unlock commit together atomically.
- **Verification Criteria:**
  - Run the `MaxOpenConns(1)` test; assert completion succeeds in <100ms with zero deadlocks.

---

### TASK-R04: Fix Cross-App Artifact Deduplication Breaking Deployment Ownership
- **Severity:** 🚨 Critical
- **Component:** `internal/artifacts`, `internal/deployments`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/artifact_ownership_test.go`
- **Files:**
  - [`internal/artifacts/service.go:83`](file:///Users/felix/Workspace/vibeeasy/platform/internal/artifacts/service.go#L83)
  - [`internal/deployments/service.go:125`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/service.go#L125)
- **Problem:**
  `artifacts/service.go` deduplicates artifacts by `(workspace_id, hash)`. If App 1 and App 2 in the same workspace upload identical bundles (e.g. starter templates), App 2's upload returns App 1's artifact ID (`art_...`). When the agent deploys to App 2, `deployments/service.go:125` checks `artifact.AppID == cmd.AppID` and rejects the deployment with `ARTIFACT_APP_MISMATCH`.
- **TDD Reproduction Step:**
  - Create App 1 and App 2 in Workspace A. Upload identical artifact content to both apps. Attempt to deploy App 2; assert that deployment fails with `ARTIFACT_APP_MISMATCH` (reproducing the bug).
- **Implementation Steps:**
  1. Separate blob storage deduplication (by content hash) from logical artifact entity registration (scoped per `(workspace_id, app_id, hash)`).
  2. Ensure every artifact entity is strictly bound to its own `AppID`.
- **Verification Criteria:**
  - Run the test; assert App 2 receives an artifact bound to App 2 and the deployment is accepted.

---

### TASK-R05: Stop Replacing Unreadable Worker Artifacts with Fabricated "OK" Script
- **Severity:** 🚨 Critical
- **Component:** `internal/deployments`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/artifact_safety_test.go`
- **Files:**
  - [`internal/deployments/workflow.go:247-256`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L247-L256)
- **Problem:**
  In Phase 5 (`deploy_worker`), `workflow.go` ignores archive extraction errors or missing entrypoints and falls back to:
  ```javascript
  export default { fetch() { return new Response('OK'); } };
  ```
  A corrupted artifact or bad entrypoint silently overwrites the live Cloudflare Worker with a fake "OK" script, which passes the health probe and marks the deployment successful!
- **TDD Reproduction Step:**
  - Upload an artifact archive with missing entrypoint; deploy and assert that the workflow currently succeeds and deploys dummy script (reproducing the silent corruption).
- **Implementation Steps:**
  1. Remove the fallback stub script entirely.
  2. If archive extraction fails or the entrypoint is missing, fail the step immediately with a descriptive, typed `INVALID_ARTIFACT` error.
- **Verification Criteria:**
  - Run the test; assert workflow fails in Phase 5 with `INVALID_ARTIFACT` and no Worker script is deployed.

---

## Tier 2: High (Must Fix Before Checkpoint 2)

### TASK-R06: Implement Managed Lease Heartbeat Loop During Workflow Execution
- **Severity:** ⚠️ High
- **Component:** `internal/worker`, `internal/operations`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/lease_heartbeat_test.go`
- **Files:**
  - [`internal/worker/consumer.go:92-106`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/consumer.go#L92-L106)
  - [`internal/worker/lease.go:49-51`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/lease.go#L49-L51)
  - [`internal/operations/store.go:46-51`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/store.go#L46-L51)
- **Problem:**
  `ExtendLease` is never called during execution. Operation leases and dev queue visibility are fixed at 30 seconds. If Cloudflare API calls or migrations take >30s, another worker claims the operation, leading to dual workers running the same deployment. Furthermore, `CheckpointStep` does not refresh `lease_expires_at`.
- **TDD Reproduction Step:**
  - Run a mock workflow with a 40-second execution time; assert that after 30 seconds, another worker acquires the operation lease due to lack of heartbeats.
- **Implementation Steps:**
  1. In `consumer.go`, launch a background heartbeat goroutine before invoking the workflow.
  2. Every 10 seconds, call `leaseManager.ExtendLease(ctx, opID, fence, 30*time.Second)`.
  3. If `ExtendLease` returns `ErrFencedOut`, cancel the execution context immediately to abort local work.
  4. In `CheckpointStep`, also update `lease_expires_at = NOW() + 30s`.
- **Verification Criteria:**
  - Run the 40-second test; assert lease generation is preserved and no takeover occurs.

---

### TASK-R07: Implement Background Recovery Scanner & Stop Eagerly ACKing Lease Errors
- **Severity:** ⚠️ High
- **Component:** `internal/worker`, `internal/platform/queue`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/operation_recovery_test.go`
- **Files:**
  - [`internal/worker/engine.go:56-75`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/engine.go#L56-L75)
  - [`internal/worker/consumer.go:65-72`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/consumer.go#L65-L72)
  - [`internal/platform/queue/dev_queue.go:141-147`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/queue/dev_queue.go#L141-L147)
- **Problem:**
  In `consumer.go`, any lease acquisition error returns `nil`, which ACKs the queue message. If the queue visibility timeout expires before the lease or a worker crashes, the message is permanently gone and no recovery scanner exists in `engine.go`. Expired running operations stay stranded forever.
- **TDD Reproduction Step:**
  - Insert an operation in `running` status with `lease_expires_at = NOW() - 2 minutes`; assert that currently it is never picked up by the worker engine.
- **Implementation Steps:**
  1. In `consumer.go:65-72`, return a non-nil error on transient errors so the queue message is not acknowledged.
  2. Implement an expired operation recovery scanner in `internal/worker/recovery.go`:
     ```go
     SELECT id, environment_id FROM operations 
     WHERE status = 'running' AND lease_expires_at < NOW() - INTERVAL '1 minute'
     ```
  3. Start this scanner in `internal/worker/engine.go` to re-enqueue stranded operations.
- **Verification Criteria:**
  - Run the test; assert the recovery scanner finds the expired operation, enqueues it, and a worker executes it.

---

### TASK-R08: Supervise Worker Loop Errors to Prevent Silent Worker Process Hanging
- **Severity:** ⚠️ High
- **Component:** `internal/platform/queue`, `internal/worker`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/worker_supervision_test.go`
- **Files:**
  - [`internal/platform/queue/dev_queue.go:99-105`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/queue/dev_queue.go#L99-L105)
  - [`internal/worker/engine.go:70-78`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/engine.go#L70-L78)
- **Problem:**
  `Consume` in `dev_queue.go` returns immediately on an ordinary transient DB query error. In `engine.go`, the returned error is ignored and `Engine.Start` continues waiting on `ctx.Done()`. The consumer loop has exited, so no new operations will ever be processed, yet the worker process stays alive and passes health checks.
- **TDD Reproduction Step:**
  - Inject a momentary query error during queue polling; assert that `Consume` returns, and subsequently submitted queue messages are never consumed.
- **Implementation Steps:**
  1. In `dev_queue.go:Consume`, catch transient DB errors, log them, and retry with exponential backoff rather than terminating the loop.
  2. In `engine.go`, if any worker subsystem terminates unexpectedly, cancel sibling loops and return a fatal process error.
- **Verification Criteria:**
  - Run the test; assert `dev_queue` recovers after transient DB error and processes new queue messages.

---

### TASK-R09: Attach Script Body and D1 Bindings in Cloudflare WfP Dispatch Adapter
- **Severity:** ⚠️ High
- **Component:** `internal/providers/cloudflare`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:**
  - [`internal/providers/cloudflare/dispatch.go:27-35`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/dispatch.go#L27-L35)
- **Problem:**
  In `DeployWorker`, the code assigns the script reader to `_` (`_ = reader`) and calls `c.sdk.Workers.ForPlatforms.Dispatch.Namespaces.Scripts.Update` with empty params. It never uploads the script bytes and never attaches the D1 database binding or compatibility flags. Real deployment to Cloudflare does not work.
- **Implementation Steps:**
  1. Read script bytes from `reader`.
  2. Construct a multipart payload including `metadata` (with D1 binding `DB` -> database ID, compatibility date, and compatibility flags) and the script module file.
  3. Upload the multipart payload to the Cloudflare API.
- **Verification Criteria:**
  - Unit test with `FakeClient` asserting script bytes and D1 bindings are captured and matched.

---

### TASK-R10: Unify Migration Ledger Engine and Remove Duplicate Logic in `FakeClient`
- **Severity:** ⚠️ High
- **Component:** `internal/providers/cloudflare`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:**
  - [`internal/providers/cloudflare/migrations.go:107`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/migrations.go#L107)
  - [`internal/providers/cloudflare/fake_client.go:124-175`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/fake_client.go#L124-L175)
- **Problem:**
  `getAppliedMigrations` in `migrations.go` performs a type assertion `c.sdk == nil` and rejects non-SDK clients. To work around this, `fake_client.go` duplicates 50+ lines of migration table creation, hashing, checking, and recording logic. This violates the AGENTS.md Single Source of Truth rule.
- **Implementation Steps:**
  1. Add `QuerySQL(ctx context.Context, dbID string, sql string, params ...any) ([]map[string]any, error)` to `cloudflare.Client` interface.
  2. Implement `QuerySQL` on both `SDKClient` and `FakeClient`.
  3. Rewrite `migrations.go` to execute its ledger checks and updates through `QuerySQL`, eliminating the type assertion.
  4. Delete the duplicated `ApplyMigrations` engine from `fake_client.go`.
- **Verification Criteria:**
  - Run `go test ./internal/providers/cloudflare/...`; verify all migration ledger checks pass without duplicated code.

---

### TASK-R11: Remove or Properly Implement Dangerous `sandbox.reset` MCP Tool
- **Severity:** ⚠️ High
- **Component:** `internal/mcp`, `internal/deployments`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:**
  - [`internal/mcp/tools_deploy.go:60-93`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_deploy.go#L60-L93)
  - [`internal/deployments/service.go`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/service.go)
- **Problem:**
  `sandbox.reset` executes raw SQL directly from the MCP tool handler, ignores idempotency, does not cancel active worker operations, does not fence the running lease, does not reset D1 database state, and permits concurrent mutation of the same environment.
- **Implementation Steps:**
  1. Remove `sandbox.reset` from the MCP server until an application service exists.
  2. When implemented later: wire through `deployments.Service.ResetSandbox`, which cancels active operations with fencing, drops/recreates D1 tables, and records an audit log.
- **Verification Criteria:**
  - Verify `sandbox.reset` is removed from MCP tools list and cannot be executed via MCP.

---

### TASK-R12: Implement Fenced, Safe Operation Cancellation
- **Severity:** ⚠️ High
- **Component:** `internal/deployments`, `internal/operations`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/operation_cancellation_test.go`
- **Files:**
  - [`internal/deployments/workflow.go:373-382`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L373-L382)
  - [`internal/operations/service.go:63-86`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/service.go#L63-L86)
- **Problem:**
  `checkCancellation` returns `INVALID_STATE` without setting `operation.status = 'cancelled'`, without marking the deployment `cancelled`, and without unlocking the environment. The consumer logs an error, the message is redelivered or dropped, and the environment remains permanently jammed in `is_busy = true`.
- **TDD Reproduction Step:**
  - Start a deployment operation; call `operations.Cancel`; assert that currently the environment remains locked with `is_busy = true` and subsequent deployments return `ENVIRONMENT_BUSY`.
- **Implementation Steps:**
  1. When cancellation is detected in `workflow.go`, execute an atomic cancellation transaction:
     - Verify lease fence.
     - Set `operations.status = 'cancelled'`, `completed_at = NOW()`.
     - Set `deployments.status = 'cancelled'`.
     - Set `environments.is_busy = false, active_operation_id = NULL WHERE active_operation_id = opID`.
  2. Return a clean typed error indicating successful cancellation.
- **Verification Criteria:**
  - Run the test; assert operation is `cancelled`, deployment is `cancelled`, environment lock is released, and a new deployment is immediately accepted.

---

### TASK-R13: Persist Failure Details on Operations and Mark Failed Deployments
- **Severity:** ⚠️ High
- **Component:** `internal/deployments`, `internal/operations`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/deployment_failure_test.go`
- **Files:**
  - [`internal/deployments/workflow.go:392-410`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L392-L410)
  - [`internal/operations/store.go:46-58`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/store.go#L46-L58)
- **Problem:**
  In `failOperation`, `error_code` and `error_message` are written only to the step checkpoint record. The parent `operations.error_code` and `operations.error_message` columns remain NULL. Furthermore, `deployments.status` is never updated to `failed` and remains `pending` forever. Agents inspecting operations or deployments cannot diagnose why a deployment failed.
- **TDD Reproduction Step:**
  - Trigger a deployment with a faulty migration; assert that currently `deployments.status` remains `pending` and `operations.error_code` is NULL.
- **Implementation Steps:**
  1. In `failOperation`, update `operations.error_code` and `operations.error_message`.
  2. In the same transaction, update `deployments.status = 'failed'`, `failed_at = NOW()`.
- **Verification Criteria:**
  - Run the test; assert `GET /v1/operations/:id` and `GET /v1/deployments/:id` return `failed` with descriptive error details.

---

### TASK-R14: Bind Local Development API to Loopback (`127.0.0.1`) & Restrict Dev Auth
- **Severity:** ⚠️ High
- **Component:** `cmd/api`, `internal/platform/identity`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:**
  - [`cmd/api/main.go:73`](file:///Users/felix/Workspace/vibeeasy/platform/cmd/api/main.go#L73)
  - [`internal/platform/identity/dev_auth.go:73`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/identity/dev_auth.go#L73)
- **Problem:**
  `main.go` binds `:8080` (all interfaces) by default. `dev_auth.go` accepts arbitrary `test-actor:<workspace>:<actor>:<role>` tokens. Anyone on the local network can invoke the API as an administrator and trigger deployments or query data.
- **Implementation Steps:**
  1. Default API binding to `127.0.0.1:8080`. Only bind `0.0.0.0` if `HOST` env var is explicitly configured.
  2. Guard `dev_auth` to strictly ensure it only activates when `ENV=development` and request originates from loopback.
- **Verification Criteria:**
  - Verify socket binding is restricted to `127.0.0.1:8080`.

---

### TASK-R15: Prevent Database Integration Tests from Deleting Developer's Local Workspace
- **Severity:** ⚠️ High
- **Component:** `internal/mcp`, `internal/platform/http`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:**
  - [`internal/mcp/server_test.go:29-43`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/server_test.go#L29-L43)
  - [`internal/platform/http/http_test.go:46`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/http/http_test.go#L46)
- **Problem:**
  Running `go test ./internal/mcp/...` loads `.env`, connects to the developer's PostgreSQL database (`vibeeasy_dev`), and runs `DELETE FROM workspaces WHERE id = DevWorkspaceUUID`. All local development apps and artifacts are wiped out!
- **Implementation Steps:**
  1. Refactor unit/package tests in `internal/mcp` and `internal/platform/http` to use Testcontainers or SQLite/in-memory mocks for purely non-database logic.
  2. Never execute destructive queries against the default `.env` database URL in `*_test.go`.
- **Verification Criteria:**
  - Run package tests; verify `vibeeasy_dev` workspace data remains completely untouched.

---

### TASK-R16: Implement Real Log Retrieval or Report Unsupported Instead of Empty Stub
- **Severity:** ⚠️ High
- **Component:** `internal/providers/cloudflare`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:**
  - [`internal/providers/cloudflare/logs.go:47`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/logs.go#L47)
- **Problem:**
  `SearchLogs` in `SDKClient` always returns empty `[]LogEntry{}, nil`. Both HTTP and MCP advertise functioning log search, making the diagnose/fix/redeploy acceptance path impossible.
- **Implementation Steps:**
  1. Implement Cloudflare Workers Observability API / GraphQL query scoped by `app_id`.
  2. If Cloudflare is disabled or unconfigured in local mode, return `apperror.New(apperror.CodeProviderUnavailable, "log search unavailable in local mode")` rather than pretending there are 0 logs.
- **Verification Criteria:**
  - Query logs without credentials; assert response is HTTP 503 `PROVIDER_UNAVAILABLE` rather than 200 OK with empty array.

---

### TASK-R17: Consume Normalized Provider Outcomes in Deployment Workflow
- **Severity:** ⚠️ High
- **Component:** `internal/deployments`, `internal/providers/cloudflare`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/provider_outcome_test.go`
- **Files:**
  - [`internal/deployments/workflow.go:155-276`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L155-L276)
  - [`internal/providers/cloudflare/client.go`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/client.go)
- **Problem:**
  `workflow.go` treats every provider error as terminal failure. Transient rate limits, connection timeouts, or uncertain mutations (`needs_reconciliation`) immediately unlock the environment as failed. If a Worker deploy succeeded on Cloudflare but the response timed out, another deploy can be started immediately while Cloudflare is still converging.
- **TDD Reproduction Step:**
  - Inject a retryable 429 rate-limit error into `FakeClient`; assert that currently the workflow immediately fails the deployment and unlocks the environment.
- **Implementation Steps:**
  1. Check `ProviderError.Outcome` in `workflow.go`.
  2. For `OutcomeSafeToRetry`, retry with bounded backoff.
  3. For `OutcomeNeedsReconcile`, mark operation as requiring reconciliation rather than clearing environment lock.
- **Verification Criteria:**
  - Run the test; assert workflow retries transient rate-limit errors and successfully finishes deployment.

---

## Tier 3: Medium (Consistency, Reliability & Agent Contract)

### TASK-R18: Synchronize Agent Skill (`SKILL.md`) with Actual MCP Tool Registry
- **Severity:** 🟡 Medium
- **Component:** `agent/skill`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:**
  - [`agent/skill/SKILL.md:28-60`](file:///Users/felix/Workspace/vibeeasy/platform/agent/skill/SKILL.md#L28-L60)
- **Problem:**
  `SKILL.md` documents `artifacts.create` and `artifacts.finalize` (which do not exist, real tool is `artifacts.upload`), describes `apps.health` as argument-free, omits `idempotency_key` from tool examples, and documents incorrect response shapes.
- **Implementation Steps:**
  1. Update `SKILL.md` tool names to match the exact tool definitions in `internal/mcp/`.
  2. Add `idempotency_key` to all mutating example payloads.
  3. Correct `apps.health` documentation to require `app_id` and `environment_id`.
- **Verification Criteria:**
  - Audit `SKILL.md` against tool handlers in `internal/mcp/`; assert 100% parameter and naming match.

---

### TASK-R19: Enforce Service-Level Semantic Validation and Shared Idempotency on `apps.create` & `artifacts.upload`
- **Severity:** 🟡 Medium
- **Component:** `internal/mcp`, `internal/apps`, `internal/artifacts`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/mcp_idempotency_test.go`
- **Files:**
  - [`internal/apps/service.go:38`](file:///Users/felix/Workspace/vibeeasy/platform/internal/apps/service.go#L38)
  - [`internal/mcp/tools_apps.go:36`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_apps.go#L36)
  - [`internal/mcp/tools_artifacts.go:30`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_artifacts.go#L30)
- **Problem:**
  Validation occurs in HTTP handlers, not in `apps.Service`. MCP callers can pass empty names or invalid slugs. Furthermore, `tools_apps.go` and `tools_artifacts.go` validate `IdempotencyKey` but discard it before calling services. Retrying `apps.create` returns a slug conflict instead of replaying the existing app.
- **TDD Reproduction Step:**
  - Call MCP `apps.create` with identical idempotency keys; assert that the second call fails with a slug conflict rather than returning the existing app.
- **Implementation Steps:**
  1. Move command validation (`validator.Struct`) into `apps.Service.Create`.
  2. Wrap `apps.Service.Create` and `artifacts.Service.Upload` in `idempotency.Execute`.
- **Verification Criteria:**
  - Run the test; assert second call returns the existing app entity.

---

### TASK-R20: Serialize Concurrent Same-Key Requests in `idempotency.Execute`
- **Severity:** 🟡 Medium
- **Component:** `internal/platform/idempotency`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/concurrent_idempotency_test.go`
- **Files:**
  - [`internal/platform/idempotency/execute.go:70-141`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/idempotency/execute.go#L70-L141)
- **Problem:**
  Two identical requests arriving simultaneously both find no existing key record. One proceeds to execute and locks the environment. The second encounters the locked environment and returns HTTP 409 `ENVIRONMENT_BUSY` instead of waiting and replaying the first request's result.
- **TDD Reproduction Step:**
  - Dispatch 5 concurrent requests with the same idempotency key; assert that at least one request fails with 409 `ENVIRONMENT_BUSY` instead of all replaying the winning result.
- **Implementation Steps:**
  1. Reserve the key in PostgreSQL with status `in_progress` or use PostgreSQL advisory row locks.
  2. Concurrent requests detect the `in_progress` record and wait/poll until complete, then replay the cached response.
- **Verification Criteria:**
  - Run the test; assert all 5 requests return 202 with identical operation ID.

---

### TASK-R21: Route Log Search Through Application Service Layer
- **Severity:** 🟡 Medium
- **Component:** `internal/apps`, `internal/providers/cloudflare`, `internal/mcp`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:**
  - [`internal/providers/cloudflare/api.go:35-78`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/api.go#L35-L78)
  - [`internal/mcp/tools_logs.go:24-56`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_logs.go#L24-L56)
- **Problem:**
  `internal/providers/cloudflare/api.go` hosts an HTTP route handler directly in a provider package, violating vertical slice architecture. MCP tools duplicate log query logic.
- **Implementation Steps:**
  1. Create `internal/apps/service_logs.go` with `SearchLogs(ctx, actor, appID, filter)`.
  2. Move HTTP handler into `internal/apps/api.go`.
  3. Have `internal/mcp/tools_logs.go` call `apps.Service.SearchLogs`.
  4. Delete `internal/providers/cloudflare/api.go`.
- **Verification Criteria:**
  - Assert zero HTTP handlers exist inside `internal/providers/cloudflare`.

---

### TASK-R22: Fix Acceptance Test JSON Tags Masking Crash Recovery Validation
- **Severity:** 🟡 Medium
- **Component:** `tests/acceptance`, `tests/integration`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:**
  - [`tests/acceptance/crash_recovery_test.go:141-157`](file:///Users/felix/Workspace/vibeeasy/platform/tests/acceptance/crash_recovery_test.go#L141-L157)
  - [`tests/integration/api_deploy_test.go:126`](file:///Users/felix/Workspace/vibeeasy/platform/tests/integration/api_deploy_test.go#L126)
- **Problem:**
  `crash_recovery_test.go` decodes `json:"step_name"` and checks `Output["database_id"]`. However, the API emits `json:"name"` and `Output["d1_database_id"]`. The test's checkpoint verification branch never executed, hiding potential step output bugs.
- **Implementation Steps:**
  1. Fix struct tag to `json:"name"`.
  2. Assert `Output["d1_database_id"]`.
- **Verification Criteria:**
  - Run `go test ./tests/acceptance -run TestCrashRecovery`; verify step assertion branch executes and passes.

---

### TASK-R23: Expose Created Sandbox Environment to HTTP Clients
- **Severity:** 🟡 Medium
- **Component:** `internal/apps`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:**
  - [`internal/apps/api.go:46`](file:///Users/felix/Workspace/vibeeasy/platform/internal/apps/api.go#L46)
  - [`internal/apps/model.go`](file:///Users/felix/Workspace/vibeeasy/platform/internal/apps/model.go)
- **Problem:**
  `POST /v1/apps` creates a default sandbox environment but discards it from the response envelope. Callers only receive `AppResponse` without environment IDs. Since there is no `GET /v1/apps/:id/environments` route, an HTTP client cannot discover `env_...` without out-of-band access.
- **Implementation Steps:**
  1. Include `environments: []EnvironmentResponse` in `AppResponse`, or add `GET /v1/apps/:id/environments`.
- **Verification Criteria:**
  - Send `POST /v1/apps` via HTTP; verify client receives sandbox `env_...` ID.

---

### TASK-R24: Fix `apps.health` Reporting Idle as Healthy and Verify App/Env Binding
- **Severity:** 🟡 Medium
- **Component:** `internal/mcp`, `internal/deployments`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/apps_health_test.go`
- **Files:**
  - [`internal/mcp/tools_apps.go:94`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_apps.go#L94)
- **Problem:**
  `tools_apps.go:94` returns `healthy` whenever `env.IsBusy` is false. Apps that have never been deployed or failed their deployments are reported as healthy. Furthermore, the tool ignores `app_id` and does not verify that the environment belongs to the specified app.
- **TDD Reproduction Step:**
  - Create a new app without deploying it; call MCP `apps.health`; assert that it currently reports `healthy` (reproducing the false positive).
- **Implementation Steps:**
  1. Verify `env.AppID == appID`.
  2. Check current active deployment status. If no active deployment exists, report `not_deployed`. If last deployment failed, report `unhealthy`.
- **Verification Criteria:**
  - Run the test; assert undeployed app reports `not_deployed`.

---

### TASK-R25: Stop Masking Error Causes as Generic `err.Error()` in MCP
- **Severity:** 🟡 Medium
- **Component:** `internal/mcp`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:**
  - [`internal/mcp/errors.go:53`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/errors.go#L53)
- **Problem:**
  In `mcp/errors.go:53`, unclassified errors are formatted using `err.Error()`, leaking internal database queries, filesystem paths, and connection strings to MCP agents.
- **Implementation Steps:**
  1. For unclassified errors, return safe generic message: `"An internal error occurred"`.
  2. Log the raw technical error message internally with request ID and correlation metadata.
- **Verification Criteria:**
  - Simulate unexpected error; assert MCP output contains `"An internal error occurred"` without leaking raw SQL or paths.

---

### TASK-R26: Prevent Foreign Tenant Lookups from Disclosing Workspace IDs
- **Severity:** 🟡 Medium
- **Component:** `internal/platform/identity`, `internal/apperror`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/tenant_disclosure_test.go`
- **Files:**
  - [`internal/platform/identity/authorization.go:16`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/identity/authorization.go#L16)
  - [`internal/apperror/error.go:96`](file:///Users/felix/Workspace/vibeeasy/platform/internal/apperror/error.go#L96)
- **Problem:**
  `AuthorizeWorkspaceAccess` returns `NotFound("workspace", targetWorkspaceID)`. An attacker guessing app IDs receives an error revealing the foreign workspace UUID.
- **TDD Reproduction Step:**
  - Request App 1 (Workspace A) with credentials for Workspace B; assert that the returned error message reveals Workspace A's UUID.
- **Implementation Steps:**
  1. Return `NotFound` for the requested entity (e.g. `app_... not found`) rather than revealing the workspace ID.
- **Verification Criteria:**
  - Run the test; assert response indicates `app not found` without leaking Workspace A's UUID.

---

### TASK-R27: Define and Map `ENVIRONMENT_NOT_FOUND` to Prevent HTTP 500
- **Severity:** 🟡 Medium
- **Component:** `internal/apperror`, `internal/platform/http`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/environment_error_test.go`
- **Files:**
  - [`internal/apperror/codes.go`](file:///Users/felix/Workspace/vibeeasy/platform/internal/apperror/codes.go)
  - [`internal/platform/http/errors.go:124-132`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/http/errors.go#L124-L132)
- **Problem:**
  Deploying to a nonexistent environment calls `apperror.NotFound("environment", ...)`, which produces `RESOURCE_NOT_FOUND`. Because `RESOURCE_NOT_FOUND` is not mapped in `mapAppError`, it falls through to HTTP 500 Internal Server Error.
- **TDD Reproduction Step:**
  - Send deploy request with a nonexistent `env_...` ID; assert response is HTTP 500 (reproducing the unmapped error).
- **Implementation Steps:**
  1. Add `CodeEnvironmentNotFound = "ENVIRONMENT_NOT_FOUND"`.
  2. Map `CodeEnvironmentNotFound` to HTTP 404 in `mapAppError`.
- **Verification Criteria:**
  - Run the test; assert response is HTTP 404 with code `ENVIRONMENT_NOT_FOUND`.

---

### TASK-R28: Propagate Request ID Through Outbox Events and Worker Context
- **Severity:** 🟡 Medium
- **Component:** `internal/deployments`, `internal/worker`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:**
  - [`internal/deployments/service.go:246`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/service.go#L246)
  - [`internal/worker/consumer.go:49-65`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/consumer.go#L49-L65)
- **Problem:**
  Outbox event creation passes `nil` headers, discarding `request_id`. Worker processes execute without request correlation in their structured logs.
- **Implementation Steps:**
  1. Extract `request_id` from context in `DeploySandbox` and populate `outbox.Headers["request_id"]`.
  2. Worker consumer extracts `request_id` and attaches it to `slog` context.
- **Verification Criteria:**
  - Deploy with header `Request-Id: req_test123`; verify worker log entry contains `request_id=req_test123`.

---

### TASK-R29: Implement Asset Upload Phase or Explicitly Validate Asset Stub
- **Severity:** 🟡 Medium
- **Component:** `internal/deployments`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:**
  - [`internal/deployments/workflow.go:219-231`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L219-L231)
- **Problem:**
  Phase 4 (`upload_assets`) is a stub that records a successful checkpoint without uploading any static assets to Cloudflare. Frontend builds with HTML/CSS/JS cannot be served.
- **Implementation Steps:**
  1. Extract static directory from artifact archive.
  2. Upload static assets to Cloudflare Workers Assets / KV storage.
- **Verification Criteria:**
  - Deploy artifact containing static HTML; assert static asset is available on deployed URL.

---

### TASK-R30: Enforce Per-Probe Context Timeout on Injected HTTP Probe Client
- **Severity:** 🟡 Medium
- **Component:** `internal/deployments`, `cmd/worker`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/probe_timeout_test.go`
- **Files:**
  - [`internal/deployments/probe.go:14-18`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/probe.go#L14-L18)
  - [`cmd/worker/main.go:65`](file:///Users/felix/Workspace/vibeeasy/platform/cmd/worker/main.go#L65)
- **Problem:**
  `main.go` injects `http.DefaultClient`, which has no timeout. If a deployed worker accepts the TCP socket but hangs without sending response headers, the health probe blocks indefinitely, freezing the worker consumer.
- **TDD Reproduction Step:**
  - Configure probe against a hanging test server; assert probe blocks indefinitely when `http.DefaultClient` is used.
- **Implementation Steps:**
  1. In `probe.go:Probe`, wrap each attempt in `context.WithTimeout(ctx, 5*time.Second)`.
- **Verification Criteria:**
  - Run the test; assert probe times out after 5 seconds and returns a retryable probe failure.

---

### TASK-R31: Implement Backoff and Poison-Event Bounding on Outbox Publishing
- **Severity:** 🟡 Medium
- **Component:** `internal/worker`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/outbox_backoff_test.go`
- **Files:**
  - [`internal/worker/publisher.go:70-127`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/publisher.go#L70-L127)
- **Problem:**
  Failed outbox events retry immediately every 250ms without backoff. A batch of poison events monopolizes outbox polling, starving newer valid events from being published.
- **TDD Reproduction Step:**
  - Insert a permanently failing outbox event and a subsequent valid event; assert that the failing event monopolizes the batch and delays the valid event.
- **Implementation Steps:**
  1. Add exponential backoff calculation (`next_retry_at`) for failed outbox events.
  2. Mark events exceeding max retries as dead-lettered/poison.
- **Verification Criteria:**
  - Run the test; assert newer valid events are published without starvation.

---

### TASK-R32: Test Production `idempotency.Execute` with Realistic Clock
- **Severity:** 🟡 Medium
- **Component:** `internal/platform/idempotency`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `internal/platform/idempotency/idempotency_test.go`
- **Files:**
  - [`internal/platform/idempotency/idempotency_test.go:91-125`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/idempotency/idempotency_test.go#L91-L125)
- **Problem:**
  `idempotency_test.go` tests a copied mock implementation and never invokes production `Execute`. Furthermore, it hardcodes a September 2026 clock that conflicts with real-time comparisons.
- **Implementation Steps:**
  1. Rewrite test to call production `idempotency.Execute` with Testcontainers PostgreSQL.
  2. Use `clock.Clock` interface consistently.
- **Verification Criteria:**
  - Run `go test ./internal/platform/idempotency/...`; assert production `Execute` passes all idempotency replay and expiration tests.

---

## Tier 4: Low / Cleanup & Documentation

### TASK-R33: Delete Duplicate `worker.Operation` and `worker.OperationStatus`
- **Severity:** 🟢 Low
- **Component:** `internal/worker`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:** [`internal/worker/lease.go:18-39`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/lease.go#L18-L39)
- **Action:** Delete duplicate model and status enum; import and use `operations.Operation`.

### TASK-R34: Unify Duplicate `ErrFencedOut` Sentinel Declarations
- **Severity:** 🟢 Low
- **Component:** `internal/worker`, `internal/operations`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:** [`internal/worker/lease.go:16`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/lease.go#L16), [`internal/operations/store.go:15`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/store.go#L15)
- **Action:** Retain canonical sentinel in `internal/operations` and delete copy in `internal/worker`.

### TASK-R35: Align OpenAPI Spec with Actual REST Envelopes
- **Severity:** 🟢 Low
- **Component:** `api`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:** [`api/openapi.yaml`](file:///Users/felix/Workspace/vibeeasy/platform/api/openapi.yaml), [`api/openapi.gen.go`](file:///Users/felix/Workspace/vibeeasy/platform/api/openapi.gen.go)
- **Action:** Fix `size_bytes` -> `byte_size`, add missing endpoints, wire types into responses.

### TASK-R36: Reclaim Expired Idempotency Records
- **Severity:** 🟢 Low
- **Component:** `internal/platform/idempotency`, `migrations`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:** [`internal/platform/idempotency/store.go:58`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/idempotency/store.go#L58)
- **Action:** Add periodic cleanup job or use upsert on expired records.

### TASK-R37: Explicitly Wire or Stub SQS Queue Adapter
- **Severity:** 🟢 Low
- **Component:** `internal/platform/queue`, `cmd/worker`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:** [`internal/platform/queue/sqs_queue.go:22-36`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/queue/sqs_queue.go#L22-L36), [`cmd/worker/main.go:56-61`](file:///Users/felix/Workspace/vibeeasy/platform/cmd/worker/main.go#L56-L61)
- **Action:** Return explicit error if SQS mode is selected before AWS SDK queue transport is wired.

### TASK-R38: Initialize and Utilize Durable Operation Model Metadata Fields
- **Severity:** 🟢 Low
- **Component:** `internal/operations`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:** [`internal/operations/model.go:52-56`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/model.go#L52-L56)
- **Action:** Set Bun default tags on `workflow_version`, `attempt`, `max_attempts` to avoid zero-value defaults.

### TASK-R39: Synchronize `next_actions` Error Guidance Between HTTP and MCP
- **Severity:** 🟢 Low
- **Component:** `internal/platform/http`, `internal/mcp`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:** [`internal/platform/http/errors.go:79`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/http/errors.go#L79), [`internal/mcp/errors.go:60`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/errors.go#L60)
- **Action:** Unify `next_actions` mapping into a shared helper in `internal/apperror`.

### TASK-R40: Update Architecture Documentation on Post-Deployment Probing and Rollback Semantics
- **Severity:** 🟢 Low
- **Component:** `docs`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:** [`docs/app-standard.md:65`](file:///Users/felix/Workspace/vibeeasy/platform/docs/app-standard.md#L65), [`docs/architecture.md:59`](file:///Users/felix/Workspace/vibeeasy/platform/docs/architecture.md#L59)
- **Action:** Document that Checkpoint 1 deploys user scripts immediately before probing and clarify rollback behavior.
