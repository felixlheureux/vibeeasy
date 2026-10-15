# Task 453 — Diagnose Workspace Observation Failures

**Status:** Complete locally, 2026-10-14; matching hosted evidence remains with 470. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md).
**Predecessor:** 452 and 513's completed development preview-resource retirement. **Next by explicit human direction, 2026-10-14:** 513's retained-product acceptance is suspended; its [handoff](513-preview-removal-development-acceptance.md#suspended-handoff--2026-10-14) remains incomplete and requires explicit resume. Proceeding with 453 does not certify 513. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md).

## Task-size and engineering-quality gate

One outcome, two milestones: preserve useful failure evidence in non-waking workspace/source/local-role observation. [505](505-hosted-preview-removal-plan.md) removes hosted preview first; no proxy, iframe, external readiness or preview-start diagnostics belong here. Do not edit 452 or reopen completed 448/451. Follow TEMPLATE.md and docs/task-authoring.md.

**Authority/pattern:** actual status service → non-waking runtime observation → native result/cause → canonical public state and protected capture. Reuse capture-once evidence and safe error contracts.
**State/trust:** unknown observation is not cold/missing-source proof. Customer logs/argv remain untrusted and secret-redacted. A returned observation value can bypass thrown-error handlers; preserve evidence at the first loss point.
**Configuration/rules:** current operation bounds and public workspace contracts retain their owners. Actual REST/MCP schemas, consumer handling and native cause propagation require observable proof, not import checks. No UI redesign or new telemetry system.

## Goal and dependency

Make failed workspace/source/local-process observation diagnosable without waking compute or pretending observation failure means a stopped workspace. Preserve current known-good code from 452 and 508; 498 later owns the broader independent-observation redesign.

## Required context and current implementation

Read AGENTS.md, docs/README.md, docs/{debugging,testing,architecture,agent-interface,configuration,external-dependency-research}.md, parent 449, 505/508 evidence and TEMPLATE.md. Inspect current:
- apps/platform/src/sandbox/workspace.ts — inspect catches and state shaping.
- apps/platform/src/sandbox/ide-runtime.ts — observation interpretation.
- apps/platform/src/sandbox/project-sandbox.ts and native process identity/role inspection.
- apps/platform/src/ide/admitted-operations.ts and actual REST/MCP status renderers.

Paths are starting owners. Deleted preview-readiness/proxy files are not dependencies to restore.

## Locked decisions, open choices and scope

Preserve original cause/type/phase at the owning native/observation boundary, with one correlated capture and bounded useful public explanation. Expected inactive/missing-role/application-not-listening states stay quiet. A genuine native/provider inspection exception stays unknown/error and cannot trigger hydration/restart or saved-source overwrite. Shared consumers must not invent stopped/cold success.

Choose exact small helper/extraction and focused test placement after inspecting 508. Only these observation owners and directly coupled schemas/tests/docs may change. No execution/recovery redesign, new status service, timeout change, preview transport or optional-role startup.

## External research

Inspect the exact installed Sandbox/Container observation types and native RPC error transport. Verify whether each observation is non-waking and what process evidence establishes state; no method-name assumption. Record pin, official source/type, guarantee versus observation and implementation consequence. Follow docs/debugging.md before any expensive reproduction.

## Implementation playbook

### Milestone 1 — Preserve evidence at the observation loss point

Trace failed native transport, process identity reads and catches returning observation values. Retain the original useful cause/phase and diagnostic reference before lossy result mapping. Distinguish ordinary not-running from unavailable evidence. Use existing capture/redaction, not a wrapper per layer.

**Validate:** focused injected native/provider failure retains distinctive nonsecret cause plus phase; inert secret canaries are excluded; ordinary inactive observation is not a defect.

### Milestone 2 — Reconcile service and consumer truth

Carry unknown/error through actual status service/schema/REST/MCP consumers. Retain source/process distinctions delivered by 508, and remove cold-shaped failure fallback only at this owner. Verify no observation issues external HTTP requests, touches user activity, acquires a preview capability or starts compute/roles.

**Validate:** actual status routes/serializers plus the existing native harness cover cold, active-without-role and failed-inspection cases. Keep source operations repairable under current semantics; do not claim 496/498 are already implemented.

## Failure / recovery cases

| Condition | Required result |
| --- | --- |
| Native/provider observation rejects | Useful protected cause/phase and safe unknown/error; no automatic recovery mutation. |
| Process identity read/parse fails | Distinct evidence; not fabricated stopped state or empty-success logs. |
| Compute legitimately cold / role absent | Truthful expected state; no defect spam or wake. |
| Diagnostic sink fails | Preserve primary observation failure and existing alternate capture policy. |

## Tests and verification ladder

Inspect current package selectors and use:
~~~bash
corepack pnpm --filter @vibeeasy/platform test:unit src/sandbox/runtime.test.ts src/sandbox/native-error.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/project-sandbox.runtime.test.ts
corepack pnpm docs:check
corepack pnpm check:architecture
corepack pnpm check
~~~
Focused proof during debugging; fresh full gate on final clean candidate. Confirm nonzero discovery. 470 retrieves matching hosted observation failure evidence; 513's removal proof is separate. No cloud customer replay or artificial OOM/CPU outage.

## Documentation impact

Update docs/architecture.md and docs/agent-interface.md only for implemented observation semantics; docs/debugging.md if its failure guidance changes. Do not describe 498's future model as deployed.

## Acceptance criteria

- [x] Failed observations retain useful cause/phase/correlation at the actual loss point with targeted redaction.
- [x] Unknown/error never becomes cold/stopped/empty success; expected inactive state stays quiet.
- [x] Status remains non-waking/non-mutating, without external preview probes or removed metadata.
- [x] Actual service/schema/native boundaries and sink-failure handling have focused evidence.
- [x] Fresh required checks, current docs and exact 470 hosted handoff are recorded.

## Stop condition and completion report

Stop at observation diagnostic fidelity; no preview work, command recovery redesign or unrelated refactor. Use TEMPLATE.md completion fields, actual pins/commands/results and debug-residue report. Unavailable hosted evidence is pending, never passed.

## Implementation preflight — 2026-10-14

Docs impact: architecture.md + agent-interface.md for implemented failure semantics;
no schema, clock, quota, retry or infrastructure change. Authoritative path remains
status service → WorkspaceManager → passive ProjectSandbox RPC. Existing native
origin projection/caller capture owns diagnostics; PostgreSQL/source continuity and
coordination remain authoritative. Observations never acquire mutation admission,
renew activity, start roles or authorize recovery. Customer source/logs/argv are
untrusted; existing bounded projections and targeted redaction apply.

Research: pinned @cloudflare/sandbox 1.0.0, Wrangler 4.147.0 and generated native
Container.running/exec types. ProjectSandbox uses native Container directly, not
SDK getSandbox/automatic startup. Official [RPC error handling](https://developers.cloudflare.com/workers/runtime-apis/rpc/error-handling/)
(updated September 4, 2026) guarantees serializable own fields under enhanced error
serialization, but not original stacks/prototypes. Existing native origin capture
is therefore required before passive RPC rejection. [Container docs](https://developers.cloudflare.com/containers/api/container-class/)
distinguish exec in running compute from fetch/start helpers; no provider API or
package upgrade is needed. Source inspection confirms running guards and no
ensure/activity calls in passive methods; native harness verifies the actual path.

Expected/observed: native passive calls bypassed perform's origin capture;
WorkspaceManager returned cold for incompatible markers/generation and erased
role-generation mismatch behind a boolean. Hypothesis: capture at passive native
RPC and reject inconsistent evidence restores cause/phase without changing status
schema or recovery. Focused unit proof passed 76/76 before final test additions.

Costly validation preflight: run the specified project-sandbox native file and real
PostgreSQL REST/MCP regression, then fresh full check on the clean candidate.
Unit mocks cannot prove RPC serialization, source stack capture, real role identity
read failures or actual transport/schema mapping. Target disposable local Docker /
workerd / PostgreSQL only, existing cached native image, no hosted replay, deploy
or reset of user state. Harness owns exact container/database cleanup; native
failure fixture destroys only its newly created Project compute. Full gate is final
acceptance, not an iterative experiment; preserve any first failure before retry.

Focused results: complete Platform unit package 59 files / 640 tests passed;
real PostgreSQL state + modern/legacy MCP 37/37 passed. Native project-sandbox
file 13/13 passed in 37.57s with cached image
sha256:d0635d18655601f5db5b4189a56c8bd76cdc804d762c74a0323cfb0d31500e7a;
15 exact owned creations, zero residue. Real corrupted native role record reports
`role_identity_unknown`, phase `native.observation.inspectRole`, one origin record
and matching caller reference. Origin sink failure preserves the primary failure
and leaves fallback available. Cold source/generation/role/log observations emit
no defect and create no compute. Docs and architecture checks passed.

Fresh full-gate preflight: focused causal/transport/native proof is green and owned
native cleanup is complete; question is compatibility across all unchanged
consumers/build/types/integration suites. Run `corepack pnpm check` alone for the
final candidate (base 1f2cba8a plus this diff); it cannot be replaced by selected
unit tests. Existing local disposable fixture teardown applies. Initial sandboxed
native/PostgreSQL attempts stopped before discovery on Docker socket permissions;
authorized reruns above passed. No timeout change or cloud retry.

## Case ledger

| Case | Actual owner / proof | Result |
| --- | --- | --- |
| 453-A native loss point | ProjectSandbox.observeNative; project-sandbox.runtime `453 passive native identity failure` | Corrupt record gives `role_identity_unknown`, native phase, original source frame, exactly one origin and caller reference; sink failure retains error/fallback. Passed. |
| 453-B truthful inactivity | Same native file `453 passive cold observation`; workspace.test source-without-role cases | Cold/absent returns expected state with no defect, wake, role startup or source mutation. Passed. |
| 453-C inconsistent source/process | WorkspaceManager.inspect; workspace.test incompatible marker/generation/malformed JSON and role-generation cases | Before: cold or boolean failure without reason; after: unavailable cause/phase, no repair. Passed. |
| 453-D provider/transport privacy | CloudflareWorkspaceRuntime.inspect; runtime.test passive source/role/generation injections, existing native-error tests | `distinctive observation transport failure` + TypeError + phase survive bounded private projection, canary excluded; original cause identity retained. Passed. |
| 453-E consumers | Actual PostgreSQL state and MCP regression files, real modern/legacy SDK + REST schemas | Canonical unavailable error retains `distinctive status inspection failure` and phase, excludes canary; no external probe or ensure fallback. Passed. |
| 453-F hosted delivery | [470-A handoff](470-remaining-error-visibility-acceptance.md#453-handoff-for-470-a--2026-10-14) | Pending final integrated hosted candidate; no deployment/ingestion/host-rendering claim. |


## Completion report — 2026-10-14

**Implemented:** Passive native source/generation/role/log inspection now preserves
its original cause/type/source stack before RPC via existing captureNativeOrigin;
the facade restores trusted correlation through receiveNativeFailure. Admitted
operations retain their own capture owner. CloudflareWorkspaceRuntime maps raw
inspection exceptions to unavailable once, preserving cause and observed phase.
Incompatible/malformed source markers and inconsistent role/source generations
raise errors instead of returning cold-shaped success or a reasonless boolean.

**Engineering evidence:** Authoritative status service, WorkspaceManager, native
runtime and canonical REST/MCP schemas are reused. Authorization still precedes
runtime access. No lease, source write, role startup, external probe or activity
renewal is introduced. Existing bounds/redaction/config owners are unchanged;
there is no new clock, setting, resource, retry or recovery path. Source/process
independence is preserved. Actual schema/consumer proof is in case 453-E.

**Research:** Official RPC error handling, Container execution/state docs and
Workers guidance were checked against Sandbox 1.0.0 / Wrangler 4.147.0 and generated
Container types; compatibility date 2026-09-21 enables enhanced error serialization.
Original stacks still require native origin capture. No upstream API change.

**Tests:** From repository root:
- `corepack pnpm --filter @vibeeasy/platform test:unit src/sandbox/runtime.test.ts src/sandbox/native-error.test.ts src/sandbox/workspace.test.ts`: initial 76/76; final clean rerun **77/77 passed** including the added malformed-marker case.
- `corepack pnpm --filter @vibeeasy/platform test:unit`: 59 files / 640 tests passed.
- `corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/ide-state.integration.test.ts tests/integration/mcp-contract-regression.integration.test.ts`: 37/37 passed, real PostgreSQL and modern/legacy SDK.
- `corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/project-sandbox.runtime.test.ts`: 13/13 passed; actual native RPC, 15 owned creations / zero residue.
- `corepack pnpm docs:check` and `corepack pnpm check:architecture`: passed.
- Fresh `corepack pnpm check`: **32/32 successful, zero cached, 3m56.306s**. Includes 513 Platform PostgreSQL integration cases, 640 Platform unit cases, 97 Worker + 13 App auth cases and the required build/type/static checks. Existing lint/provider warnings remain warnings, with no acceptance failure.

**Failure/recovery evidence:** See 453-A–E. Distinctive cause/type/phase survive
beside secret exclusions. Native identity failure retains one source record;
sink failure retains primary error and caller fallback. Expected cold/missing-role
states stay quiet. No unknown mutation is retried, no runtime is recovered or
source overwritten by observation. Initial Docker permission failures occurred
before test discovery and were resolved through authorized local test execution.

**Provider/cloud/AX evidence:** Local Docker/workerd/native and real PostgreSQL
executed; cloud publication, hosted ingestion and named-host rendering were not
run. 470-A owns their exact final-candidate handoff. Existing full deterministic
AX coverage passed within the repository gate. 513 remains suspended.

**Docs impact:** Updated architecture.md and agent-interface.md for implemented
observation errors/correlation; corrected stale log-read empty/status wording.
No debugging workflow, schema, configuration or testing-tier contract changed.

**Deviations from task:** None; additional affected unit and real REST/MCP selectors
prove the actual status boundary. **Follow-ups intentionally not done:** 454
maintenance policy, 498 independent observations, 470 matching hosted retrieval;
no preview path was restored.

**Debug residues:** Removed owned scratch context/test logs; only permanent,
scoped regression fixtures and production diagnostic handling remain. Native
cleanup verified zero residue. No hosted resources were created or altered.
