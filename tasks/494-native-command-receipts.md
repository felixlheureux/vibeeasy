# Task 494 — Record native command lifecycle independently of application success

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P0
**Depends on:** [522](522-retire-custom-postgres-client.md), [526](526-native-command-ownership-proof.md)
**Open questions:** none

## Goal

Persist an inspectable native command receipt without confusing a failed command with an unsettled local writer.

### Why now / dependency

Foreground commands currently emit one reply without a stable inspectable execution record. timedOut always forces unknown, while native admission records only a broad durable effect.
This task occupies the exact prerequisite slot above; [README.md](README.md) owns execution order. Future capabilities named in this task must not be treated as already deployed. No partial development rollout before 489/492's coherent cutover.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

**Expected to change:** the starting owners above and their directly coupled tests. Public API tasks must enumerate the actual canonical registry/REST renderer consumers rather than add transport-local logic.
**May change:** adjacent exports, generated types/catalog bytes and docs required for this outcome only.
**Do not change:** unrelated UI/features, another agent's active scope, production environment resources, billing/auth trust, or other tasks' accepted evidence. Keep on-demand local app/Chromium execution and 505's completed hosted-preview removal; never recreate preview routes, metadata, flags or aliases.

### Stop condition / non-goals

Stop at native receipt production and correct classification. Public asynchronous tools belong to 499; ownership replacement belongs to 496.
All VibeEasy development reset permission is scoped to 492/489's exact inventory; authoring or locally validating this task does not itself reset resources.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued, 2026-10-14. **Priority context:** P0. **Parent:** [493](493-agent-workspace-reliability-plan.md). **Prerequisites:** 522 and the accepted native mechanism from 526. **Final runtime acceptance:** [504](504-workspace-reliability-hosted-acceptance.md).

### Required context

Read parent [493](493-agent-workspace-reliability-plan.md), [configuration.md](../docs/configuration.md), task-relevant docs below and [external research rules](../docs/external-dependency-research.md).

### Current implementation / starting map

- apps/platform/sandbox-native/process-supervisor.mjs
- apps/platform/src/sandbox/native-io.ts
- apps/platform/src/sandbox/project-sandbox.ts

**Known-good pattern:** Reuse bounded native streams, atomic rename and guarded cancellation in native-process.ts/native-exec.ts; retain the captured originating exception.
Paths are starting owners, not permission to overwrite newer correct code. New files/test selectors mentioned below are proposed owners to create only if needed. Locate actual exports/callers first.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Locked decisions / invariants

- Mint execution identity before launch in trusted runtime state and correlate request/operation/generation. Store bounded per-execution output and lifecycle receipts outside Project source; customer-writable files are evidence, never authorization.
- Represent command exit/timeout/cancellation independently of observed local activity. Do not promote a timeout to success; do not claim that a known exit establishes completion of arbitrary network side effects.
- Write terminal receipts atomically, with exit/signal/reason and timestamps. Preserve terminal evidence if the response is lost. Missing, malformed or truncated evidence remains explicit unknown; never fabricate success from a missing PID.
- Keep existing synchronous consumers working through the same runner until 495/499 consume its new capabilities. Do not add a second command executor or change release behavior.

### Required native mechanism from 526

