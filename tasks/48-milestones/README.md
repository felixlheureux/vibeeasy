# Task 48 Milestones — Distributed Runtime Correctness & Cloud Safety

This directory contains standalone, isolated prompt-and-specification files for each milestone of [Task 48](../48-distributed-runtime-correctness-and-cloud-safety.md).

Each file is self-contained with:
- **Status** (Completed, In Progress, Pending)
- **Problem Statement & Scope**
- **Architecture Invariants & Rules**
- **Files Modified / Created / Target Files**
- **Implementation Details & Code References**
- **Verification Commands**
- **Next-Agent Prompt** to resume work in a fresh conversation with minimal context and token usage.

---

## Milestone Progress Matrix

| Milestone | Title | Status | Primary Artifacts |
|---|---|---|---|
| [M00](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M00-task-sync-and-type-safety.md) | Task 47 Sync & Strict Type Safety | **Completed** | `tasks/README.md`, `tests/cloud/fixtures.ts` |
| [M01](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M01-destructive-safety-and-preflight.md) | Destructive Safety, Preflight & Versioning | **Completed** | `config/environments.js`, `tests/cloud/preflight.ts`, `/ready` |
| [M02](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M02-session-auth-facade.md) | Human Session Auth Façade & Boundary Isolation | **Completed** | `apps/platform/src/http/session-facade.ts` |
| [M03](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M03-operation-deadlines-and-timeouts.md) | Operation Deadlines & Timeout Hierarchy | **Completed** | `apps/platform/src/sandbox/deadlines.ts` |
| [M04](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M04-coordinator-lease-and-overrun.md) | Coordinator Lease, Epochs & Recycle on Overrun | **Completed** | `apps/platform/src/sandbox/coordinator.ts` |
| [M05](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M05-file-mutex-and-inspect-converge.md) | File Mutex, Inspect-and-Converge & Cache Invalidation | **Completed** | `apps/platform/src/sandbox/files.ts` |
| [M06](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M06-git-checkpoint-durability.md) | Git Checkpoint Ancestry Verification & Durability | **Completed** | `apps/platform/src/sandbox/git.ts` |
| [M07](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M07-idempotency-expiration-cleanup.md) | Idempotency Record Expiration & Cleanup | **Completed** | `apps/platform/src/apps/service.ts`, integration tests |
| [M08](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M08-dependency-fingerprint-cache.md) | Prepared Workspace Schema & Dependency Fingerprinting | **Completed** | `apps/platform/src/sandbox/workspace.ts` |
| [M09](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M09-devserver-readiness-and-keepalive.md) | Dev-Server HTTP Readiness & KeepAlive Removal | **Completed** | `apps/platform/src/sandbox/processes.ts`, `ide-runtime.ts` |
| [M10](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M10-fault-matrix-testing.md) | App Provisioning Fault Matrix Testing | **Completed** | `apps/platform/tests/apps.integration.test.ts` |
| [M11](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M11-request-scoped-db-client.md) | Request-Scoped PostgreSQL Client Lifecycle | **Completed** | `packages/db/src/client.ts` |
| [M12](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M12-sandbox-version-parity.md) | Sandbox Runtime Compatibility & Version Parity Check | **Completed** | `scripts/check-sandbox-version.mjs` |
| [M13](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M13-fixture-failure-diagnostics.md) | Fixture Failure Diagnostics & Secret Filtering | **Completed** | `tests/cloud/fixtures.ts` |
| [M14](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M14-cloud-acceptance-suite.md) | Real-Cloud Acceptance Suite Execution | **Pending** | `tests/cloud/` |
| [M15](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M15-docs-and-task-signoff.md) | Documentation Sync & Task Sign-Off | **Pending** | `docs/architecture.md`, `tasks/README.md` |

---

## How to Resume in a New Conversation

1. Check git status to ensure working tree is clean or has desired state:
   ```bash
   git status
   ```
2. Open the file corresponding to the milestone you want to execute (e.g. `tasks/48-milestones/M07-idempotency-expiration-cleanup.md` or `M10-fault-matrix-testing.md`).
3. Pass the "Next-Agent Prompt" section directly into the new conversation.
