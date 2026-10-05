# Task 243 — Effect-Ledger-Authoritative Safe Project Lease Release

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

Current application behavior uses local `settledFailure` / `rejectSettled()` to decide whether `finally` attempts release. Arbitrary exceptions are treated as uncertain even when the coordinator's durable effect ledger is empty.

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

`withProjectLease()` sets `uncertain=true` for any thrown error unless that exact invocation used `rejectSettled()`. When `uncertain`, it skips `release()` entirely.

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

- [ ] all Project-lease side effects are audited to a durable admission owner;
- [ ] failure with no outstanding effect releases immediately;
- [ ] settled provider failure releases without requiring an error-code allowlist;
- [ ] unresolved durable/native work still prevents release;
- [ ] stale/expired token cannot clear newer coordinator state;
- [ ] current missing-file behavior remains correct;
- [ ] no timing/retry policy changes;
- [ ] focused/native/full gates pass.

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