Implement [493's 526 decision](493-agent-workspace-reliability-plan.md#native-ownership-decision-from-526): an execution-scoped PID namespace, root-only pinned identity/procfs and lifecycle state, and one unprivileged Project UID for **every** customer-code entry path. Move generated source/home/cache ownership coherently, drop groups/capabilities, set no_new_privs, and protect image helpers/control state before treating any native receipt as trusted. Preserve the native fixture's guest-forgery denial and late-launch cancellation assertions. Production privileged helpers are image-owned; the proof's source-file controller transport is fixture-only and must not ship. This is the same native runner, not a second coordinator or executor. Re-run sizing against actual callers before implementation; the privilege invariant cannot ship partially.

Root admission must atomically choose admitted/cancelled before source writes or customer launch; a persisted cancel fence excludes a late original launch. Never remove its tombstone while an old provider launch can still arrive. A terminal receipt describes command outcome; only the matching pinned dead namespace plus empty protected proc view settles descendants. If the receipt is lost/corrupt but kernel settlement is known, retain unknown command outcome separately. Keep managed-role/background-writer scope explicit; no filesystem-wide quiescence claim.

Privileged helper executable paths, cwd and environment are code-owned. Customer argv/environment reach only the child after privilege removal, behind an explicit option boundary; they cannot replace setpriv/unshare flags, inject a root NODE_OPTIONS/LD_PRELOAD or select root-evaluated source. Keep writable source/home/cache separate from immutable image tooling and protected native control state.

Consume [526](526-native-command-ownership-proof.md)'s observed ownership/settlement decision and regression fixtures. A parent exit or empty process group cannot prove an escaped setsid descendant stopped. Record terminal command status separately from remaining writer activity; exact trusted generation/identity and scoped settlement authorize conflicting admission. Preserve read/inspection and the supported 501 recovery route. Lost request responses or DO restarts never authorize blind launch replay or killing a successor. Revalidate the proof if the pinned provider/image or mechanism changes; do not silently substitute an unproven universal barrier.

### Implementation choices delegated to the agent

Choose narrow helper names, exact local file extraction and test placement after inspecting current code. These choices cannot change the locked product semantics, revive retired APIs, retain legacy modes or create a second authority. No speculative provider/platform migration.

### External research questions

Revalidate 493's official source links against the exact installed SDK/runtime/image before coding. Record: dependency/capability; pinned version; official document/source; supported mechanism; documented guarantee versus observation; whether this task's assumption remains valid; implementation consequence.
For this task, answer specifically which observed result proves its effect or local settlement, which failure remains ambiguous, and whether the proposed operation can outlive a request or DO instance. Use the current Container API rather than SDK 0.x session APIs; never assume a request-local handle can be reused by a later request.
Do not run exploratory cloud benchmarks to decide architecture. Implement the agreed invariant and use the smallest meaningful proof.

### Engineering proof obligations

Use actual native processes for exit/pipe/process-group claims; synthetic ports may inject lost transport after a real receipt. Assert partial stdout/stderr and changed file bytes survive a terminal failure.

## Behavior and acceptance

- [x] AC1: A command has a trusted execution identity and bounded atomic terminal receipt that survive a lost response; nonzero exit, timeout and observed local settlement remain distinct facts. Every locked decision and named milestone remains required.
- [x] AC2: Every failure-table row has its required behavior and actual focused evidence; unknown outcomes are not treated as success or automatically replayed.
- [x] AC3: Authorization, generation/race checks, bounds, targeted redaction and configuration ownership remain enforced at their owning boundary.
- [x] AC4: Meaningful existing assertions are retained or have an explicit supersession/replacement map; no new success-by-skip or mock-as-provider claim.
- [x] AC5: Obsolete code/aliases and task-owned contradictory instructions are removed; active docs describe only the behavior actually implemented.
- [x] AC6: Focused/affected and required final deterministic checks pass; hosted/host evidence is accurately identified as passed, failed or assigned to 490/504.
- [x] AC7: Exact candidate, deviations, follow-ups and cleanup are recorded without expanding completed/in-flight work.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery cases

| Condition | Required behavior |
| --- | --- |
| Launch rejected before process exists | Return not_started with actual cause; no phantom running execution. |
| Timeout with observed group cleanup | Persist timed_out and scoped settlement; file changes remain eligible for saving. |
| Helper/stream fails before terminal evidence | Persist or expose unknown and the last observed phase; do not lose earlier logs or replay. |
| Receipt bytes forged or exceed bounds | Reject as untrusted evidence; retain trusted Project/execution identity. |

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Record launch and terminal evidence

**Deliverable / implementation:** Introduce the narrow receipt type and execution directory. Thread the platform identity through runCommand and supervise; capture a terminal receipt before emitting the result. Preserve bounded stdout/stderr, truncation and actual exit information.

### Milestone 2 — Classify timeout and settlement separately

**Deliverable / implementation:** Keep process-group TERM/KILL cleanup and guarded native handles. Report observed scoped settlement independently from command outcome; retain uncertainty for pipe/observation failures or known escaped descendants. Do not infer quiescence from receiverSettled.

### Milestone 3 — Prove receipt survival and fidelity

**Deliverable / implementation:** Extend native execution fixtures for lost reply after receipt publication, timeout, nonzero exit and malformed receipts; preserve the meaningful escaped-descendant regression without requiring permanent Project fencing.

## Removal and documentation

### Documentation impact

- docs/code-architecture.md
- docs/agent-interface.md

Change active documentation in the same implementation diff as the owning behavior; do not advertise pending children as deployed. Repair links instead of archiving obsolete feature instructions.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests and verification ladder

From the repository root, with the documented native/DB/runtime prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit src/sandbox/native-exec.test.ts src/sandbox/native-error.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/io.runtime.test.ts tests/runtime/native/cancellation.runtime.test.ts
```

### Verification discipline

Verify actual nonzero runner discovery; proposed paths are not proof. Task 504 owns hosted execution/recovery and 490 owns source/release acceptance. A renamed selector retains the same assertions.

Follow docs/debugging.md: capture actual serving revision, first failure, owning clock, elapsed phase, awaited invariant and cheapest falsifiable check. No timeout increase when the cause is unknown; the 66.9-second incident is not evidence for changing the current 120-second command policy. Before costly runs record why narrower proof is insufficient, resource owner and cleanup. Remove debug residues and rerun affected proof after cleanup.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`494-native-command-receipts`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 493’s case ledger and queue only after the owned criteria and required gates are proven; preserve external acceptance with its exact owner.

### Execution notes — 2026-10-15, in progress

- Starting state: `main` at `336ce56b`, tracking `origin/main`; staged, unstaged and untracked changes were empty. 522 and 526 predecessor evidence was read; no unrelated work was found.
- Required local gates: the two named unit selectors, the two named native foundation selectors, affected Platform types/static/docs checks, then a fresh root `corepack pnpm check` on the final candidate. 504 owns hosted execution/recovery and 490 owns hosted source/release proof; neither is claimed here.
- Research: the pinned image uses Node 24.21.0, `@cloudflare/sandbox` 1.0.0 shim and Wrangler 4.147.0. Current Cloudflare Container API documents direct argv `exec` and a process handle scoped to that call; Linux `pid_namespaces(7)`, `unshare(1)` and `setpriv(1)` support the 526 mechanism, subject to the already recorded native/hosted observation. Corepack's official repository documents its Linux cache under `$HOME/.cache/node/corepack`; the guest receives its own copy. None of these references proves that a lost reply stopped a command.
- Focused unit `corepack pnpm --filter @vibeeasy/platform test:unit src/sandbox/native-exec.test.ts src/sandbox/native-error.test.ts`: 24 selected cases passed. Platform `typecheck` and native helper syntax checks passed on the draft before later edits.
- First native preflight failed before discovery because the base image was absent; it was built locally. The next selected guest case failed before Project container creation because workerd's exact `cloudflare/proxy-everything:3cb1195@sha256:0ef6716c52430096900b150d84a3302057d6cd2319dae7987128c85d0733e3c8` image was absent; the exact pin was pulled. Both failures selected zero meaningful native cases.
- Current native failure: against local image `sha256:c8f50e7ee48907b334c89601a4f52c8a6add8c2aeac3c6a9352fa39f5908fb93`, the selected `io.runtime.test.ts -t 'runs the guest without root capabilities'` failed twice at container startup (`workerd ... operation timed out`, then `exec() cannot be called on a container that is not running`). Docker events at 23:03–23:04 UTC show only the workerd proxy was created, never the Project container. Direct `docker run --rm --network none` of that exact image passed. The fixture reported one owned creation cleaned; each exact leftover proxy was inspected and removed. No timeout was increased and no guest/receipt assertion has run yet.
- Falsifiable hypothesis: this VM's workerd/egress integration times out before invoking Docker regardless of the task image modifications. The comparison used the original Dockerfile as an isolated local tag for one native startup case. A baseline Project-container creation would have falsified the hypothesis; the same proxy-only timeout implicated the local workerd boundary.
- Baseline result: the original Dockerfile image `sha256:056a94b1febb33a3c50342da4f9acdb129c38c5ce1f4bd9d0fce85f52cf21c86` produced the same 20-second workerd startup timeout and no Project container creation. The host/workerd-boundary hypothesis is supported; the new image changes are not the cause of that failure. The temporary baseline config, Dockerfile, tag and exact proxy were removed. Do not repeat the same workerd start without new evidence or a repaired local runtime; required native acceptance remains failed.
- Draft implementation: root-owned per-execution identity/intent, atomic admission and terminal records, bounded streams, pinned PID namespace/proc observation, guest UID 10001 for foreground and managed roles, and source/home/cache ownership. The native DO persists execution intent and correlates Project/effect/physical generation. Documentation owners were updated. Public asynchronous inspection remains assigned to 495/499; no hosted rollout occurred.
- Direct local Docker proof, distinct from the required workerd suite: image `sha256:c9fbb81ed69da19ac4b10c2b5096a3ba4b3d2fd6a655968ba46ddde190840eca` observed nonzero exit 7 with partial stdout/stderr and source bytes, identical receipt after repeating the execution ID, guest UID 10001 with zero effective capabilities and `NoNewPrivs=1`, denied root-control forgery, timeout with retained partial source and bounded output, escaped `setsid` writer killed before the next source command, ENOENT launch rejection, oversized terminal rejection, split secret redaction, offline guest Corepack, and a running/stopped semantic role under the guest UID. These are image/kernel checks, not provider or DO proof.
- Final direct local Docker regression after the cancellation fix: image `sha256:36415a43f952f06d174e05ba7481831b01f9a1594715205c587adebcb3f01547` recorded `cancelled_before_admission` with a durable `cancelled` decision for an expired command; a nonzero exit retained changed source and a settled receipt, with the same receipt on repeat. Its exact disposable container was removed. The final image includes the byte-bounded input and immutable terminal-record changes.
- Final image after guest store ownership correction: `sha256:421f8b4e8b1a71daf124d7b39a5c92d74cb1ffac09a5a2cb17ebf87f52357b55`. A disposable non-root, network-disabled container wrote and removed a pnpm store probe and ran the pinned Corepack pnpm 12.5.1 offline. Its `--rm` container is gone. Only store directories changed owner; prefetched blobs remain readable image content.
- Latest image `sha256:af27160aa2c71f5b1ba44a301d21b6378379d766d664ad791a6e8e37a9386dd6` adds a private guest-launch signal. Direct native proof distinguished a true guest `EACCES` launch rejection against the protected receipt directory from a command's nonzero exit 7 with partial output and scoped settlement. This keeps customer stdout from granting launch classification. The disposable container was removed; the corresponding native fixture assertion is written but cannot run until workerd startup is repaired.
- Final built candidate `sha256:2d3a7d6dba5c7040f7e7e453cdfd70228a18c2a14e9583985a27e55cd8e4c1fe` centralizes terminal timestamp and null exit/signal fields for early rejection; helper syntax/Biome checks pass. Its final native foundation/DO assertions remain unrun for the recorded workerd blocker.
- On that final image, a disposable privileged, network-disabled `docker run --rm` returned the expected `cancelled_before_admission` receipt. After the Status correction, `corepack pnpm docs:check` passed (15 active docs, 482 task docs), `corepack pnpm check:architecture` passed (316 source files), and `git diff --check` passed. The root check's owned test containers/processes and direct Docker probes are gone; the pre-existing shared `vibeeasy-postgres` remains.
- Current candidate image after bounding recursive guest ownership work to the original command/role deadline: `sha256:834364b5a7e0b316ce43d5e504dfe0979656ed9477557e877b6c003dd5ed9d0d`. Helper syntax/Biome and a disposable privileged, network-disabled real command (exit 7, `exited`, locally `settled`) passed. The fixed 3-second helper subprocess cap no longer imposes a separate arbitrary cutoff on source ownership preparation. The disposable container was removed. No required workerd/DO proof is claimed for this image.
- Focused unit selectors passed again (24/24); Platform typecheck and native helper syntax/Biome checks passed after the input-bound change, with one pre-existing `noConfusingVoidType` warning. The 8m5s root `corepack pnpm check` passed 31 of 32 jobs, including Platform integration/unit/Worker and Auth suites, then failed `docs:check` because this record initially used a noncanonical Status value. The Status is now `blocked`, which is the contract value. The full check was on a draft changed during execution; a fresh final-candidate root check remains required after the native gate is repaired.
- **Blocking owner / next action:** repair or explain the local workerd/egress proxy startup so the named native foundation selectors actually create a Project container and run their assertions; then rerun both required selectors on this final candidate, address any failures, run a fresh root check, complete the AC/parent ledger and queue evidence, and only then commit/push. No waiver is recorded. The predecessor 494 remains the queue's next task; 495 is not admitted. No owned container/proxy or debug probe remains; shared PostgreSQL was preserved.


### Resumed verification — 2026-10-15

- Resumed `main` at `336ce56b742021a329eb7c1509e38d56aec72636` with the existing 494 draft (13 tracked modified files and three new native helpers); all were preserved. Docker group membership was configured but absent from the inherited session. A fresh `sg docker` shell accesses Docker 29.9.1; the pre-existing shared PostgreSQL container remains untouched. The two required unit selectors freshly passed 24/24.
- New startup hypothesis: the proxy-only timeout matches upstream workerd issue [6790](https://github.com/cloudflare/workerd/issues/6790) and the unmerged proposed routing correction [6791](https://github.com/cloudflare/workerd/pull/6791). This is a hypothesis, not proof of this host's cause. One selected guest test will inspect the exact owned sidecar's published `/ca` route and in-container control route while startup waits. Those observations require a real workerd-created sidecar; another full-suite run cannot discriminate the route. Scope: one native case on existing image `sha256:834364b5a7e0b316ce43d5e504dfe0979656ed9477557e877b6c003dd5ed9d0d`, no dependency upgrades or timeout changes. The fixture owns its unique image/main container; inspect and remove only an exactly attributed leftover sidecar.
- This resumed run found that exact orphaned sidecar, `44866cb81726edbffb6501efdcb2509b2865705b515a50ec5881f8b65fccc568`, still running, with no surviving owned native-test process or Project container. Its log confirmed the ingress listener and CA generation. The sidecar's in-container `127.0.0.1:39001/ca/ca.crt` request returned HTTP 404; a host request to its published port yielded no response during inspection. These observations support a local routing failure but do not establish the precise workerd cause; upstream [6791](https://github.com/cloudflare/workerd/pull/6791) remains unmerged and cannot be treated as a pinned fix. The exact orphaned sidecar was removed; shared PostgreSQL was preserved. No unchanged costly native run was repeated.
- Fresh resumed checks on the same code candidate: the required unit selectors passed 24/24; Platform typecheck, architecture, docs, helper syntax and `git diff --check` passed. The required workerd native foundation selectors and fresh final root check remain unrun on this candidate. The local native gate remains blocked at startup before Project creation; direct Docker/kernel observations above cannot replace its DO assertions. Resume by repairing or isolating the pinned workerd/egress startup, then run both required foundation selectors and the fresh final root check before completing the AC ledger and publishing. No completion commit is present.

### Automation-blocker diagnosis — 2026-10-15

- Scope: investigate the local startup prerequisite only; preserve the unfinished 494 implementation. The Python runner intentionally stops on a reported required-check blocker. No test waiver, queue advance or dependency upgrade is authorized by retrying it.
- Next experiment: one disposable sidecar using the exact cached proxy digest and pinned workerd launch arguments, without a Project container or database. Compare host published-port `/ca`, direct bridge-IP `/ca`, and in-container loopback `/ca`; inspect namespace routing rules. The prior `/ca/ca.crt` HTTP 404 used the filesystem path rather than the documented `/ca` endpoint and does not establish a broken control listener. Hypothesis: host-published routing intercepts control traffic while the listener itself works. Internal failure would falsify that routing hypothesis. This probe is cheaper than another native suite and owns only its random named sidecar, removed in `finally`. No host networking change.

- Routing isolation result: the exact upstream sidecar serves `/ca` internally, but host published-port requests time out after network setup. A namespace-only reverse-path-filter-off comparison did not fix it. On one disposable sidecar, original `-m socket -j DIVERT` timed out; replacing only that match with `-m socket --transparent -j DIVERT` returned HTTP 200; restoring the original rule restored the timeout. The Linux kernel TPROXY example requires `--transparent`. All probe containers were removed in `finally`; shared PostgreSQL was untouched. Docker Desktop/macOS success is compatible with this host-dependent failure.
- Direct-request repair scope: build a local fixture-only sidecar from upstream commit `3cb11951c249ef0b2485fa00a2ab9cad2117f7b4`, source archive SHA-256 `e0a08fe6e91a95c3c323de93f84311fa2366bb687f77e1e32ceb809560086473`, Go 1.25.6 builder digest and original proxy filesystem digest. Correct both rule installation and cleanup; retain all other proxy source/policy. The shared native fixture selects the prebuilt image through Miniflare's existing override and fails preflight if absent. Required repair proof: build, selected actual workerd guest launch, retained offline denial, allowed HTTPS egress, affected static/docs checks and fresh root check. Reuse the unchanged Project image `834364b5…`; no production image or host configuration changes. The build tag is a documented local prerequisite retained intentionally. 494's broader acceptance stays incomplete until its required selectors pass.

- Corrected sidecar build succeeded (`ee552630d0c9a41d03db315a43bf27787e9ff078076523bb01af0a8db0525faa`). Selected real workerd guest/offline cases now create their Project containers and reach native supervision, eliminating the previous proxy-only startup timeout. Both fail at `command_control_failed:mount`; fixture teardown verified five owned creations removed, zero residue. Pinned Miniflare `containerPrivilegesAllowed` deliberately grants the required `SYS_ADMIN`/FUSE/AppArmor settings only on macOS, WSL or local rootless Linux with `/dev/fuse`. This VM uses rootful Docker. Official Cloudflare local-development/FUSE docs confirm the restriction. Docker's read-only rootless prerequisite check identifies missing `uidmap`; attempted installation could not run because sudo requires interactive authentication. Human action: install `uidmap`, then configure a supported local rootless engine without stopping the existing rootful PostgreSQL service; transfer/build the exact images and rerun required native gates. No policy bypass or host security changes.
- Fresh root gate question: verify the completed local fixture/source/docs candidate after the supported-engine diagnosis. The sidecar change does not enter ordinary root-check runtime lanes, but its TypeScript/docs owners require the fresh deterministic gate. Run once against the existing rootful Docker socket explicitly so a later rootless setup cannot redirect its owned resources. Scope remains root deterministic checks, not native/provider acceptance. Cleanup stays with the existing repository runner.

- Isolated sidecar acceptance (real pinned Miniflare/workerd, actual Container API, exact Project image and the corrected sidecar): a disposable Worker ran bounded curl through direct native `container.exec`. Permitted HTTPS returned exit 0 / HTTP 200; the same endpoint with `enableInternet:false` returned exit 35 / HTTP 000. Existing fixture ownership teardown verified five creations removed, zero residue. This isolates startup and network policy from the 494 command-owner mount requirement; it is not a pass for the required ProjectSandbox command selectors. An initial scratch harness rejected the old Miniflare constructor shape before creating compute; it was corrected using the pinned exported `convertV4MiniflareOptions` adapter. Scratch harness/source downloads are removed after preserving these bounded results.

- Human explicitly assigned completion of 494 during diagnosis. After the human installed `uidmap`, configured the supported per-user rootless Docker daemon alongside the untouched rootful daemon/PostgreSQL and loaded the exact Project/sidecar images. Rootless service and prebuilt images are intentional local prerequisites, not temporary probes.
- Further pinned-tooling diagnosis: direct Miniflare defaults to `/var/run/docker.sock`; the fixture must explicitly select the same local Unix endpoint as Docker CLI preparation/cleanup. Vitest plugin 1.3.6 also discarded that shared option during worker-only parsing and never forwarded it into Miniflare. The narrow pinned dependency patch preserves and forwards `containerEngine`, with its public type, without changing the dependency versions/peer resolutions. An initial patch missed the earlier parsing step; the completed patch is confirmed by actual rootless container creation with Miniflare's supported FUSE/SYS_ADMIN settings. The selected guest-forgery/capability and offline-HTTPS cases now pass 2/2; five owned creations cleaned, zero residue.
- The diagnostic root check completed 30/31 jobs in 7m56s; the only failure was the root local-DB test intentionally rejecting this run's temporary `DOCKER_HOST` override. All product/test changes remained unchanged during it. Final acceptance will run with that override absent after the complete candidate is ready; this draft run is not a pass.
- Next costly run: the two exact required native files, now that representative real guest startup succeeds on the supported engine. This is the first opportunity to execute their receipt/output/role/cancellation assertions on this VM. Scope is native foundation I/O plus cancellation only, no database/cloud fixtures. Existing creation-event ownership removes the exact main/proxy containers and per-run tag. No timeout, retry or assertion is weakened.

### Crash recovery — 2026-10-15

- Resumed the preserved draft on `main` / `336ce56b` with rootless Docker selected and no inherited native/check process. The exact two required foundation files discovered 29 cases: 18 passed / 11 failed in 161.97 seconds; teardown verified 56 owned creations, zero residue. Image remains `834364b5…`. Required acceptance is not passed.
- First failures now reach product boundaries: parent-exit retained pipes returned known `exited`/`settled` but unknown stream outcome; the 1.5-second timeout exhausted its original deadline; source Files reads stalled at the shim control pipe; managed-role launch acknowledged the privilege wrapper before actual customer spawn; guest pnpm lacked prefetched policy metadata in its new home. One startup failed with RootlessKit port allocation collision; no retry or timeout change is justified.
- Cheapest next checks: repair the shared guest launch acknowledgement and source/home metadata ownership, preserve group cleanup within the existing budget, move privileged fixture faults to the actual test-only native port, and isolate the native Files control-pipe stall with a bounded real Container API diagnostic. Run affected selectors before another full native acceptance. All historical failed/unrun gates remain recorded above.

- Focused source rerun still failed at a small Files read (first read passed, second read stalled at initial stderr control); cleanup verified three creations, zero residue. Separate bounded raw-shim/SDK diagnostics passed twice and timed out once, so simple raw shim success does not certify the read path. Those temporary diagnostics were removed. Pinned workerd v1.20261001.1 [`demuxDockerExecOutput`](https://github.com/cloudflare/workerd/blob/v1.20261001.1/src/workerd/server/container-client.c%2B%2B#L732) awaits writes to each output channel sequentially; pinned SDK 1.0.0 `readFile` awaits opening stderr control before consuming stdout. Docker cross-stream ordering/backpressure is the current falsifiable local-provider hypothesis, not yet a proven universal cause. No production file-read replacement, unbounded eager buffer, dependency upgrade or timeout increase is authorized by this observation.
- Repaired draft: the shared privilege-dropped guest launcher acknowledges actual customer spawn through a private bounded FD and closes it immediately; managed roles await that acknowledgement; root supervisors receive only their code-owned environment/cwd; original child signals are preserved. Foreground cleanup now examines its protected namespace's live group members even after parent exit and reserves part of the original cleanup budget for namespace observation/transport. Guest home includes the exact prefetched pnpm policy metadata. Invalid/missing terminal evidence retains unknown command outcome alongside independently proven settlement. Test-only privileged faults and outer-PID observations now use the actual fixture controller, preserving guest denial.
- Rebuilt image manifest `sha256:75304a5d4be87ebd9f9942244e9fc00bcc5fe5648b6726ff57d63aa2c7aa9235` (config `4ef4589a…`). Fresh required unit selectors passed 24/24; Platform typecheck and native syntax checks passed. Next bounded native selection targets the changed receipt/group/timeout/role assertions, followed by a fresh deterministic root check; broader native acceptance remains failed until the source-stream failure is resolved.

- Focused repaired-image run: 11 selected, nine passed / two failed in 104.71 seconds; 22 owned creations removed, zero residue. All eight managed-role assertions and the real nonzero/lost-reply/corrupt-receipt case passed. The 5-second inherited-pipe and 1.5-second timeout cases instead returned dead/empty namespace with unknown outcome at protected phase `admitted`, before launch. This narrows their failure to `prepareGuest`: recursively chowning the immutable already-guest-owned home/cache can exhaust short command clocks under rootless overlayfs. Remove that unnecessary home traversal and use GNU chown's `--from=0` for runtime-materialized roots, preserving the same deadlines and all assertions. Rebuild and rerun those two cases before broader native acceptance.

- Final narrow command/cancellation run on image `sha256:1fd74e32694ecb3e331944ddd63260dfa1b4f4086ad96888f1cffb2195236ac4`: five selected cases passed in 25.88 seconds. This proves actual nonzero/partial output, same-ID no replay, oversized/malformed/truncated/missing receipt → unknown outcome with settled namespace, repeated expired native launch → persisted cancellation/no source mutation, preserved source verified by a subsequent command, ignored-TERM inherited-pipe cleanup, original 1.5-second timeout classification, guest capability/forgery/env-injection denial, and held-output cancellation without signalling an exited handle. The prior four-case run passed the timeout/group/guest checks but its receipt case failed only at a later Files source read; no Files assertion is claimed passed here. Existing source-containment/read/interruption/image-mutation cases remain independently required and failed.
- Fresh root-gate scope: run the full ordinary `corepack pnpm check` from the unchanged repository candidate in a `sg docker` shell so Testcontainers can access its local rootful socket, with `DOCKER_HOST`/`DOCKER_CONTEXT` absent. No provider credentials or deployments; the configured rootless daemon/images remain available for native lanes, and the pre-existing shared rootful PostgreSQL remains untouched. Root-check runner owns its exact ephemeral test containers/processes. This gate cannot replace native source-stream acceptance.

### Final-gate repair — 2026-10-15

- Fresh deterministic root check passed all 32 jobs in 8m12.097s, without Docker environment overrides, on the code candidate before the file-adapter/526-fixture edits below. It is not final acceptance for subsequent code edits.
- Human clarified that this older server may need different test harness budgets than the original Mac. No timeout was increased: an isolated source case passed in 2.63 seconds of test work with immediate console logging; the observer saw no stalled control read and was removed. A subsequent complete two-file native gate, alone and without diagnostics, passed 27/29 in 125.79 seconds and failed only source read/verification inode containment at their 10-second deadlines. Cleanup removed 58 owned creations, zero residue. CPU/memory/I/O pressure during/after this run was low; contention is not established as their cause. The same image passed all command, role, cancellation, forged-receipt and output cases.
- Pinned source identifies a concrete cycle: workerd v1.20261001.1 `demuxDockerExecOutput` serially awaits writes per Docker channel; SDK 1.0.0 `readFile` waits for opening stderr control before pulling stdout. For reads that already promise a bounded in-memory result, `nativeFiles` now eagerly drains stdout under the caller's existing byte cap, alongside SDK control consumption; the original buffer/stream failure propagates through control and cleanup. Explicit source/image/prepared-file bounds are threaded from their existing owners. Streaming snapshot reads retain their existing path. No new timeout, env policy, SDK upgrade or command executor.
- Added deterministic transport-ordering regression using the actual pinned Files SDK (stderr is withheld until stdout is consumed) plus a byte-limit/original-cause regression while control is blocked. Required unit cases plus native Files safety now pass 35/35. The 526 proof's privileged fixture controller now uses the test-only native port, retaining its real cancellation/eviction/successor/late-launch/guest-forgery assertions; it cannot run mounts through the newly unprivileged customer command path.
- Remaining gates: three affected real I/O cases plus the four 526 mechanism cases, then both exact required native files on the final candidate; affected types/docs/static checks and a fresh root check after these code edits. Human explicitly directed stopping after 494; do not start 495 even after completion.

- The concurrent-drain correction passed all seven selected real native cases in 53.09 seconds: source containment/exact replacement, interrupted writes/errno preservation, pinned image inode mutation, and all four 526 nonzero/timeout/cancellation/late-launch ownership scenarios including eviction and successor protection. Teardown verified 15 owned creations, zero residue. Platform typecheck passed. The deterministic ordering and failure-cause unit cases passed as part of 35/35. No deadline or assertion changed. The concrete previously red source cases now pass; next is the required complete two-file native gate, then a fresh final root gate on this corrected candidate.

- Complete required native gate passed 29/29 in 110.28 seconds on image `sha256:1fd74e32694ecb3e331944ddd63260dfa1b4f4086ad96888f1cffb2195236ac4`; exact teardown verified 58 owned creations, zero residue. The four retained 526 mechanism cases passed in the earlier seven-case selection on the same adapter/image. Root target refreshed: `origin/main` remains `336ce56b`; no concurrent changes. Final review additionally keeps the eager bounded drain in the existing NativeAdmission pending set; affected read regressions are rechecked after that accounting guard, then the fresh root gate runs.
- Scope/sizing: protected receipt trust requires foreground, managed dev/semantic roles, image tooling, runtime-materialized source and guest home/cache to change atomically. These are one Sandbox invariant; no second command executor/coordinator, public async API, provider migration, schema change or deployment was introduced. The pinned local engine/proxy repairs and finite-read drain are necessary to execute the required native acceptance on this supported Linux host; they are not test-performance work.

### Accepted completion — 2026-10-15

All owned criteria are complete. Earlier failed gates above are retained as failure evidence and superseded by the final results here; no waiver was used for 494. **Open questions: none.**

| Criterion | Implemented owner / accepted evidence |
| --- | --- |
| AC1 | `command-owner.mjs`, `guest-launcher.mjs`, `ProjectSandbox.runCommand`: platform-issued Project/effect/generation identity before customer launch, protected bounded output, immutable atomic terminal receipt and separately observed pinned dead/empty namespace. Real nonzero/partial output and same-ID lost-reply/no-replay cases pass. |
| AC2 | Native I/O and 526 ownership cases prove ENOENT/EACCES launch rejection, original-budget timeout, ignored-TERM and escaped descendants, caller loss, DO eviction, persisted cancellation against a late launch, successor safety and unknown command outcome for oversized/malformed/truncated/missing terminal evidence. Preserved source is read by a subsequent real command; no external side-effect completion is inferred. |
| AC3 | Every customer execution path uses UID/GID 10001 with dropped groups/capabilities and no_new_privs; root helper argv/cwd/env stay code-owned. Guest receipt forgery and NODE_OPTIONS injection are denied. Existing authorization/generation, UTF-8/output bounds and split-secret redaction assertions pass. Finite file drains use the caller's existing byte bound and NativeAdmission accounting; original failures survive control/cleanup. |
| AC4 | The old escaped-writer observation is replaced by the production namespace-settlement regression, including a handshake that proves the escaped child started. Held-pipe escape retains unknown stream outcome while proving scoped settlement. The four 526 mechanism cases retain cancellation, guest-forgery, actual DO eviction and successor checks through a test-only privileged port. Role/image fault injection and outer-PID inspection use that port; production never evaluates the fixture controller. No skipped case is counted as passed. |
| AC5 | The foreground dispatch now uses the one protected native runner; managed roles share its privilege-dropped guest launch. No compatibility dispatch, public asynchronous API or alternate coordinator was added. Architecture, code architecture, agent interface, configuration, testing and local-development owners are updated. |
| AC6 | Required unit selectors plus Files safety: 35/35 passed. Required native I/O + cancellation files: 29/29 passed in 110.28s, 58 owned creations removed. Four retained 526 mechanism cases passed in the seven-case focused selection (53.09s; 15 creations removed). After the final pending-work accounting guard, the three affected read cases passed in 15.81s (seven creations removed), and the 35 unit cases passed again. Fresh final root `sg docker -c 'corepack pnpm check'`: **32/32 jobs, zero cached, passed in 9m32.367s**. Affected types, architecture, docs, helper syntax/Biome and diff checks pass. |
| AC7 | Final native image is `sha256:1fd74e32694ecb3e331944ddd63260dfa1b4f4086ad96888f1cffb2195236ac4`; Worker candidate is this completion diff on `main` / base `336ce56b`, established target `origin/main`. No unrelated edits were present or staged. Required proof owners and cleanup are explicit; no deployment or subsequent task is performed. |

Research: SDK 1.0.0, Wrangler 4.147.0, Miniflare 5.20261001.0-alpha, workerd v1.20261001.1 and Vitest plugin 1.3.6 remain pinned. Current official Container API and Linux namespace/privilege documentation, exact installed SDK source and pinned workerd source were reconciled with actual native processes. The local sidecar and plugin patches retain their exact upstream source/pins and are fixture-only. Documented mechanisms are distinguished from 526's retained hosted observations and this task's actual local/kernel/DO results. Hosted integrated execution/recovery remains owned by 504; source/release acceptance remains owned by 490; coherent rollout remains owned by 489. None is claimed passed or deployed here.

A separate full check in `/tmp/vibeeasy-runner-dashboard` started after the complete native gate and overlapped the later affected-read recheck/final root gate; its work was preserved. This final run is acceptance evidence, not a contention-free performance baseline. No timeout, retry count or assertion was weakened. The user's older-server context and the earlier failed measurements remain above; test performance work stays in its queued owners.

Debug residues: removed. Temporary source/shim probes and their observer are removed; exact native teardown verified zero owned container/proxy/tag residue. Standard ignored test logs/build cache and the two documented prebuilt local fixture image tags/rootless daemon are intentional developer prerequisites, not diagnostic bypasses. The unrelated shared rootful PostgreSQL service and the other checkout were preserved. No hosted resource was created or reset.

Delivery: completion commit/push to `origin/main` is authorized and follows this record; SHA and remote verification are reported in the final response. The human explicitly requested stopping after 494. 495 is not executed.
