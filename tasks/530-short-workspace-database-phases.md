# Task 530 — Close workspace SQL scopes before runtime and provider waits

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P0
**Depends on:** [495](495-native-command-inspection-and-cancellation.md), [522](522-retire-custom-postgres-client.md)
**Open questions:** none

## Goal

Separate workspace SQL authorization and durable intent/settlement from native, Durable Object, R2 and other provider waits. An admitted operation must retain no connected SQL client while it waits, and stale membership or generation must not publish a durable result.

This is the bounded prerequisite approved by the operator on 2026-10-16 after the 496 caller inventory. [519–522](522-retire-custom-postgres-client.md) own connection construction and closure; this task shortens the operation phases that use those connections. It does not replace workspace admission.

## Scope

| Boundary | Task-specific contract |
| --- | --- |
| Expected changes | `HeadlessIdeService`, `AdmittedIdeOperations`, checkpoint/source/snapshot capabilities, automatic checkpoint and idle retirement, and their Platform composition and tests, only as needed to close SQL scopes around runtime/provider work. |
| Necessary adjacent changes | Small server-created phase inputs and fresh SQL settlement methods in the owning domains; affected active architecture/code architecture documentation and explicit caller tests. |
| Excluded work | Keep `ProjectCoordinator`, its current lease/effect authority and active binding until 496 replaces all consumers together. Do not add a forwarding facade, another admission authority, new DB client primitive, source-autosave architecture, provider reset or deployment. |
| Environment / publication | Local candidate only; 489 owns coherent development rollout, 490/504 own named hosted acceptance. No cloud mutation under this task. |

The existing checkpoint reconciliation and deployment-intent receipts remain authoritative. No phase may treat closing a client, a lost response, or a timeout as proof that native/provider work stopped.

## Starting map and required context

- Request path: `apps/platform/src/ide/service.ts` authorizes in one `withDatabase` call, then enters a second `withDatabase` call around the admitted operation. `apps/platform/src/sandbox/ide-service.ts` constructs DB-backed checkpoint, source and snapshot capabilities in that scope.
- Maintenance path: `apps/platform/src/ide/automatic-checkpoint.ts` and `idle-retirement.ts` keep `DatabaseScope` open across checkpoint/retirement runtime work; `apps/platform/src/sandbox/maintenance.ts` composes their capabilities.
- Durable owners: `apps/platform/src/ide/development-checkpoint-service.ts`, `development-checkpoints.ts`, `workspace-source.ts`, `apps/platform/src/sandbox/development-source-backup-service.ts`, `development-db-snapshot-service.ts`, and deployment intent handoff. Inventory actual callers and predicates before editing.
- Reuse `apps/platform/src/database-scope.ts` and the connected client owner completed in [519–522](522-retire-custom-postgres-client.md). Read [493](493-agent-workspace-reliability-plan.md), [514](514-backend-simplification-plan.md), [496](496-single-owner-workspace-admission.md), [497](497-source-only-workspace-preparation.md), [architecture](../docs/architecture.md), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), [debugging](../docs/debugging.md), and the [documentation map](../docs/README.md).

Read [AGENTS.md](../AGENTS.md), the [queue](README.md), and [task authoring](../docs/task-authoring.md). Record branch, base, upstream, predecessor evidence, unrelated changes and live owned processes before implementation. Preserve already-admitted code and evidence.

## Decisions and invariants

| Concern | Locked answer / owner / proof |
| --- | --- |
| SQL lifetime | Authorization and durable intent occur in short connected scopes; close each scope before waiting for coordinator admission, native work, capture, R2 or other provider I/O. Open a fresh scope to inspect/reconcile and settle. Do not retain a `Database`, DB-backed service, lazy callback or transaction across the wait. |
| Authorization and fences | Pass only server-created immutable Project/intent/generation/capability values between phases. Recheck current Project membership for user publication and exact generation/intent predicates at durable mutation. A carried authorization result is not permission for a later write. |
| Unknown effects | Preserve checkpoint/source/snapshot and release-intent reconciliation. An uncertain provider result must be inspected through its existing receipt before retry; no blind replay, stale publication, or success-shaped fallback. Keep source and independently required business state intact. |
| Admission | The existing coordinator remains the sole current admission authority throughout this task. Do not change its lease policy, polling, heartbeat, binding, native settlement or recovery semantics; 496 owns their coordinated replacement and deletion. |
| Trust and diagnostics | Authorize membership before runtime access, bound untrusted source/output at existing owners, and preserve original causes with targeted output redaction. Keep cleanup failure secondary to the primary operation failure. |

