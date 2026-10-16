# Task 498 — Keep workspace diagnostics usable when optional roles fail

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P0
**Depends on:** [497](497-source-only-workspace-preparation.md)
**Open questions:** none

## Goal

Keep truthful workspace state and diagnostic access independent of optional-role health.

### Why now / dependency

Observation failure can produce cold-shaped workspace state; role identity errors can prevent logs; process listing cannot describe a foreground command.
This task occupies the exact prerequisite slot above; [README.md](README.md) owns execution order. Future capabilities named in this task must not be treated as already deployed. No partial development rollout before 489/492's coherent cutover.

## Scope

Follow the exact queue position and named prerequisites. The request-budget requirements are planned implementation scope; this specification update does not execute or advance the task.

### Scope

**Expected to change:** the starting owners above and their directly coupled tests. Public API tasks must enumerate the actual canonical registry/REST renderer consumers rather than add transport-local logic.
**May change:** adjacent exports, generated types/catalog bytes and docs required for this outcome only.
**Do not change:** unrelated UI/features, another agent's active scope, production environment resources, billing/auth trust, or other tasks' accepted evidence. Keep on-demand local app/Chromium execution and 505's completed hosted-preview removal; never recreate preview routes, metadata, flags or aliases.

### Stop condition / non-goals

Stop at truthful observations and optional-role isolation. Do not recreate preview transport, add a monitoring service or remove Chromium.
All VibeEasy development reset permission is scoped to 492/489's exact inventory; authoring or locally validating this task does not itself reset resources.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued, 2026-10-14. **Priority context:** P0. **Parent:** [493](493-agent-workspace-reliability-plan.md). **Prerequisite:** 497. **Final runtime acceptance:** [504](504-workspace-reliability-hosted-acceptance.md).

### Required context

Read parent [493](493-agent-workspace-reliability-plan.md), [configuration.md](../docs/configuration.md), task-relevant docs below and [external research rules](../docs/external-dependency-research.md).

### Current implementation / starting map

- apps/platform/src/sandbox/workspace.ts
- apps/platform/src/sandbox/project-sandbox.ts
- apps/platform/src/sandbox/ide-runtime.ts
- apps/platform/sandbox-native/process-identity.mjs
- packages/contracts/src/workspace.ts

**Known-good pattern:** Reuse non-waking inspectCompute and retained source/local-process observations after 505; preserve 453's diagnostics and shared contract consumers. preview_start no longer exists.
Paths are starting owners, not permission to overwrite newer correct code. New files/test selectors mentioned below are proposed owners to create only if needed. Locate actual exports/callers first.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Locked decisions / invariants

- Represent compute observation, source availability, active command and app/semantic health separately. Unavailable observation is unknown with cause, never invented cold/not_running/empty-success.
- Fetch bounded existing log tails and last execution evidence even when a role identity check fails. Do not launch a role or signal an unverified PID just to read logs.
- Preserve the exact process-identity failure category and originating read/parse cause without exposing full argv/environment secrets. Distinguish an exited process, changed birth identity and unreadable evidence.
- An optional dev/semantic error cannot set the source-write recovery fence. A genuine source-integrity error remains separately actionable.
- Update actual dashboard consumers of the changed shared status shape with existing query keys and unknown states; retain the current visual design and 506's preview-free workspace summary.

### One coherent observation read

Build the bounded workspace status projection inside the existing runtime owner, using at most one application-initiated ProjectSandbox observation RPC per authorized status request. Combine only fields already needed together (compute/source availability, current execution and optional-role state); logs keep their independent cursor reads. Do not fetch the same roles again through separate DO preflight/status calls. Preserve partial failure/unknown evidence and freshness, and never cache authorization, admission or generation truth. Explicit observation may wake the DO but must not start cold compute or mark human development activity. Document the causal method count, including SDK work, and pass evidence to [529](529-workspace-request-budget-acceptance.md); 486 owns dashboard timers, 485 owns its later durable-source projection.

### Implementation choices delegated to the agent

Choose narrow helper names, exact local file extraction and test placement after inspecting current code. These choices cannot change the locked product semantics, revive retired APIs, retain legacy modes or create a second authority. No speculative provider/platform migration.

### External research questions

Revalidate 493's official source links against the exact installed SDK/runtime/image before coding. Record: dependency/capability; pinned version; official document/source; supported mechanism; documented guarantee versus observation; whether this task's assumption remains valid; implementation consequence.
For this task, answer specifically which observed result proves its effect or local settlement, which failure remains ambiguous, and whether the proposed operation can outlive a request or DO instance. Use the current Container API rather than SDK 0.x session APIs; never assume a request-local handle can be reused by a later request.
Do not run exploratory cloud benchmarks to decide architecture. Implement the agreed invariant and use the smallest meaningful proof.

### Engineering proof obligations

Use lease-settlement.runtime.test.ts for its semantic-restart fixture; the fixture is not an independently selectable test. Record actual nonzero discovered tests. Include narrow dashboard status-consumer tests only if schema handling changes.

## Behavior and acceptance

