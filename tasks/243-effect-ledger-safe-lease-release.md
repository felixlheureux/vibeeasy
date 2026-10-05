# Task 243 — Effect-Ledger-Authoritative Safe Project Lease Release

**Status:** Complete — 2026-10-05
**Priority:** P0
**Parent:** [242 — Project Operation Lifecycle Hardening](242-project-operation-lifecycle-hardening.md)
**Successor:** [244 — Fresh Post-Admission PostgreSQL and Project Reauthorization](244-post-admission-db-reauthorization.md)

## Task-size gate — must pass before implementation

This file is an executable coding-agent task, not an epic.

~~~text
[x] one dominant outcome: release a failed Project lease whenever durable coordinator truth proves no effect is outstanding
[x] one primary failure model: exception after no/settled effect versus unresolved admitted effect
[x] 1–3 implementation boundaries: coordinator client, coordinator release semantics, focused tests
[x] no DB-lifetime refactor
[x] no queue cancellation
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
HeadlessIdeService serialized operation
→ withProjectLease()
→ ProjectCoordinator.acquire()
→ projectOperations AsyncLocalStorage
→ ProjectSandbox.perform() and/or lease.effect()
→ ProjectCoordinator admitted-effects ledger
→ withProjectLease finally
→ ProjectCoordinator.release()
~~~

At task admission, application behavior used local `settledFailure` / `rejectSettled()` to decide whether `finally` attempts release. Arbitrary exceptions are treated as uncertain even when the coordinator's durable effect ledger is empty.

`ProjectCoordinator.release()` already atomically refuses release while any admitted effect remains.

## B. Known-good repository pattern

Reuse the existing durable `admitted-effects` ledger and existing release transaction. Do not create a second local effect counter or infer settlement from error codes.

## C. State, race, and retry model

Required rule:

~~~text
operation returns or throws
→ caller attempts one coordinator release
→ coordinator atomically checks active token + admitted-effects

no admitted effect + token still active
→ release

admitted effect remains
→ release refused
→ current expiry/recycle/reconciliation fence remains

token already lost/expired
→ no fabricated release success
~~~

`rejectSettled()` may remain as an explicit semantic signal/test helper, but ordinary known-safe failures must no longer depend on every application call site remembering to invoke it.

Unknown provider work must still be represented durably through `lease.effect()` or `ProjectSandbox.perform()` before this default-release model is considered safe.

## D. Trust and data-boundary model

Only coordinator-owned token/effect records establish settlement. Public errors, guest output, provider error text, and local exception classes do not.

No effect IDs or tokens enter public responses.

## E. External guarantees vs observations

This task relies primarily on VibeEasy-owned durable state, not an external guarantee. Re-read the current native/provider admission paths and completed Tasks 195–199/217/228 before coding.

The October 4 incident is observed evidence that a settled DB/application failure can currently retain ownership unnecessarily; it does not prove every exception is settled.

## F. Configuration and constant ownership

No timing/configuration change.

Do not change the 15-minute lease duration to make this problem less visible.

## G. Applicable contract/developer rules

~~~text
concurrency authority → ProjectCoordinator admitted-effects + release transaction
provider mutation → projectOperations / ProjectSandbox.perform durable admission
public errors → existing @vibeeasy/contracts semantics unchanged
testing → deterministic coordinator-client tests + real native admitted-effect proof
~~~

## Goal

Make durable admitted-effect state, not application exception classification, the final authority for whether a failed Project operation can release its lease.

## Why now / dependency

The missing-file fix correctly used `rejectSettled`, but requiring every harmless exception path to know coordinator settlement semantics is brittle. Automatic checkpointing will introduce more internal callers and must not inherit that footgun.

This task blocks 244.

## Required context

~~~text
AGENTS.md
docs/code-architecture.md
docs/testing.md
tasks/195-sandbox-lease-settlement-certainty.md
tasks/196-sandbox-command-outcome-propagation.md
tasks/197-sandbox-stale-caller-fencing.md
tasks/217-r2-native-checkpoint-protocol.md
tasks/228-native-directorybackup-failure-proof.md
apps/platform/src/ide/coordinator-client.ts
apps/platform/src/ide/project-operation.ts
apps/platform/src/sandbox/coordinator.ts
apps/platform/src/sandbox/project-sandbox.ts
apps/platform/src/sandbox/runtime.ts
~~~

## Current implementation / starting map

At task admission, `withProjectLease()` set `uncertain=true` for any thrown error unless that exact invocation used `rejectSettled()`. When `uncertain`, it skips `release()` entirely.

`ProjectCoordinator.release()` already checks `admitted-effects` and returns false while any are present.

## Locked decisions / invariants

~~~text
- no blanket unconditional state deletion
- release remains an atomic coordinator decision
- no public error-code allowlist defines settlement
- admitted native/durable unknown work still fences replacement
- no provider side effect may exist outside the audited admission paths
- preserve queue epoch, source generation and recycle semantics
- preserve `rejectSettled` compatibility until all callers/tests are migrated
~~~