**Implementation choices delegated to the agent:** Choose narrow phase DTOs, helper names and test placement after inventory. Avoid a generic repository or service locator. No open questions at completion; record a real blocker with its owner and next action instead of weakening a required gate.

## Behavior and acceptance

- [x] AC1: Every inventoried workspace operation, checkpoint, automatic maintenance and clean retirement path closes its SQL client before native/DO/provider wait and uses a fresh scope for durable settlement.
- [x] AC2: A membership change after initial authorization or a physical generation/intent change during the wait prevents stale publication; the result retains useful error and correlation evidence.
- [x] AC3: Existing checkpoint/source/snapshot/deployment receipt reconciliation handles lost responses without replay or false completion; successful and failed operations preserve their current observable business behavior.
- [x] AC4: Current coordinator admission remains functional without a second authority or compatibility layer; 496 can later replace all admission consumers in one cutover.
- [x] AC5: Focused real-PostgreSQL and held provider/native proof, affected checks and fresh root `corepack pnpm check` pass on the final candidate; docs describe implemented SQL lifetime without claiming 496's admission replacement.

| Scenario / criterion | Expected observable result | Proof owner / test boundary |
| --- | --- | --- |
| Hold native or provider response after request authorization (AC1) | Instrumented connected client is closed while response remains held; no transaction or DB-backed capability is retained; later settlement uses another client. | This task: Platform service/maintenance tests with real PostgreSQL connection accounting and controlled runtime response. |
| Revoke membership or replace Project generation/intent during held operation (AC2) | Later durable publication fails its fresh guard, with no stale checkpoint/source/deployment commit. | This task: real PostgreSQL race tests at publication owner plus controlled runtime response. |
| Lose checkpoint/source/snapshot or handoff response after effect (AC3) | Existing receipt is inspected; exact completed outcome may settle, ambiguity remains explicit, no duplicate external effect. | This task: focused checkpoint reconciliation and failure-injection tests. |
| Ordinary edit/checkpoint/retirement and busy admission (AC3–AC4) | Current public outcomes and existing coordinator authority remain; no new admission path or binding. | This task: affected service/runtime regression selectors; 496 owns later coordinator removal. |

## Implementation plan

### Milestone 1 — Extract request operation phases

Inventory `HeadlessIdeService` and `AdmittedIdeOperations` callers. Separate short authorization/intent and settlement scopes from runtime capabilities; run focused held-response and membership-race cases. Keep the current coordinator in place.

### Milestone 2 — Extract checkpoint and maintenance phases

Apply the same boundary to manual/automatic checkpoint, source/snapshot capabilities and clean retirement. Preserve exact receipt inspection and generation/intent guards; run focused real-PostgreSQL and controlled-runtime failure cases.

### Milestone 3 — Validate the prerequisite boundary

Review every changed caller for captured DB-backed objects, re-run affected suites and final deterministic gate, update active SQL-lifetime documentation and record the exact seam consumed by 496/497. Do not implement 496 admission transitions here.

## Removal and documentation

- Remove obsolete long-scope wrappers and captured DB-backed operation capabilities created solely for the old operation lifetime; retain the actual coordinator code and binding until 496.
- Map prior checkpoint, source, authorization and retirement assertions to their new phase owners; keep release intent and unknown-outcome evidence.
- Update [architecture](../docs/architecture.md) and [code architecture](../docs/code-architecture.md) for implemented phase/lifetime changes, plus other active owners actually affected. Do not describe the planned ProjectSandbox admission as current behavior.

## Verification

| Gate | Exact command / target / prerequisites | Required evidence and timing |
| --- | --- | --- |
| Focused behavior | From repo root, `corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/ide-admission.integration.test.ts tests/integration/git-checkpoint.integration.test.ts tests/integration/ide-edit.integration.test.ts` and `corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:db tests/runtime/native/checkpoint-continuity.runtime.test.ts`; add selectors for the new held-response/stale-guard cases at their actual discovered paths. | Real PostgreSQL fixture and native runtime prerequisites per [testing](../docs/testing.md). Confirm nonzero discovery, client closure while a response is held, stale guard, reconciliation and current admission behavior during implementation. |
| Affected boundaries | `corepack pnpm --filter @vibeeasy/platform typecheck` and `corepack pnpm docs:check`, plus actual affected runtime suite selectors. | After implementation; preserve existing assertions. Confirm scripts before invocation. |
| Final deterministic | `corepack pnpm check` from repo root. | Fresh run on final candidate; all required parts pass. |
| External acceptance | 490 owns source/release integration; 504 owns hosted execution/recovery. | Record as delegated, never as passed by local proof. |