- [x] AC1: Source availability, compute observation, command state and optional-role health remain independent; role failure preserves bounded diagnostic reads and cannot create a source-write fence. Every locked decision and named milestone remains required.
- [x] AC2: Every failure-table row has its required behavior and actual focused evidence; unknown outcomes are not treated as success or automatically replayed.
- [x] AC3: Authorization, generation/race checks, bounds, targeted redaction and configuration ownership remain enforced at their owning boundary.
- [x] AC4: Meaningful existing assertions are retained or have an explicit supersession/replacement map; no new success-by-skip or mock-as-provider claim.
- [x] AC5: Obsolete code/aliases and task-owned contradictory instructions are removed; active docs describe only the behavior actually implemented.
- [x] AC6: Focused/affected and required final deterministic checks pass; hosted/host evidence is accurately identified as passed, failed or assigned to 490/504.
- [x] AC7: Exact candidate, deviations, follow-ups and cleanup are recorded without expanding completed/in-flight work.

- [x] AC8: One workspace status request uses at most one application-initiated sandbox observation RPC, preserves partial unknown states and neither starts compute nor renews idle activity.

| Request-budget scenario / AC8 | Required result | Proof boundary |
| --- | --- | --- |
| Read status with a failed optional role and cold compute; compare fresh authorized requests from two Projects | One workspace status request uses at most one application-initiated sandbox observation RPC, preserves partial unknown states and neither starts compute nor renews idle activity. | 498 status service/runtime and existing dashboard contract tests; 529 integrates |

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery cases

| Condition | Required behavior |
| --- | --- |
| Role identity parse or /proc read fails | Unknown role state plus useful cause/log evidence; source work remains available. |
| Native status transport fails | Unknown observation; never trigger hydration/reset. |
| No role exists in active source workspace | Stopped optional role, active source; explicit agent-local startup remains optional. |
| Logs truncated or unavailable | Explicit bound/failure; do not return an unexplained empty string as success. |

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Separate observation results

**Deliverable / implementation:** Remove cold-shaped catch fallbacks and return independent bounded observations through the existing runtime/status contracts.

### Milestone 2 — Decouple diagnostic reads

**Deliverable / implementation:** Make log/evidence reads non-waking and independent of healthy role startup; enrich role identity failures with the real bounded cause.

### Milestone 3 — Prove optional failure isolation

**Deliverable / implementation:** Exercise dead/malformed dev and semantic roles, native observation failure and cold compute. Prove file repair remains usable and no removed preview field or capability is emitted.

## Removal and documentation

### Documentation impact