## Implementation decisions still open

~~~text
- whether `release()` boolean is sufficient or should return a narrow internal status for diagnostics
- whether local `unresolvedEffect` remains useful as a consistency assertion after release becomes coordinator-authoritative
- exact telemetry label for release refused because an effect remains
~~~

Do not add another persisted state machine.

## Scope

This task includes the release-policy change, the prerequisite audit of all Project-lease side-effect boundaries, and focused/native proof.

### Expected to change

~~~text
apps/platform/src/ide/coordinator-client.ts
apps/platform/src/sandbox/coordinator.ts only if a typed internal release result is required
coordinator-client/coordinator tests
native stale-caller/lease-settlement tests
~~~

### May change if required

~~~text
apps/platform/src/ide/project-operation.ts
safe telemetry assertions
docs/code-architecture.md
~~~

### Do not change in this task

~~~text
HeadlessIdeService DB composition
Request.signal propagation
queue timing values
Cloudflare compatibility flags
automatic checkpoints
preview UI
~~~

## External research questions

No new provider primitive is required. Before implementation, confirm from current code that every potentially surviving Project-side effect under `withProjectLease()` is durably represented by either `lease.effect()` or `ProjectSandbox.perform()` admission.

If any side-effecting path is not represented, stop and create a narrow prerequisite task rather than weakening release safety.

# Engineering proof obligations

~~~text
throw before any admitted effect
→ coordinator release succeeds immediately

settled native/provider rejection with no remaining effect
→ release succeeds even without rejectSettled

direct durable effect throws and inspection cannot prove commit
→ durable effect remains
→ release refused

unknown command/native continuation
→ effect remains/fence retained
→ replacement cannot acquire

missing-file settled rejection
→ still releases

release races ownership expiry/revocation
→ no stale caller can clear newer ownership/recycle state
~~~

# Implementation playbook

## Milestone 1 — audit admission completeness

Enumerate every source/compute/durable side-effect path reachable under Project lease and prove its durable admission owner.

**Gate:** no untracked potentially surviving side effect.

## Milestone 2 — coordinator-authoritative release

Refactor `withProjectLease()` so completion/failure always asks the coordinator to release; coordinator durable state decides whether that succeeds.

Preserve conservative behavior when release is refused.

## Milestone 3 — deterministic + native proof

Add exact failure cases above and run the existing lease/native aggregate.

# Cross-cutting implementation rules

~~~text
- no catch-all release by deleting state
- no error-code settlement inference
- no effect-ledger bypass
- no timeout changes
- no retry of unknown mutations
~~~

# Failure / recovery cases to implement

~~~text
application/DB exception before effect
settled ProjectSandbox exception
unknown command outcome
lost durable-effect response without successful inspection
lease expiry during final release
coordinator RPC failure while attempting release
~~~

If final release RPC itself fails, preserve the existing conservative fence; do not infer success.

# Tests

Use pure coordinator transition tests for atomic release semantics and existing real native/PostgreSQL tests for admitted provider work.

Mocks are insufficient for the unknown-effect retention claim.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:native:db
corepack pnpm check
git diff --check
~~~

# Documentation impact

Update code architecture/testing if lease settlement ownership changes materially: coordinator effect ledger is the final release authority; application errors are not.

# Acceptance criteria

- [x] all Project-lease side effects are audited to a durable admission owner;
- [x] failure with no outstanding effect releases immediately;
- [x] settled provider failure releases without requiring an error-code allowlist;
- [x] unresolved durable/native work still prevents release;
- [x] stale/expired token cannot clear newer coordinator state;
- [x] current missing-file behavior remains correct;
- [x] no timing/retry policy changes;
- [x] focused/native/full gates pass.

# Stop condition

Stop when coordinator durable effect state safely decides lease release.

Do not start DB-lifetime, cancellation, or compatibility-flag work.

# Non-goals

~~~text
- No DB resource refactor
- No queue cancellation/budget
- No Cloudflare runtime flag
- No automatic checkpointing
- No blanket error retry
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Admission audit:
Release/refusal model:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~


## Implementation evidence — 2026-10-05

Implemented: every acquired invocation attempts one token-specific coordinator release in `finally`, after closing its heartbeat. The existing coordinator transaction remains unchanged and authoritative. `rejectSettled` remains compatible, but no local exception identity or public code controls release. Local unresolved-effect detection still rejects fabricated successful completion; unknown execution results retain their public semantics. Refused or lost release responses are not retried and cannot replace the primary result/error.

### Admission audit

