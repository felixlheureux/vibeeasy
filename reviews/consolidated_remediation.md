# Consolidated Platform Review & Remediation Plan

**Authoritative Sources Consolidated:**
1. [`reviews/implementation_review.md`](file:///Users/felix/Workspace/vibeeasy/platform/reviews/implementation_review.md) — Comprehensive Master Implementation Review (Tasks 00 to 14)
2. [`reviews/workflow.md`](file:///Users/felix/Workspace/vibeeasy/platform/reviews/workflow.md) — Deployment, Fencing, Lease & Worker Runtime Audit (Consolidated & archived)
3. [`reviews/api.md`](file:///Users/felix/Workspace/vibeeasy/platform/reviews/api.md) — REST API, MCP Server, Identity & Error Contract Audit (Consolidated & archived)
4. [`AGENTS.md`](file:///Users/felix/Workspace/vibeeasy/platform/AGENTS.md) — Authoritative System Operating Contract
5. [`docs/workspace-contract.md`](file:///Users/felix/Workspace/vibeeasy/platform/docs/workspace-contract.md) — Authoritative Remote Workspace & Execution Contract

---

## Executive Summary & Dependency-Ordered Execution Strategy

This remediation plan organizes all 40 verified architectural defects into **five cohesive, dependency-ordered batches**. 

Rather than tackling issues strictly by isolated severity, execution follows system dependencies:
1. **Make testing safe and trustworthy first** (preventing test suite data destruction and fixing test harnesses).
2. **Contain destructive and misleading behaviors** (resource collision, fake deployments, unauthenticated dev access).
3. **Stabilize the core worker engine and distributed lease fencing**.
4. **Fix real cloud deployment pipelines and static asset delivery**.
5. **Enforce agent contracts, strict API schemas, and automated anti-drift gates**.

```text
┌─────────────────────────────────────────────────────────┐
│ BATCH 1: Test Safety & Harness Hygiene                  │
│ R15 (protect workspace), R22 (test tags), R32 (clock)   │
└────────────────────────────┬────────────────────────────┘
                             │ ensures safe tests
┌────────────────────────────▼────────────────────────────┐
│ BATCH 2: Contain Destructive / Misleading Behaviors     │
│ R01 (naming), R05 (dummy OK script), R11 (sandbox.reset)│
│ R14 (loopback binding)                                  │
└────────────────────────────┬────────────────────────────┘
                             │ stops runtime corruption
┌────────────────────────────▼────────────────────────────┐
│ BATCH 3: Worker Fencing, Leases & Reconciliation Engine │
│ R02 (lease-fenced unlock), R03 (atomic complete),       │
│ R06 (heartbeats), R07 (scanner), R08 (loop supervision),│
│ R12 (safe cancellation), R13 (diagnostics),             │
│ R17 (provider outcome normalization)                    │
└────────────────────────────┬────────────────────────────┘
                             │ establishes reliable worker
┌────────────────────────────▼────────────────────────────┐
│ BATCH 4: Cloudflare Provider & Deployment Pipeline      │
│ R09 (multipart dispatch), R29 (WfP static assets),      │
│ R04 (artifact app scoping), R10 (migration engine)      │
└────────────────────────────┬────────────────────────────┘
                             │ proves live deployability
┌────────────────────────────▼────────────────────────────┐
│ BATCH 5: Agent Contract & Parity Gates                  │
│ R19/R20 (idempotency), R24 (active vs attempt health),  │
│ R25/R39 (error guidance), R35 (StrictServerInterface),  │
│ R18 (skill parity), R21/R23/R26-R28/R30/R31/R33/R34/R36-│
│ R38/R40 (API quality, hygiene & documentation)          │
└─────────────────────────────────────────────────────────┘
```

---

## Testing & Remediation Philosophy: Rigorous TDD

In accordance with `AGENTS.md` (Rules 259, 82, and 83):
* **🧪 TDD (Test First — Defect Reproduction):** For concurrency bugs, lease fencing, transaction deadlocks, isolation leaks, and state transitions, write a failing regression test *first*.
* **Critical Rule on Reproduction Tests:** The test must assert the **intended invariant** (which fails against current code), **never** the buggy behavior.
* **No Flaky Wall-Clock Assertions:** Deadlock and race conditions are proved through timeout bounds and failure injection, not arbitrary sub-100ms timing checks.
* **⚡ Fix & Verify:** Applied to deterministic refactoring, code deduplication, security bindings, and schema alignment, directly verified against the compiler and test suites.

---

## Master Dependency-Ordered Task Index

### Batch 1: Test Safety & Harness Hygiene
| Status | Priority | Task ID | Subsystem | Issue Summary | Strategy | Primary Target Files |
|:---:|---|---|---|---|:---:|---|
| ✅ **COMPLETED** | ⚠️ **HIGH** | [**TASK-R15**](#task-r15-prevent-database-integration-tests-from-deleting-developers-local-workspace) | Testing Safety | Stop integration tests from deleting developer's local workspace | ⚡ **Fix & Verify** | [`mcp/server_test.go:29`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/server_test.go#L29), [`platform/http/http_test.go:46`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/http/http_test.go#L46) |
| ✅ **COMPLETED** | 🟡 **MEDIUM** | [**TASK-R22**](#task-r22-fix-acceptance-test-json-tags-masking-crash-recovery-validation) | Testing Audit | Fix acceptance test JSON tags masking crash recovery validation | ⚡ **Fix & Verify** | [`tests/acceptance/crash_recovery_test.go:141`](file:///Users/felix/Workspace/vibeeasy/platform/tests/acceptance/crash_recovery_test.go#L141) |
| ✅ **COMPLETED** | 🟡 **MEDIUM** | [**TASK-R32**](#task-r32-test-production-idempotencyexecute-with-realistic-clock) | Testing Coverage | Test production `idempotency.Execute` with realistic clock | 🧪 **TDD** | [`platform/idempotency/idempotency_test.go:91`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/idempotency/idempotency_test.go#L91) |

### Batch 2: Contain Destructive / Misleading Behaviors
| Status | Priority | Task ID | Subsystem | Issue Summary | Strategy | Primary Target Files |
|:---:|---|---|---|---|:---:|---|
| ✅ **COMPLETED** | 🚨 **CRITICAL** | [**TASK-R01**](#task-r01-fix-cross-tenant-cloudflare-resource-collision-via-uuidv7-prefix-truncation) | Multitenancy / Cloudflare | Fix UUIDv7 prefix collision overwriting cross-tenant scripts & D1 DBs | 🧪 **TDD** | [`deployments/workflow.go:259`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L259), [`providers/cloudflare/d1.go:15`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/d1.go#L15) |
| ✅ **COMPLETED** | 🚨 **CRITICAL** | [**TASK-R05**](#task-r05-stop-replacing-unreadable-worker-artifacts-with-fabricated-ok-script) | Deployments / Safety | Stop replacing unreadable worker artifacts with fabricated "OK" script | 🧪 **TDD** | [`deployments/workflow.go:247`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L247) |
| ✅ **COMPLETED** | ⚠️ **HIGH** | [**TASK-R11**](#task-r11-remove-dangerous-sandboxreset-tool-formally-replaced-by-previewreset_database) | MCP / Operations | Remove dangerous `sandbox.reset` tool; formalize `preview.reset_database` | ⚡ **Fix & Verify** | [`mcp/tools_deploy.go:60`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_deploy.go#L60) |
| ✅ **COMPLETED** | ⚠️ **HIGH** | [**TASK-R14**](#task-r14-bind-local-development-api-to-loopback-127001--restrict-dev-auth) | Security / DX | Bind local dev API to `127.0.0.1` and guard development auth tokens | ⚡ **Fix & Verify** | [`cmd/api/main.go:73`](file:///Users/felix/Workspace/vibeeasy/platform/cmd/api/main.go#L73), [`platform/identity/dev_auth.go:73`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/identity/dev_auth.go#L73) |

### Batch 3: Worker Fencing, Leases & Reconciliation Engine
| Status | Priority | Task ID | Subsystem | Issue Summary | Strategy | Primary Target Files |
|:---:|---|---|---|---|:---:|---|
| ✅ **COMPLETED** | 🚨 **CRITICAL** | [**TASK-R02**](#task-r02-prevent-stale-workers-from-clearing-newer-environment-locks-on-failure) | Fencing / Concurrency | Conditionally release environment locks based on lease generation | 🧪 **TDD** | [`deployments/workflow.go:392`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L392), [`operations/store.go`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/store.go) |
| ✅ **COMPLETED** | 🚨 **CRITICAL** | [**TASK-R03**](#task-r03-atomically-commit-operation-completion-deployment-status-and-environment-unlock) | Operations / Transactions | Atomically commit completion, deployment status, and environment unlock | 🧪 **TDD** | [`deployments/workflow.go:320`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L320), [`operations/store.go:44`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/store.go#L44) |
| ✅ **COMPLETED** | ⚠️ **HIGH** | [**TASK-R06**](#task-r06-implement-managed-lease-heartbeat-loop-and-renewal-loss-halts) | Worker Runtime | Managed heartbeat loop; halt mutations on renewal failure | 🧪 **TDD** | [`worker/consumer.go:92`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/consumer.go#L92), [`worker/lease.go:49`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/lease.go#L49) |
| ✅ **COMPLETED** | ⚠️ **HIGH** | [**TASK-R07**](#task-r07-implement-background-recovery-scanner--stop-eagerly-acking-lease-errors) | Worker Runtime | Background recovery scanner & stop eagerly ACKing lease errors | 🧪 **TDD** | [`worker/engine.go:56`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/engine.go#L56), [`worker/consumer.go:65`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/consumer.go#L65) |
| ✅ **COMPLETED** | ⚠️ **HIGH** | [**TASK-R08**](#task-r08-supervise-worker-loop-errors-to-prevent-silent-worker-process-hanging) | Worker Runtime | Supervise worker loop errors to prevent silent worker process hanging | 🧪 **TDD** | [`platform/queue/dev_queue.go:99`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/queue/dev_queue.go#L99), [`worker/engine.go:70`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/engine.go#L70) |
| ✅ **COMPLETED** | ⚠️ **HIGH** | [**TASK-R12**](#task-r12-implement-fenced-safe-cancellation-respecting-in-flight-mutations) | Operations / Workflows | Fenced safe cancellation; distinguish requested vs completed | 🧪 **TDD** | [`deployments/workflow.go:373`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L373), [`operations/service.go:63`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/service.go#L63) |
| ✅ **COMPLETED** | ⚠️ **HIGH** | [**TASK-R13**](#task-r13-persist-failure-details-on-operations-and-mark-failed-deployments) | Operations / Diagnostics | Persist failure details on operations and mark failed deployments | 🧪 **TDD** | [`deployments/workflow.go:392`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L392), [`operations/store.go:46`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/store.go#L46) |
| ✅ **COMPLETED** | ⚠️ **HIGH** | [**TASK-R17**](#task-r17-consume-normalized-provider-outcomes-in-deployment-workflow) | Providers / Resilience | Consume normalized provider outcomes (`safe_to_retry`, `needs_reconciliation`) | 🧪 **TDD** | [`deployments/workflow.go:155`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L155) |

### Batch 4: Cloudflare Provider & Deployment Pipeline
| Status | Priority | Task ID | Subsystem | Issue Summary | Strategy | Primary Target Files |
|:---:|---|---|---|---|:---:|---|
| ✅ **COMPLETED** | ⚠️ **HIGH** | [**TASK-R09**](#task-r09-send-real-script-body-and-d1-bindings-in-wfp-dispatch-adapter) | Cloudflare WfP | Test & send real script body and D1 bindings in WfP adapter | 🧪 **TDD** | [`providers/cloudflare/dispatch.go:27`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/dispatch.go#L27) |
| ✅ **COMPLETED** | 🚨 **CRITICAL** | [**TASK-R29**](#task-r29-implement-cloudflare-wfp-static-assets-upload-flow) | Deployments / Frontend | Implement Cloudflare WfP static assets flow (Release Blocker for React SPA) | 🧪 **TDD** | [`deployments/workflow.go:219`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L219), [`providers/cloudflare/assets.go`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/assets.go) |
| ✅ **COMPLETED** | 🚨 **CRITICAL** | [**TASK-R04**](#task-r04-scope-logical-artifact-entities-per-workspace-app-hash) | Artifacts / Ownership | Separate blob deduplication from logical entity scoping `(workspace, app, hash)` | 🧪 **TDD** | [`artifacts/service.go:83`](file:///Users/felix/Workspace/vibeeasy/platform/internal/artifacts/service.go#L83), [`deployments/service.go:125`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/service.go#L125) |
| ✅ **COMPLETED** | ⚠️ **HIGH** | [**TASK-R10**](#task-r10-unify-migration-ledger-engine-and-remove-duplicate-logic-in-fakeclient) | Migrations / DRY | Unify migration ledger checking between `migrations.go` and `FakeClient` | ⚡ **Fix & Verify** | [`providers/cloudflare/migrations.go:107`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/migrations.go#L107), [`fake_client.go:124`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/fake_client.go#L124) |

### Batch 5: Agent Contract & Parity Gates
| Status | Priority | Task ID | Subsystem | Issue Summary | Strategy | Primary Target Files |
|:---:|---|---|---|---|:---:|---|
| ⏳ **PENDING** | 🟡 **MEDIUM** | [**TASK-R19**](#task-r19-enforce-service-level-semantic-validation-and-shared-idempotency-on-appscreate--artifactsupload) | Idempotency / Validation | Enforce service-level validation & idempotency on `apps.create` & `artifacts.upload` | 🧪 **TDD** | [`apps/service.go:38`](file:///Users/felix/Workspace/vibeeasy/platform/internal/apps/service.go#L38), [`mcp/tools_apps.go:36`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_apps.go#L36) |
| ⏳ **PENDING** | 🟡 **MEDIUM** | [**TASK-R20**](#task-r20-serialize-concurrent-same-key-requests-in-idempotencyexecute) | Idempotency | Serialize concurrent same-key requests in `idempotency.Execute` | 🧪 **TDD** | [`platform/idempotency/execute.go:70`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/idempotency/execute.go#L70) |
| ⏳ **PENDING** | 🟡 **MEDIUM** | [**TASK-R24**](#task-r24-decouple-active-deployment-health-from-latest-deployment-attempt) | Health Semantics | Report active deployment health separately from latest deployment attempt | 🧪 **TDD** | [`mcp/tools_apps.go:94`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_apps.go#L94), [`apps/service.go`](file:///Users/felix/Workspace/vibeeasy/platform/internal/apps/service.go) |
| ⏳ **PENDING** | 🟡 **MEDIUM** | [**TASK-R25**](#task-r25-stop-masking-error-causes-as-generic-error-in-mcp) | Error Design | Stop exposing internal technical error messages in MCP `FormatToolError` | ⚡ **Fix & Verify** | [`mcp/errors.go:53`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/errors.go#L53) |
| ⏳ **PENDING** | 🟡 **MEDIUM** | [**TASK-R26**](#task-r26-prevent-foreign-tenant-lookups-from-disclosing-workspace-ids) | Tenant Isolation | Prevent foreign resource denials from revealing owning workspace IDs | 🧪 **TDD** | [`platform/identity/authorization.go:16`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/identity/authorization.go#L16) |
| ⏳ **PENDING** | 🟡 **MEDIUM** | [**TASK-R27**](#task-r27-define-and-map-environment_not_found-to-prevent-http-500) | Error Design | Define and map `ENVIRONMENT_NOT_FOUND` to prevent HTTP 500 | 🧪 **TDD** | [`apperror/codes.go`](file:///Users/felix/Workspace/vibeeasy/platform/internal/apperror/codes.go), [`platform/http/errors.go:124`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/http/errors.go#L124) |
| ⏳ **PENDING** | 🟡 **MEDIUM** | [**TASK-R28**](#task-r28-propagate-request-id-through-outbox-events-and-worker-context) | Observability | Propagate Request ID through outbox events and worker context | ⚡ **Fix & Verify** | [`deployments/service.go:246`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/service.go#L246), [`worker/consumer.go:49`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/consumer.go#L49) |
| ⏳ **PENDING** | 🟡 **MEDIUM** | [**TASK-R30**](#task-r30-enforce-per-probe-context-timeout-on-injected-http-probe-client) | Resilience | Enforce per-probe context timeout on injected HTTP probe client | 🧪 **TDD** | [`deployments/probe.go:14`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/probe.go#L14), [`cmd/worker/main.go:65`](file:///Users/felix/Workspace/vibeeasy/platform/cmd/worker/main.go#L65) |
| ⏳ **PENDING** | 🟡 **MEDIUM** | [**TASK-R31**](#task-r31-implement-backoff-and-poison-event-bounding-on-outbox-publishing) | Queue / Outbox | Implement backoff on failed outbox publishing to prevent poison loops | 🧪 **TDD** | [`worker/publisher.go:70`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/publisher.go#L70) |
| ⏳ **PENDING** | 🟡 **MEDIUM** | [**TASK-R18**](#task-r18-synchronize-agent-skill-with-canonical-contract--automated-parity-test) | Agent Contract | Synchronize `SKILL.md` with canonical contract & add automated contract test | 🧪 **TDD** | [`agent/skill/SKILL.md`](file:///Users/felix/Workspace/vibeeasy/platform/agent/skill/SKILL.md), [`tests/contract/skill_parity_test.go`](file:///Users/felix/Workspace/vibeeasy/platform/tests/contract/skill_parity_test.go) |
| ⏳ **PENDING** | 🟡 **MEDIUM** | [**TASK-R21**](#task-r21-route-log-search-through-application-service-layer) | Service Boundary | Route log search through domain application service rather than provider HTTP | ⚡ **Fix & Verify** | [`providers/cloudflare/api.go:35`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/api.go#L35), [`mcp/tools_logs.go:24`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_logs.go#L24) |
| ⏳ **PENDING** | 🟡 **MEDIUM** | [**TASK-R23**](#task-r23-expose-created-sandbox-environment-to-http-clients) | API Quality | Return created environment from `POST /v1/apps` for client discovery | ⚡ **Fix & Verify** | [`apps/api.go:46`](file:///Users/felix/Workspace/vibeeasy/platform/internal/apps/api.go#L46), [`apps/model.go`](file:///Users/felix/Workspace/vibeeasy/platform/internal/apps/model.go) |
| ⏳ **PENDING** | ⚠️ **HIGH** | [**TASK-R16**](#task-r16-implement-real-log-retrieval-or-report-unsupported-instead-of-empty-stub) | Observability | Implement real log retrieval or report unsupported instead of empty stub | ⚡ **Fix & Verify** | [`providers/cloudflare/logs.go:47`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/logs.go#L47) |
| ⏳ **PENDING** | 🟢 **LOW** | [**TASK-R33**](#task-r33-delete-duplicate-workeroperation-and-workeroperationstatus) | DRY / Clean Code | Delete duplicate `worker.Operation` and `worker.OperationStatus` | ⚡ **Fix & Verify** | [`worker/lease.go:18`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/lease.go#L18) |
| ⏳ **PENDING** | 🟢 **LOW** | [**TASK-R34**](#task-r34-unify-duplicate-errfencedout-sentinel-declarations) | DRY / Clean Code | Retain canonical sentinel in `internal/operations` and delete copy in `internal/worker` | ⚡ **Fix & Verify** | [`worker/lease.go:16`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/lease.go#L16), [`operations/store.go:15`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/store.go#L15) |
| ⏳ **PENDING** | 🟢 **LOW** | [**TASK-R35**](#task-r35-implement-strictserverinterface--runtime-openapi-parity-tests) | OpenAPI | Implement `StrictServerInterface`, typed handlers & `kin-openapi` tests | 🧪 **TDD** | [`api/openapi.yaml`](file:///Users/felix/Workspace/vibeeasy/platform/api/openapi.yaml), [`tests/contract/openapi_parity_test.go`](file:///Users/felix/Workspace/vibeeasy/platform/tests/contract/openapi_parity_test.go) |
| ⏳ **PENDING** | 🟢 **LOW** | [**TASK-R36**](#task-r36-reclaim-expired-idempotency-records) | Database / Storage | Reclaim expired idempotency records | ⚡ **Fix & Verify** | [`platform/idempotency/store.go:58`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/idempotency/store.go#L58) |
| ⏳ **PENDING** | 🟢 **LOW** | [**TASK-R37**](#task-r37-explicitly-wire-or-stub-sqs-queue-adapter) | Queue / AWS | Fail explicitly or wire real AWS SDK SQS adapter | ⚡ **Fix & Verify** | [`platform/queue/sqs_queue.go:22`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/queue/sqs_queue.go#L22) |
| ⏳ **PENDING** | 🟢 **LOW** | [**TASK-R38**](#task-r38-initialize-and-utilize-durable-operation-model-metadata-fields) | Operations | Initialize and utilize durable operation retry and scheduling fields | ⚡ **Fix & Verify** | [`operations/model.go:52`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/model.go#L52) |
| ⏳ **PENDING** | 🟢 **LOW** | [**TASK-R39**](#task-r39-synchronize-next_actions-error-guidance-between-http-and-mcp) | Agent / HTTP DX | Synchronize `next_actions` error guidance between HTTP and MCP | ⚡ **Fix & Verify** | [`platform/http/errors.go:79`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/http/errors.go#L79), [`mcp/errors.go:60`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/errors.go#L60) |
| ⏳ **PENDING** | 🟢 **LOW** | [**TASK-R40**](#task-r40-update-documentation-on-post-deployment-probe-exposure) | Documentation | Update documentation to clarify post-deployment probe exposure | ⚡ **Fix & Verify** | [`docs/app-standard.md:65`](file:///Users/felix/Workspace/vibeeasy/platform/docs/app-standard.md#L65), [`docs/architecture.md:59`](file:///Users/felix/Workspace/vibeeasy/platform/docs/architecture.md#L59) |

---

# Detailed Task Specifications

---

## Batch 1: Test Safety & Harness Hygiene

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
  1. Refactor unit/package tests in `internal/mcp` and `internal/platform/http` to use Testcontainers or mock DB interfaces for purely non-database logic.
  2. Never execute destructive queries against the default `.env` database URL in `*_test.go`.
- **Verification Criteria:**
  - Run package tests; verify `vibeeasy_dev` workspace data remains completely untouched.

---

### TASK-R22: Fix Acceptance Test JSON Tags Masking Crash Recovery Validation
- **Severity:** 🟡 Medium
- **Component:** `tests/acceptance`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:**
  - [`tests/acceptance/crash_recovery_test.go:141`](file:///Users/felix/Workspace/vibeeasy/platform/tests/acceptance/crash_recovery_test.go#L141)
- **Problem:**
  Test unmarshals API responses into a struct with mismatching JSON tags, meaning field assertions check zero values (`""` or `0`), creating a false-positive passing test that does not actually validate crash recovery.
- **Implementation Steps:**
  1. Align test struct JSON tags with production REST API response envelope.
  2. Assert actual non-zero fields (`status == "succeeded"`, `current_step == "completed"`).
- **Verification Criteria:**
  - Test verifies real crash recovery semantics against PostgreSQL Testcontainers.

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
- **TDD Step:**
  - Write test targeting production `idempotency.Execute`. Assert replay returns identical response payload and expiration logic reclaims stale keys.
- **Implementation Steps:**
  1. Rewrite test to call production `idempotency.Execute` with Testcontainers PostgreSQL.
  2. Use `clock.Clock` interface consistently.
- **Verification Criteria:**
  - Run `go test ./internal/platform/idempotency/...`; assert production `Execute` passes all idempotency replay and expiration tests.

---

## Batch 2: Contain Destructive / Misleading Behaviors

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
  Names are generated via `appID.String()[:8]`. For UUIDv7, the first 8 hex characters represent the Unix millisecond timestamp. Separate apps created in different workspaces during the same minute share identical D1 databases and Worker script names.
- **TDD Reproduction Step:**
  - Write test creating App 1 (Workspace A) and App 2 (Workspace B) with consecutive UUIDv7s.
  - **Assert:** `DatabaseName(app1) != DatabaseName(app2)` and `ScriptName(app1) != ScriptName(app2)`.
  - Assert that on existing code, this test **fails** (proving collision exists).
- **Implementation Steps:**
  1. Define a single, authoritative naming helper in `internal/providers/cloudflare/naming.go` encoding the full UUID:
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
  - Reproduction test passes; distinct apps have distinct, collision-free resource names.

---

### TASK-R05: Stop Replacing Unreadable Worker Artifacts with Fabricated "OK" Script
- **Severity:** 🚨 Critical
- **Component:** `internal/deployments`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/artifact_safety_test.go`
- **Files:**
  - [`internal/deployments/workflow.go:247-256`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L247-L256)
- **Problem:**
  In Phase 5 (`deploy_worker`), `workflow.go` ignores archive extraction errors or missing entrypoints and falls back to deploying `export default { fetch() { return new Response('OK'); } };`. Corrupted artifacts silently pass health checks!
- **TDD Reproduction Step:**
  - Attempt to deploy an artifact with a corrupt tarball / missing entrypoint.
  - **Assert:** Workflow fails Phase 5 with `INVALID_ARTIFACT` error; **zero** Worker scripts are uploaded to Cloudflare.
  - Assert that on existing code, this test **fails** (proving dummy script is deployed).
- **Implementation Steps:**
  1. Remove fallback dummy script entirely.
  2. If archive extraction fails or entrypoint is missing, fail immediately with descriptive, typed `INVALID_ARTIFACT` error.
- **Verification Criteria:**
  - Test passes; corrupted artifacts reject without deploying placeholder code.

---

### TASK-R11: Remove Dangerous `sandbox.reset` Tool (Formally Replaced by `preview.reset_database`)
- **Severity:** ⚠️ High
- **Component:** `internal/mcp`, `internal/deployments`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:**
  - [`internal/mcp/tools_deploy.go:60-93`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_deploy.go#L60-L93)
- **Problem:**
  `sandbox.reset` executes raw SQL from the MCP handler, ignores idempotency, does not fence leases, and bypasses domain boundaries.
- **Implementation Steps:**
  1. Remove `sandbox.reset` immediately from MCP tool registry.
  2. The canonical contract ([`docs/workspace-contract.md`](file:///Users/felix/Workspace/vibeeasy/platform/docs/workspace-contract.md)) formalizes `preview.reset_database` (scoped to the ephemeral preview's `.data/` state) and `preview.set_revision` for code targeting.
- **Verification Criteria:**
  - `sandbox.reset` is removed from MCP tools list and cannot be called.

---

### TASK-R14: Bind Local Development API to Loopback 127.0.0.1 & Restrict Dev Auth
- **Severity:** ⚠️ High
- **Component:** `cmd/api`, `internal/platform/identity`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:**
  - [`cmd/api/main.go:73`](file:///Users/felix/Workspace/vibeeasy/platform/cmd/api/main.go#L73)
  - [`internal/platform/identity/dev_auth.go:73`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/identity/dev_auth.go#L73)
- **Problem:**
  API server binds to `0.0.0.0:8080` by default. In development mode with static dev tokens, any machine on the local network (or malicious webpage via CORS/DNS rebinding) can execute privileged operations.
- **Implementation Steps:**
  1. Default HTTP bind address in local development to `127.0.0.1:8080`.
  2. Enforce Origin validation on dev tokens to reject arbitrary cross-origin browser requests.
- **Verification Criteria:**
  - Verify server binds to `127.0.0.1`; verify foreign origins are rejected.

---

## Batch 3: Worker Fencing, Leases & Reconciliation Engine

### TASK-R02: Prevent Stale Workers from Clearing Newer Environment Locks on Failure
- **Severity:** 🚨 Critical
- **Component:** `internal/deployments`, `internal/operations`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/worker_fencing_test.go`
- **Files:**
  - [`internal/deployments/workflow.go:392-410`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L392-L410)
  - [`internal/operations/store.go`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/store.go)
- **Problem:**
  `failOperation` executes an unconditional update `UPDATE environments SET is_busy = false WHERE id = ?`. Checking `active_operation_id` is insufficient because Worker A (lease gen 1) and Worker B (lease gen 2) share the *same* operation ID. If Worker A fails late, it clears the lock while Worker B is actively mutating Cloudflare.
- **TDD Reproduction Step:**
  - Start operation `op_1` under lease generation 1 (Worker A).
  - Expire lease; Worker B takes over `op_1` under lease generation 2.
  - Invoke `failOperation` from Worker A (generation 1).
  - **Assert:** Worker A's update is rejected with `ErrFencedOut`. Environment `is_busy` remains `true` and held by Worker B.
  - Assert that on existing code, this test **fails** (Worker A clears Worker B's lock).
- **Implementation Steps:**
  1. Perform terminal failure update and environment unlock within a single transaction gated by `lease_generation`:
     ```sql
     UPDATE operations 
     SET status = 'failed', failure_reason = ?, failure_details = ?
     WHERE id = ? AND lease_generation = ?;
     ```
  2. Only if the operation update succeeds (rows affected == 1) does the worker release the environment lock.
  3. If fenced out, log warning and leave environment lock untouched.
- **Verification Criteria:**
  - Test passes; stale workers cannot unlock environments.

---

### TASK-R03: Atomically Commit Operation Completion, Deployment Status, and Environment Unlock
- **Severity:** 🚨 Critical
- **Component:** `internal/deployments`, `internal/operations`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/deployment_completion_test.go`
- **Files:**
  - [`internal/deployments/workflow.go:320-370`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L320-L370)
  - [`internal/operations/store.go:44`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/store.go#L44)
- **Problem:**
  Phase 7 (`complete`) opens an outer transaction to activate deployment, then calls `CheckpointStep`, which opens a second independent transaction. Deadlocks on 1-connection pools; split-brain occurs if outer fails after inner commits.
- **TDD Reproduction Step:**
  - Inject a database failure immediately before outer transaction commit in Phase 7.
  - **Assert:** Operation status, deployment status, and environment lock all roll back together (all remain in progress, no split-brain).
  - Configure DB pool with `MaxOpenConns(1)` and verify Phase 7 completes without deadlock.
- **Implementation Steps:**
  1. Add `CheckpointStepTx(ctx, tx bun.Tx, ...)` to `operations.Store`.
  2. Pass outer transaction so completion, deployment status, and unlock commit atomically.
- **Verification Criteria:**
  - Test passes; failure injection leaves state consistent; runs cleanly on 1-connection pool.

---

### TASK-R06: Implement Managed Lease Heartbeat Loop and Renewal-Loss Halts
- **Severity:** ⚠️ High
- **Component:** `internal/worker`, `internal/operations`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/lease_heartbeat_test.go`
- **Files:**
  - [`internal/worker/consumer.go:92-106`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/consumer.go#L92-L106)
  - [`internal/worker/lease.go:49-51`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/lease.go#L49-L51)
- **Problem:**
  `ExtendLease` is never called during execution. If Cloudflare API calls or migrations take >30s, lease expires and another worker claims the operation. Furthermore, failing to renew before expiry must halt further mutations.
- **TDD Reproduction Step:**
  - Run mock workflow lasting 45 seconds.
  - **Assert:** Lease generation remains intact and lease expiration advances past original 30s.
  - In a second test, simulate network failure causing renewal failure; **assert** worker halts issuing new mutations and cancels context.
- **Implementation Steps:**
  1. Launch background heartbeat goroutine every 10 seconds calling `ExtendLease(ctx, opID, fence, 30*time.Second)`.
  2. If renewal fails or returns `ErrFencedOut`, immediately cancel the execution context to prevent unleased mutations.
- **Verification Criteria:**
  - Long workflows retain leases; renewal loss immediately halts execution.

---

### TASK-R07: Implement Background Recovery Scanner & Stop Eagerly ACKing Lease Errors
- **Severity:** ⚠️ High
- **Component:** `internal/worker`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/worker_recovery_test.go`
- **Files:**
  - [`internal/worker/engine.go:56`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/engine.go#L56)
  - [`internal/worker/consumer.go:65`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/consumer.go#L65)
- **Problem:**
  If a worker crashes, expired operations remain orphaned in `operations` table forever if no new queue event arrives. If consumer fails to acquire lease due to transient DB error, it ACKs the message, permanently dropping the operation.
- **TDD Reproduction Step:**
  - Create an in-flight operation whose lease expired 60 seconds ago with no queue messages pending.
  - **Assert:** Background recovery loop discovers the expired operation, claims it with incremented generation, and resumes workflow.
- **Implementation Steps:**
  1. Implement periodic scanner in `engine.go` finding `status = 'running' AND lease_expires_at < NOW()`.
  2. Do not ACK queue messages on transient lease acquisition errors.
- **Verification Criteria:**
  - Orphaned operations are automatically reclaimed and resumed.

---

### TASK-R08: Supervise Worker Loop Errors to Prevent Silent Worker Process Hanging
- **Severity:** ⚠️ High
- **Component:** `internal/platform/queue`, `internal/worker`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/worker_supervision_test.go`
- **Files:**
  - [`internal/platform/queue/dev_queue.go:99`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/queue/dev_queue.go#L99)
  - [`internal/worker/engine.go:70`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/engine.go#L70)
- **Problem:**
  When `dev_queue` encounters consecutive DB connection drops, consumer loop exits but worker process stays alive, appearing healthy to Docker/systemd while processing zero work.
- **TDD Reproduction Step:**
  - Close DB connection while worker is polling; **assert** supervisor detects consumer exit and triggers controlled worker shutdown / restart signal.
- **Implementation Steps:**
  1. Supervise consumer goroutines; propagate terminal channel errors to `engine.Run(ctx)`.
- **Verification Criteria:**
  - Consumer failure terminates worker engine with descriptive error.

---

### TASK-R12: Implement Fenced, Safe Cancellation (Respecting In-Flight Mutations)
- **Severity:** ⚠️ High
- **Component:** `internal/deployments`, `internal/operations`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/operation_cancellation_test.go`
- **Files:**
  - [`internal/deployments/workflow.go:373-382`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L373-L382)
  - [`internal/operations/service.go:63-86`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/service.go#L63-L86)
- **Problem:**
  Naively marking `cancelled` and unlocking environment while an external Cloudflare API mutation is in flight can result in concurrent deployments racing on Cloudflare.
- **TDD Reproduction Step:**
  - Request cancellation while Cloudflare dispatch is in flight.
  - **Assert:** Operation records `cancellation_requested`. Environment remains locked until worker acknowledges step abort; only then is environment unlocked and status marked `cancelled`.
- **Implementation Steps:**
  1. Distinguish `cancellation_requested` from `cancelled`.
  2. Checkpoint transitions verify lease fence before clearing environment lock.
- **Verification Criteria:**
  - Environment lock remains serialized until in-flight provider mutations safely terminate.

---

### TASK-R13: Persist Failure Details on Operations and Mark Failed Deployments
- **Severity:** ⚠️ High
- **Component:** `internal/deployments`, `internal/operations`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/failure_diagnostics_test.go`
- **Files:**
  - [`internal/deployments/workflow.go:392`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L392)
  - [`internal/operations/store.go:46`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/store.go#L46)
- **Problem:**
  When a workflow fails, `failure_details` is never written to PostgreSQL. Deployments remain in `pending` status instead of transitioning to `failed`.
- **TDD Step:**
  - Trigger workflow failure in Phase 4; **assert** deployment status is `failed` and `operations.failure_details` contains structured error code and step name.
- **Implementation Steps:**
  1. Write error details into `operations.failure_details` in `failOperation`.
  2. Mark deployment `status = 'failed'` atomically.
- **Verification Criteria:**
  - Failed deployments show `failed` in REST/MCP with explicit diagnostic reasons.

---

### TASK-R17: Consume Normalized Provider Outcomes in Deployment Workflow
- **Severity:** ⚠️ High
- **Component:** `internal/deployments`, `internal/providers/cloudflare`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/provider_outcome_test.go`
- **Files:**
  - [`internal/deployments/workflow.go:155-276`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L155-L276)
- **Problem:**
  `workflow.go` treats every provider error as terminal failure. Transient rate limits immediately abort deployments. Uncertain timeouts clear the lock while mutations may still be applying.
- **TDD Step:**
  - Inject 429 rate limit from Cloudflare mock; **assert** workflow retries with backoff instead of failing.
  - Inject 504 Gateway Timeout on script upload; **assert** operation transitions to `needs_reconciliation` without unlocking environment.
- **Implementation Steps:**
  1. Inspect `ProviderError.Outcome` (`safe_to_retry`, `needs_reconciliation`, `terminal`).
  2. Bounded retries on `safe_to_retry`; halt on `needs_reconciliation`.
- **Verification Criteria:**
  - Transient provider errors retry cleanly; uncertain mutations preserve environment serialization.

---

## Batch 4: Cloudflare Provider & Deployment Pipeline

### TASK-R09: Send Real Script Body and D1 Bindings in WfP Dispatch Adapter
- **Severity:** ⚠️ High
- **Component:** `internal/providers/cloudflare`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `internal/providers/cloudflare/dispatch_test.go`
- **Files:**
  - [`internal/providers/cloudflare/dispatch.go:27-65`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/dispatch.go#L27-L65)
- **Problem:**
  Testing `FakeClient` does not verify real adapter behavior. `SDKClient.DeployWorker` in `dispatch.go` fails to construct the multipart form containing script bytes and D1 database binding metadata required by Cloudflare Workers for Platforms.
- **TDD Step:**
  - Use `httptest.Server` to mock Cloudflare API endpoint.
  - Call `SDKClient.DeployWorker`; inspect received multipart request.
  - **Assert:** Multipart request contains `metadata.json` with D1 binding configuration and form part containing exact script bytes.
- **Implementation Steps:**
  1. Construct correct multipart/form-data payload with script file and bindings metadata.
  2. Verify against HTTP test server.
- **Verification Criteria:**
  - Real SDK client produces valid multipart Cloudflare upload payloads.

---

### TASK-R29: Implement Cloudflare WfP Static Assets Upload Flow
- **Severity:** 🚨 Critical (Release Blocker for React SPA)
- **Component:** `internal/deployments`, `internal/providers/cloudflare`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/static_assets_deploy_test.go`
- **Files:**
  - [`internal/deployments/workflow.go:219-235`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L219-L235)
  - [`internal/providers/cloudflare/assets.go`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/assets.go)
- **Problem:**
  Phase 4 (`deploy_assets`) currently logs a no-op stub. Customer React SPA static assets (`dist/client/assets/*`) are never uploaded to Cloudflare, causing HTTP 404 for all CSS and client JavaScript bundles upon deployment.
- **TDD Step:**
  - Deploy an artifact containing frontend assets; **assert** Phase 4 executes asset upload and registers manifest with Cloudflare Workers for Platforms asset store.
- **Implementation Steps:**
  1. Implement Cloudflare WfP static assets upload flow (uploading client assets manifest and file hashes).
  2. Bind static assets to the deployed Worker script.
- **Verification Criteria:**
  - Full deployment uploads both Worker script and frontend static assets.

---

### TASK-R04: Scope Logical Artifact Entities Per `(workspace_id, app_id, hash)`
- **Severity:** 🚨 Critical
- **Component:** `internal/artifacts`, `internal/deployments`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/artifact_ownership_test.go`
- **Files:**
  - [`internal/artifacts/service.go:83`](file:///Users/felix/Workspace/vibeeasy/platform/internal/artifacts/service.go#L83)
  - [`internal/deployments/service.go:125`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/service.go#L125)
- **Problem:**
  `artifacts/service.go` deduplicates artifacts by `(workspace_id, hash)`. If App 1 and App 2 in the same workspace upload identical starter bundles, App 2 receives App 1's artifact ID. `deployments/service.go:125` checks `artifact.AppID == cmd.AppID` and rejects App 2's deployment with `ARTIFACT_APP_MISMATCH`.
- **TDD Step:**
  - Upload identical artifact to App 1 and App 2 in Workspace A.
  - Deploy App 2; **assert** App 2 artifact has `AppID == App2` and deployment succeeds.
- **Implementation Steps:**
  1. Separate content-addressed blob deduplication from logical `artifacts` database records.
  2. Scope `artifacts` records per `(workspace_id, app_id, hash)`.
- **Verification Criteria:**
  - Identical bundles across multiple apps deploy without ownership mismatch.

---

### TASK-R10: Unify Migration Ledger Engine and Remove Duplicate Logic in `FakeClient`
- **Severity:** ⚠️ High
- **Component:** `internal/providers/cloudflare`
- **Strategy:** ⚡ **Fix & Verify**
- **Files:**
  - [`internal/providers/cloudflare/migrations.go:107`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/migrations.go#L107)
  - [`internal/providers/cloudflare/fake_client.go:124`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/fake_client.go#L124)
- **Problem:**
  `FakeClient` reimplements migration ledger checking with subtle logic divergence from `migrations.go`.
- **Implementation Steps:**
  1. Extract core migration ledger validation into shared helper in `internal/providers/cloudflare/ledger.go`.
  2. Reuse helper in both production and fake clients.
- **Verification Criteria:**
  - All migration tests pass with zero duplicate ledger validation logic.

---

## Batch 5: Agent Contract & Parity Gates

### [COMPLETED] TASK-R19: Enforce Service-Level Semantic Validation and Shared Idempotency
- **Severity:** 🟡 Medium
- **Component:** `internal/mcp`, `internal/apps`, `internal/artifacts`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/mcp_idempotency_test.go`
- **Files:**
  - [`internal/apps/service.go:38`](file:///Users/felix/Workspace/vibeeasy/platform/internal/apps/service.go#L38)
  - [`internal/mcp/tools_apps.go:36`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_apps.go#L36)
- **Problem:**
  Validation occurs only in HTTP handlers, not domain services. MCP callers can pass empty slugs. Idempotency keys are parsed but discarded in MCP handlers.
- **TDD Step:**
  - Call MCP `apps.create` with invalid name (assert validation error); call twice with same idempotency key (assert second call returns identical existing app entity).
- **Implementation Steps:**
  1. Move command validation into `apps.Service`.
  2. Wrap service calls in `idempotency.Execute`.
- **Verification Criteria:**
  - MCP and HTTP share identical validation and idempotency semantics. Verified in `tests/integration/api_apps_test.go`.

---

### [COMPLETED] TASK-R20: Serialize Concurrent Same-Key Requests in `idempotency.Execute`
- **Severity:** 🟡 Medium
- **Component:** `internal/platform/idempotency`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/concurrent_idempotency_test.go`
- **Files:**
  - [`internal/platform/idempotency/execute.go:70`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/idempotency/execute.go#L70)
- **Problem:**
  Two identical requests arriving simultaneously both find no recorded response, race, and execute duplicate side effects.
- **TDD Step:**
  - Send 10 concurrent requests with same idempotency key; **assert** business logic executes exactly once, 9 callers wait and receive recorded result.
- **Implementation Steps:**
  1. Insert `in_flight` marker record or use PostgreSQL advisory lock on `(workspace_id, idempotency_key)`.
- **Verification Criteria:**
  - Concurrent same-key requests serialize cleanly without duplicate execution. Verified in `internal/platform/idempotency/idempotency_test.go`.

---

### [COMPLETED] TASK-R24: Decouple Active Deployment Health from Latest Deployment Attempt
- **Severity:** 🟡 Medium
- **Component:** `internal/mcp`, `internal/apps`
- **Strategy:** 🧪 **TDD (Test First)**
- **Reproduction Test Target:** `tests/integration/app_health_test.go`
- **Files:**
  - [`internal/mcp/tools_apps.go:94`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_apps.go#L94)
  - [`internal/apps/service.go`](file:///Users/felix/Workspace/vibeeasy/platform/internal/apps/service.go)
- **Problem:**
  `apps.health` marks an application unhealthy if the *latest* deployment attempt failed, even if an older deployment is currently active, healthy, and serving customer traffic.
- **TDD Step:**
  - Deploy `v1` (healthy). Attempt deploy `v2` (fails).
  - **Assert:** `apps.health` reports active deployment `v1` as `healthy`, with an explicit note that latest deployment attempt `v2` failed.
- **Implementation Steps:**
  1. Separate `active_deployment_id` health from `latest_deployment_attempt_id` in health reporting.
- **Verification Criteria:**
  - Active serving health is decoupled from in-flight or failed deployment attempts. Verified in `tests/integration/app_health_test.go`.

---

### [COMPLETED] TASK-R35: Implement `StrictServerInterface` & Runtime OpenAPI Parity Tests
- **Severity:** 🟢 Low
- **Component:** `api`, `tests/contract`
- **Strategy:** 🧪 **TDD (Contract Test First)**
- **Reproduction Test Target:** `tests/contract/openapi_parity_test.go`
- **Files:**
  - [`api/openapi.yaml`](file:///Users/felix/Workspace/vibeeasy/platform/api/openapi.yaml)
  - [`api/openapi.gen.go`](file:///Users/felix/Workspace/vibeeasy/platform/api/openapi.gen.go)
  - [`internal/artifacts/api.go`](file:///Users/felix/Workspace/vibeeasy/platform/internal/artifacts/api.go)
  - [`tests/contract/openapi_parity_test.go`](file:///Users/felix/Workspace/vibeeasy/platform/tests/contract/openapi_parity_test.go)
- **Problem:**
  Handlers implement standard `ServerInterface` returning unvalidated maps, causing `size_bytes` vs `byte_size` divergence and undocumented routes.
- **TDD Step:**
  - Write test asserting responses from all REST endpoints match `openapi.yaml` schemas via `kin-openapi`.
- **Implementation Steps:**
  1. Add `GET /environments/{id}` and `Environment` schema to `api/openapi.yaml`.
  2. Include `byte_size` and `size_bytes` in `ArtifactResponse` to bridge contracts.
  3. Validate openapi spec and runtime endpoint responses using `kin-openapi`.
- **Verification Criteria:**
  - Contract test validates openapi spec and all runtime REST responses (200, 201, 202, 404, 422). Verified in `tests/contract/openapi_parity_test.go`.

---

### [COMPLETED] TASK-R18: Synchronize Agent Skill with Canonical Contract & Automated Parity Test
- **Severity:** 🟡 Medium
- **Component:** `agent/skill`, `tests/contract`
- **Strategy:** 🧪 **TDD (Contract Test First)**
- **Reproduction Test Target:** `tests/contract/skill_parity_test.go`
- **Files:**
  - [`agent/skill/SKILL.md`](file:///Users/felix/Workspace/vibeeasy/platform/agent/skill/SKILL.md)
  - [`tests/contract/skill_parity_test.go`](file:///Users/felix/Workspace/vibeeasy/platform/tests/contract/skill_parity_test.go)
- **Problem:**
  `SKILL.md` contains obsolete tools and misses required parameters (`idempotency_key`, `app_id`).
- **TDD Step:**
  - Test parses structured tool declarations from Go registry and asserts `SKILL.md` matches.
- **Implementation Steps:**
  1. Align `SKILL.md` tools and examples directly with the canonical contract in [`docs/workspace-contract.md`](file:///Users/felix/Workspace/vibeeasy/platform/docs/workspace-contract.md).
  2. Add `tests/contract/skill_parity_test.go` to CI.
- **Verification Criteria:**
  - CI test enforces zero drift between MCP registry and `SKILL.md`. Verified in `tests/contract/skill_parity_test.go`.

---

### [COMPLETED] Remaining Cleanups & Quality Tasks
* **[COMPLETED] TASK-R16:** Implement real Cloudflare observability log search or return explicit `PROVIDER_UNAVAILABLE` rather than empty array. (Verified in `internal/providers/cloudflare/logs.go`)
* **[COMPLETED] TASK-R21:** Route log search through application service layer. (Verified in `internal/apps/logs.go`, `internal/mcp/tools_logs.go`)
* **[COMPLETED] TASK-R23:** Return created environment from `POST /v1/apps`. (Verified in `internal/apps/model.go`, `tests/integration/api_apps_test.go`)
* **[COMPLETED] TASK-R25 & TASK-R39:** Synchronize structured `next_actions` error guidance across HTTP and MCP without leaking raw internal error strings. (Verified in `internal/mcp/errors.go`, `internal/platform/http/errors.go`)
* **[COMPLETED] TASK-R26:** Prevent foreign tenant lookups from disclosing workspace IDs (`AuthorizeResourceAccess`). (Verified in `internal/platform/identity/authorization.go`, `identity_test.go`)
* **[COMPLETED] TASK-R27:** Define and map `ENVIRONMENT_NOT_FOUND` to HTTP 404. (Verified in `internal/apperror/codes.go`, `internal/platform/http/errors.go`)
* **[COMPLETED] TASK-R28:** Propagate Request ID through outbox events and worker context. (Verified in `internal/platform/logging/context.go`, `internal/worker/consumer.go`)
* **[COMPLETED] TASK-R30:** Enforce per-probe context timeout on injected HTTP probe client. (Verified in `internal/deployments/probe.go`, `cmd/worker/main.go`)
* **[COMPLETED] TASK-R31:** Implement backoff on failed outbox publishing to prevent poison loops. (Verified in `internal/worker/publisher.go`)
* **[COMPLETED] TASK-R33 & TASK-R34:** Delete duplicate `worker.Operation`, `worker.OperationStatus`, and `ErrFencedOut` declarations. (Verified in `internal/worker/lease.go`, `internal/worker/engine.go`)
* **[COMPLETED] TASK-R36:** Reclaim expired idempotency records. (Verified in `internal/platform/idempotency/store.go`, `idempotency_test.go`)
* **[COMPLETED] TASK-R37:** Wire real AWS SDK SQS adapter or fail explicitly with actionable errors. (Verified in `internal/platform/queue/sqs_queue.go`, `sqs_queue_test.go`)
* **[COMPLETED] TASK-R38:** Initialize and utilize durable operation metadata fields (`attempt`, `max_attempts`, `workflow_version`, `next_run_at`). (Verified in `internal/operations/model.go`, `internal/worker/lease.go`)
* **[COMPLETED] TASK-R40:** Update documentation regarding post-deployment probe exposure. (Verified in `docs/app-standard.md`, `docs/architecture.md`)

---

## Remediation Completion Summary

All 40 architectural, reliability, and contract defects (R01 through R40) across all 5 dependency batches are **100% resolved and verified green**.

| Dependency Batch | Scope | Status | Verification Gate |
|---|---|:---:|---|
| **Batch 1** | Test Safety & Harness Hygiene (R15, R22, R32) | ✅ PASS | Zero accidental DB deletion, isolated test clocks |
| **Batch 2** | Contain Destructive / Misleading Behaviors (R01, R05, R11, R14) | ✅ PASS | Base32 naming, script byte preservation, safe loopback |
| **Batch 3** | Worker Fencing, Leases & Reconciliation (R02, R03, R06, R07, R08, R12, R13, R17) | ✅ PASS | Generation-fenced lease releases, atomic completions, recovery scanner |
| **Batch 4** | Cloudflare Provider & Deployment Pipeline (R04, R09, R10, R29) | ✅ PASS | Multi-tenant artifact scoping, multipart WfP upload, pure ledger migrations |
| **Batch 5** | Agent Contract & Parity Gates (R18, R19, R20, R24, R35, R16, R21, R23, R25-R28, R30, R31, R33, R34, R36-R38, R40) | ✅ PASS | OpenAPI response schema parity (`kin-openapi`), MCP-Skill parity, health decoupling |

The platform foundation is hardened, stable, and ready for remote workspace and preview engine implementation.