Follow [debugging](../docs/debugging.md): preserve first failure, test a falsifiable hypothesis, avoid blind retries or timeout increases, and remove owned probes before final proof. Required failed/unavailable checks block completion.

## Completion and delivery

Follow [delivery](../docs/task-authoring.md#completion-and-git-delivery). Commit only this task's owned implementation/evidence with exact subject `530-short-workspace-database-phases`, push to established upstream and verify remote inclusion. Mark this task complete and advance the queue only after all owned criteria pass; then 496 may resume. No deployment or provider reset is authorized here.

## Completion record

Record start state, actual caller inventory, AC-to-test results, connection/guard/receipt evidence, exact candidate and commands, docs/removal mapping, residues, open questions and verified delivery. No implementation, tests or external proof are claimed by this specification.

### In-progress instruction run, 2026-10-16

This is incomplete evidence, not task acceptance. The operator's Continue request
encountered 496 waiting on this planned prerequisite. The checkout is `main`
tracking `origin/main`; the owned 530 edits remain uncommitted. Work began from
`09c76a00`. Concurrent dashboard-only commits advanced both local and remote
`main` to `8710f8e8` during verification, with no changed-path overlap. The
coordinator and task 496 remain untouched.

- Caller inventory: IDE admission/observations, manual and automatic checkpoint,
  source backup and database snapshot/restore, deployment handoff, idle retirement.
  Current edits compose per-phase SQL capabilities, put runtime/provider waits
  outside connected SQL scopes, and add fresh manual membership checks at source
  registration and checkpoint stage/finalize. Architecture and code-architecture
  SQL-lifetime descriptions were updated. AC1–AC4 still require final acceptance.
- Focused real-PostgreSQL evidence during implementation: selected IDE admission
  (22), Git checkpoint (76), IDE edit (26), snapshot (6), and IDE state (11)
  tests passed, including held-response/client-closure and membership-revocation
  cases. Platform typecheck and docs check passed on intermediate edits. These
  results do not replace final-candidate verification.
- The first `corepack pnpm check` completed 30 of 31 jobs but root AX failed 15
  cases because `evals/ax/harness.ts` still constructed the old IDE factory.
  The fixture was updated; `corepack pnpm test:root tests/ax.test.ts` then passed
  26 cases. The next full gate passed 31 jobs, including 381 root tests, and
  failed only the static step on two import-order/style errors in changed files.
  Those were corrected and `corepack pnpm check:static` passed. The next fresh
  `corepack pnpm check` passed 32/32 uncached jobs (Platform integration 528,
  root 381 tests). This was on the code candidate before this evidence-only
  task-note update; native acceptance is still failed.
- Native checkpoint continuity still fails before its checkpoint assertions in
  `continuity.initial_source`. The initial image failed `git init` with Git's
  dubious-ownership refusal: root-owned template staging was used by a guest Git
  process. An isolated rebuilt image with staging included in guest ownership
  preparation passed that command and source verification, then failed the exact
  `mv --no-clobber -T` promotion at `template-bootstrap.ts:165`: guest command
  cannot rename in root-owned `/workspace`. Six selected cases failed at that
  same boundary; the fixture reported 13 owned creations and zero residue.
  Hypothesis confirmed for the first boundary, falsified as a complete fix by
  the second. The exploratory command-owner/config edits were removed and the
  exact isolated image tag deleted. No privileged promotion or relaxed directory
  access was retained. Native runtime ownership requires its own safe resolution
  and a fresh nonzero-discovery continuity run before this task can complete.
- A separately selected native lease-settlement run reached one pass and one
  failure in `lease.semantic_restart` before the changed SQL path: its fixture
  supplied a non-DurableObjectStub to `runInDurableObject` and also reported an
  invalid source path. It has not been counted as passing runtime evidence.

Debug record: expected checkpoint-continuity source hydration before held native
proof; observed template bootstrap promotion failure on the isolated image.
Last good: Git source verification. First bad: guest `mv` into root-owned
`/workspace`. The cheaper direct pinned-image Git command passed, isolating the
workerd/command-owner path. Next experiment belongs to the native filesystem
authority owner: design an exact, trusted promotion that preserves guest
confinement, then select the single continuity case before the full native lane.
Do not change global Git trust or grant broad guest write access to `/workspace`.
Debug residues: removed; no owned native containers remain. No cloud test or
publication was attempted.

### Native blocker repair attempt, 2026-10-16

The operator explicitly asked to fix the reported blocker. The smallest safe
candidate keeps `/workspace` root-owned, chowns only the fixed template staging
tree for guest Git, and promotes that tree through a fixed-path privileged
ProjectSandbox operation under the existing native admission. It retains GNU
`mv --no-clobber -T` and checks whether staging remains; the pinned Files
`rename()` would replace an existing destination and does not meet this guard.
The operation awaits the exact native exit behind receiver settlement; a lost
RPC result remains inspect-first through the existing initialization marker.

Debug question before image build/native run: does the isolated rebuilt image
complete source hydration without exposing guest writes to `/workspace`, while
the target-appeared and lost-promotion native cases still preserve their
original checkout? Evidence since the last native run is this new exact
promotion owner plus staging ownership fix. The selected first test is one
checkpoint-continuity case; the source-backup race cases and full selectors
remain required afterward. A cheaper typecheck cannot prove workerd native
UIDs, parent-directory permissions or Docker rename behavior. Target is local
receipt-owned Docker/workerd only, no cloud resources. Expected resource cost:
one cached image build and a bounded set of fixture containers. The native
fixture must report zero owned residue; the isolated image/config probe will
be removed after testing. A failed source-hydration phase will be inspected
before any replay.

First selected result: `continuity.initial_source` completed in 14.9 seconds
on isolated image `sha256:ee6e4910...`, proving the original Git and promotion
boundaries are crossed. The test then failed at `continuity.save_B` on its
first DirectoryBackup upload: pinned SDK `BACKUP_TRANSFER`, gateway connection
reset by peer. The fixture cleaned three owned creations with zero residue.
This does not prove a checkpoint defect or permission to replay the backup.
Next discriminating experiment selects the existing source-backup SDK/R2 test
using the same image, after adapting its setup to create root-owned Project
source through the admitted file capability. If it fails at the same gateway
boundary, investigate local gateway/egress state; if it passes, inspect the
continuity fixture's backup-specific setup. The selected native test is local,
receipt-owned and has no shared/cloud effects.

That independent source-backup test failed at the same first upload with
`BACKUP_TRANSFER`. A still cheaper inactive-gateway assertion, which needs no
R2 object, also failed: curl connected to the synthesized `11.0.0.1:80` and
received a reset instead of the expected 403. The owned sidecar reported
`dial tcp 172.17.0.1:41005: connect: connection refused`; while its test was
active, host `ss` showed workerd listening on `172.17.0.1:41005` in the host
namespace. The selected rootless Docker engine has its own `172.17.0.1`
bridge, so the sidecar reaches the wrong network namespace. This is a local
native-test gateway reachability failure, before checkpoint behavior. Each
failed fixture verified zero owned container residue. No retry of the uncertain
backup operation was attempted.

The two selected native promotion regressions passed (2 selected, 25 skipped):
an existing target appearing before promotion remains untouched, and a lost
promotion response is inspected without a second commit. Their fixture
verified five owned creations and zero residue. A test-only privileged fixture
handle was corrected to use the original Durable Object stub; this does not
change the production authority. Temporary curl, sidecar-log and live-listener
probes were removed after diagnosis. Native checkpoint continuity and lease
settlement remained required at that point. Subsequent local evidence below
supersedes the gateway and native status; no system networking was changed.

### Flow review and native repair, 2026-10-16

The operator requested a comparison with the previously working path before
further fixes. Git history shows task 494 introduced the unprivileged native
command guest and root-owned command boundaries while the older template
bootstrap still ran Git inside a root-created staging tree and attempted its
final rename from the guest into root-owned `/workspace`. Task 530's SQL phase
edits did not touch that bootstrap. The required native gate exposed the
cross-boundary regression. The repair gives the guest ownership only of the
fixed staging tree, clears an inspected interrupted staging tree through the
admitted native Files owner, and promotes only that fixed tree through an exact
root-owned no-clobber operation. The Project source and `/workspace` parent
remain protected. Native target-appeared, lost-promotion and inspected
lost-commit retry cases passed; no unknown write was blindly replayed.

The backup gateway reset was local fixture routing: host and rootless Docker
namespaces each had a `172.17.0.1` bridge. Running the test Worker inside the
already-running rootlesskit user/network namespace made the inactive gateway
and checkpoint R2 backup paths pass without changing engine or host networking.

Checkpoint flow was then traced in order: coordinator lease, local source
preparation, source capture/registration, R2 verification, D1 export and
snapshot metadata, ledger stage/finalize, coverage and cold recovery. A direct
test-only operator read used unbounded SDK Files and hung on pinned Docker
stdout/stderr demultiplexing; it now uses the same 1 KiB bounded native read as
the other admitted reads. An intermittent full-file timeout inside snapshot
export exposed the analogous unbounded opening of a finite snapshot artifact.
That native boundary now uses its validated snapshot byte cap with the existing
bounded drain; no product timeout was increased. The full traced continuity
file passed 6/6, and the final uninstrumented file passed 6/6 on the candidate
with this change. The latter ran with the affected lease file; that combined
invocation passed all six continuity cases but its lease F1–F5 case loaded an
older fixture draft and failed before the later fixture correction. Its exact
owned cleanup verified 19 creations and zero residue.

The lease fixture itself predated tasks 494–495. Its semantic helper needed the
admitted application wrapper for writes and the original Durable Object stub
for privileged test inspection. Its cleanup now accepts only `ESRCH` for an
already-settled owned child. Task 495's native receipt distinguishes unknown
external outcome from settled local activity; the old F5 assertion expected a
permanent Project fence even after exact local settlement. The corrected
fixture asserts the command remains unknown, preparation refuses publication,
the coordinator has no admitted effect or recycle request, and a later lease
is available; it never replays that command. Its finite post-exit file read
also uses the bounded adapter. The final two-case lease file passed 2/2 with
five owned creations and zero residue. Workerd emitted helper disconnect
diagnostics during intentional semantic/native cancellation; assertions and
fixture cleanup still passed. Native proof is local Docker/Worker evidence,
not the delegated hosted acceptance owned by 490/504.

Platform TypeScript compilation and `git diff --check` passed after the native
source changes. Final focused PostgreSQL, docs, root gate and Git delivery
remain pending; this task is still planned until those checks and its completion
record are accurate. Temporary native configs and diagnostic method wrappers
were removed before final gates. Task 496 was not started.

### Accepted local completion, 2026-10-16

The final candidate separates SQL authorization/intent from runtime and provider
waits in IDE admission, checkpoint, source and snapshot work, deployment handoff,
automatic checkpoint and retirement. Fresh scoped persistence services perform
settlement and recheck current Project membership and exact generation/intent.
The existing coordinator is still the sole admission owner. The native repair
above preserves root-owned `/workspace`, exact no-clobber template promotion,
and inspection of uncertain effects. Current architecture, code architecture and
testing documentation describe these implemented boundaries; 496's cutover is
still planned. No new configuration, migration or cloud resource was added.

AC1–AC4: final real-PostgreSQL IDE admission, Git checkpoint and IDE edit
selectors passed 124/124, including held-response client closure, membership
revocation, stale publication and receipt reconciliation. The fresh full
Platform integration lane passed 528/528. Native checkpoint continuity passed
6/6, corrected lease settlement passed 2/2, and the selected lost-template-
commit retry passed 1/1. Exact native fixture cleanup reported zero owned
container residue in each final run. The rootlesskit namespace was used only
for local test gateway routing; no VM networking was changed.

AC5: Platform typecheck, docs check, static check and `git diff --check` passed.
The fresh final `corepack pnpm check` passed 32/32 uncached jobs, including
Platform integration 528/528 and root tests. This gate ran after source and
test probe cleanup, before this evidence-only task/queue update. 490 owns
source/release integration and 504 owns hosted execution/recovery; neither is
claimed by this local acceptance. No cloud test, migration or deployment was
performed. Open questions: none. Task 496 is eligible for a later assignment
and was not started in this instruction run. Verified push SHA and target are
reported in the instruction-run result, not embedded in this pre-commit record.