| Reachable lease-owned work | Durable admission owner |
| --- | --- |
| Source reads/writes/listing, template staging/promotion, Git, installs and D1 migrations | `getProjectSandbox` captures the invocation token; its native-operation proxy invokes `ProjectSandbox.perform` before compute access. Commands use durable effects. |
| Compute creation, managed dev/semantic start/stop, work holds and semantic requests | `ProjectSandbox.perform` admits compute effects; receiver settlement drains tracked native continuations. Passive role/status/log/receipt inspection does not mutate Project source or provider business state. |
| DirectoryBackup capture/restore/verification and helper cleanup | `ProjectSandbox.perform`; capture is durable, with completed/failed/retiring receipts and tracked helper exit. Checkpoint capture additionally holds `lease.effect` through receipt reconciliation. |
| Source artifact registration, D1 export/R2 upload and metadata, checkpoint stage/finalize | `HeadlessIdeService.checkpoint` wraps each mutation in `lease.effect("durable", ...)`. Source registration/stage/finalize use read-only lost-commit inspection; unresolved inspection retains admission. Verification is observational. |
| Development checkpoint reconciliation during cold D1 recovery | `createDevelopmentDbRecovery` wraps `resolveForRestore` in the captured Project operation's durable effect; subsequent filesystem/import work uses native admission. |
| Source-generation changes | Token-checked coordinator storage transactions; no external continuation. |
| Preview URL issuance and source/template resolution | Token minting and read-only metadata resolution, with no surviving Project/provider mutation. Project activity updates happen outside the lease. |

Authoritative path: IDE service → `withProjectLease` → invocation context → native receiver / durable callback admission → coordinator release transaction. Preview ingress, browser's separate lease helper, privileged destruction and production deployment are separate authorities and unchanged. No untracked potentially surviving side effect was found on this path.

State/races/retries: coordinator token, epoch and admitted-effects remain the only ownership/settlement truth. Release cannot clear a replacement owner, pending effects or required recycle. There is no provider/network call inside the release transaction, no local persisted counter, no error-code allowlist, no timing/configuration change and no unknown mutation replay.

Research: inspected Sandbox 1.0.0, Wrangler 4.136.2, existing receiver/continuation/receipt code and Tasks 195–199/217/228. Confirmed the existing supported transaction mechanism against [Cloudflare SQLite storage documentation](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/#transaction). No new provider primitive, compatibility flag or SDK behavior was introduced.

Verification:

- Platform unit suite: final 429/429 passed in the full gate; focused client suite: 20/20 passed.
- Platform PostgreSQL integration: 182/182 passed. The first run failed four assertions in fixtures that omitted admitted effects; fixtures now model admission and release refusal, retaining the unknown-work assertions.
- Direct workerd coordinator: 12/12 passed, including no-effect failures, failed/absent durable inspection, persistence, expiry, revocation and stale tokens.
- Full deterministic `corepack pnpm check`: passed, 1,081 tests across 26/26 executed tasks, no cached tasks. Log: `/tmp/task243-check.log` (local, temporary).
- Initial native DB aggregate: stale-caller file 4/4 passed; the new rejection fixture used an invalid outer path and expected the later source-path validation message. Its input was corrected to reach the intended receiver validation. The combined F1–F5 case expired its unchanged 120-second test clock; all 14 owned creations were cleaned with zero residue.
- Unchanged focused combined reproduction: same 120-second test deadline; all four owned creations cleaned, zero residue. Fixed fixture marker existence proved semantic setup, cancellation and unknown-command launch were reached. No root-cause claim or timeout increase. Subsequent isolated diagnosis adds only the existing fixed-label `nativePhase` observer.

- Isolated native lease-settlement file with corrected rejection input and phase observers: 2/2 passed in 55.41 seconds (49.77 seconds of tests). Unknown-ensure/checkpoint checks rejected as required, cleanup completed, and the durable fence denied replacement. Earlier timeout cause remains unproven; diagnostic wrappers do not change signals, stream ownership or clocks. This isolated pass does not substitute for aggregate acceptance.

- Final native DB aggregate: **6/6 passed** across both files, 159.49 seconds; the combined case completed in 49.82 seconds. Cleanup verified 14 owned creations with zero residue. Log: `/tmp/task243-native-final.log` (local, temporary). This closes the required native gate; the earlier intermittent timeout cause is still unproven.
- Final Platform typecheck passed after phase diagnostics; Biome, documentation checks and `git diff --check` passed.

Docs impact: updated `architecture.md`, `code-architecture.md` and `testing.md` to make the coordinator effect ledger the final release authority and require admission-aware fixtures. No public DTO/tool/retry behavior changed; no cloud deployment or AX change was required. Tasks 244–246 and automatic checkpointing remain untouched.

Deviations: two existing integration fixtures required admission-aware release semantics to retain their unknown-work assertions. Fixed native phase attribution was retained after timeout diagnosis. The coordinator's boolean release result was sufficient, so no new state machine, diagnostic status or telemetry contract was introduced.

Completion: coordinator durable effect state safely decides lease release. Task 244 is next; parent 242 remains open.