Update [configuration.md](../docs/configuration.md#planned-workspace-request-budgets) with the implemented field names, defaults, units, validation and consumers for this task. The section is a planned contract until its owners implement it.

- docs/agent-interface.md
- docs/debugging.md
- docs/control-panel-frontend.md

Change active documentation in the same implementation diff as the owning behavior; do not advertise pending children as deployed. Repair links instead of archiving obsolete feature instructions.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests and verification ladder

From the repository root, with the documented native/DB/runtime prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit src/sandbox/runtime.test.ts src/sandbox/native-error.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/project-sandbox.runtime.test.ts tests/runtime/native/lease-settlement.runtime.test.ts
```

### Verification discipline

Verify actual nonzero runner discovery; proposed paths are not proof. Task 504 owns hosted execution/recovery and 490 owns source/release acceptance. A renamed selector retains the same assertions.

Follow docs/debugging.md: capture actual serving revision, first failure, owning clock, elapsed phase, awaited invariant and cheapest falsifiable check. No timeout increase when the cause is unknown; the 66.9-second incident is not evidence for changing the current 120-second command policy. Before costly runs record why narrower proof is insufficient, resource owner and cleanup. Remove debug residues and rerun affected proof after cleanup.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`498-independent-workspace-observations`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 493’s case ledger and queue only after the owned criteria and required gates are proven; preserve external acceptance with its exact owner.

### Accepted local completion — 2026-10-16

- **Candidate and scope:** `main` at base `671ef875` (`origin/main`), clean initial index/worktree/untracked inventory, predecessor 497 complete. The only edits are this task's runtime/native observation, shared status/REST/MCP/dashboard consumers, focused tests, current documentation, parent case ledger and queue. No production or hosted deployment is claimed. Target is `origin/main`; publication SHA and remote verification are reported with delivery, not predicted here.
- **AC1, AC2, AC8:** `ProjectSandbox.observeWorkspace` is one application-initiated RPC after Project authorization. It collects independent compute, prepared source, physical generation, dev and semantic roles, admission and optional last command identity/summary. Each failed component carries a fixed bounded cause; a lost RPC yields all unknown. A cold observation uses no native exec, starts no compute, and never renews human activity. The admission store atomically retains `lastExecutionId`; inspecting that receipt may settle activity, so the projection reads admission again and marks a raced replacement unknown. No unknown outcome is replayed. `workspace.test.ts`, `project-sandbox.test.ts`, `runtime.test.ts`, REST/MCP integration and dashboard tests prove partial failure, cold and active source, one RPC, and output shape. The native `project-sandbox.runtime.test.ts` proves malformed dev and semantic records leave command observation and bounded retained logs usable, including truncation and oversized record; `lease-settlement.runtime.test.ts` retains invalid source path/restart behavior. A missing role remains `not_running`; native read/identity failure remains `unknown` with a cause; a failed log read remains an error rather than empty success.
- **AC3:** Existing `AdmittedIdeOperations.status` authorizes membership before runtime access. The source marker and physical generation are independently checked; role identity is checked before reporting running. Native identity errors retain the original read/parse cause internally and emit only a fixed category plus safe code, with no argv/env data. Role logs read only the requested role/generation's existing tails, bounded by the caller's output quota, without signalling or launching. Shared contracts cap public reason length at 80 characters and command status at 40; optional role failure never enters the source continuity fence. The existing source marker byte limit and native deadline remain the owners; no new environment input or timeout was introduced.
- **AC4, AC5:** Restored all prior supervisor identity lifecycle assertions, adjusting the old raw `EIO` expectation to exact category plus original cause, and added parse/read/redaction cases. Existing source, release, auth, and native lease assertions remain. `workspace.ensure` keeps its smaller readiness schema; `workspace.status` uses the strict shared shape in REST/MCP. Dashboard unknown state retains the existing query keys and visual structure. Updated `docs/agent-interface.md`, `docs/configuration.md`, `docs/control-panel-frontend.md`, `docs/debugging.md`, and `docs/architecture.md`; no preview capability, alias, or additional provider was added.
- **AC6, AC7:** Focused platform unit selectors passed (133 selected before restored lifecycle cases; all 14 identity cases then passed), contracts 6/6, dashboard overview 21/21, REST/MCP integration 38/38, and required native selectors 9/9 on local image `sha256:c0563f8b5f08e0845b5b0a1cb8b167d236f9f2198a32ee17ae6899c032ac077b` with 17 owned creations and zero residue. Native image is a local fixture, not hosted proof. Task 490 owns source/release acceptance, 504 hosted workspace behavior, and 529 integrated request-budget acceptance. No optional follow-up is needed for this task's outcome.
- **Request budget for 529:** Each authorized status call makes exactly one application ProjectSandbox observation RPC. For an already warm, prepared workspace with no last command, this method causes two native source-generation reads, one explicit generation read, and two role reads per optional role (seven native exec calls), plus up to three native file operations; a retained last execution adds generation and command inspection (two native exec calls). Cold compute causes zero native exec calls and one admission storage read. After a command inspection that may settle admission, a second storage read is required for the race guard. SDK DO construction/reattachment may separately call `sourceBackups.intercept`, `container.setInactivityTimeout` and `armWorkAlarm`; these are SDK/runtime effects, not extra application observation RPCs. Counts are code-path inventory for 529, not hosted measured timing.
- **Dependency research:** The pinned `@cloudflare/sandbox` 1.0.0, Wrangler 4.147.0, Node 24.21.0 native image and compatibility date 2026-09-21 were checked against [Container API](https://developers.cloudflare.com/containers/api/durable-object-container/), [command execution](https://developers.cloudflare.com/containers/guides/execute-commands/), [sandbox lifetime](https://developers.cloudflare.com/sandbox/concepts/lifetime/) and [SDK command migration](https://developers.cloudflare.com/sandbox/sdk/migrate/commands/). The Container API documents that `ctx.container.running` is not application readiness, `start` returns before readiness and `exec` needs running compute. The Sandbox lifetime guide documents that a DO restart can preserve processes/disk while a stopped instance loses disk, and a request may wake the DO. A request-local ExecProcess handle is not a durable receipt. Consequently this task uses a fresh cross-request native command ID/admission read, never interprets timeout/disconnect as command completion, and does not start compute for status. Native tests observe local effects; the official docs do not guarantee the hosted outcome, which remains 504's proof.
- **Deviation and cleanup:** The local Compose DB setup failed because host port 5432 was already occupied; real PostgreSQL integration used its existing Testcontainers fixture and passed. The failed setup's exact empty `vibeeasy-postgres` container, `docker_postgres_data` volume and unused `docker_default` network were inspected and removed; the unknown port owner was untouched. Native fixture cleanup reported zero residue. No cloud test, Doppler injection, reset, migration, or deployment was run. **Open questions: none.**
- **Final deterministic proof:** Earlier root attempts exposed stale status fixtures in control-panel queries/deployments, MCP SDK adapters, admission integration and the AX harness. Their focused reruns passed 44/44, 36/36, 22/22 and 26/26 respectively; the hydration integration fixture passed 22/22. The completed candidate then passed fresh `corepack pnpm check`: 32/32 tasks, including Platform unit 660/660, Platform PostgreSQL integration 524/524, control panel 396/396, root tests 381/381, docs, lint, configuration and Sandbox parity checks. This is local proof only. The source/native candidate was unchanged after the final gate; any later queue-only reconciliation receives its own documentation/queue validation before delivery.
