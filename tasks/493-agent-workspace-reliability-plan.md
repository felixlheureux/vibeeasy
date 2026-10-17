# Task 493 — Reliable agent workspace execution and recovery

**Status:** Planned, 2026-10-14. **Priority:** P0. **Parent plan; not executable.**
**Queue:** [README.md](README.md) alone owns current execution order, admission and holds. The child map below records scope and technical dependencies, not a second queue.


## Backend redesign integration

[514](514-backend-simplification-plan.md) is the common target design. [526](526-native-command-ownership-proof.md) must establish the actual native settlement/recovery mechanism before 494: process-group exit is insufficient for escaped descendants. 494–496 consume that decision, and 501/504 prove failure → inspect → read → repair → exec → save using normal tools. Include bounded CPU/output/disk pressure and owner restart with surviving compute; no operator storage edit or replacement Project is normal recovery. 515/516 remove Project archival; 519–522 remove custom database connection mechanics. Domain state and production-effect receipts remain necessary.

## Native ownership decision from 526

This selects the mechanism for 494–496; it does **not** change the shipping runner or weaken AGENTS.md §7. The proof is `apps/platform/tests/support/namespace-ownership.mjs`, discovered by the existing native foundation runner through `command-ownership.runtime.test.ts`; the hosted owner is `tests/cloud/native-command-ownership.cloud.test.ts`. No fixture/controller is copied into the shipping image. The proof transports its own controller through an owned source file only to avoid an image rollout; production privileged helpers must be immutable image tooling and must never evaluate Project source as root.

| Boundary | Decision / evidence / implementation consequence |
| --- | --- |
| Exact scope | One PID namespace per admitted foreground execution, with a trusted namespace-init supervisor. Keep group TERM/KILL for graceful cleanup, but namespace-init termination supplies the descendant barrier, including `setsid` escape and closed pipes. This is command-descendant settlement, **not** filesystem-wide quiescence or proof about external effects, managed roles, IPC-triggered writers or other executions. |
| Trusted identity | ProjectSandbox persists execution + physical generation before native launch. Root-only intent/control/terminal records and pinned namespace/proc mounts are correlated to that identity. All customer-controlled code (including package scripts, dev and semantic roles) must run under the Project's unprivileged UID with supplementary groups/capabilities removed and `no_new_privs`. Guest-writable JSON, source and stdout never grant admission. The fixture uses UID 65534 only as a disposable proof coordinate; 494 owns the code-owned runtime UID and writable source/home/cache setup. |
| Native admission | Exclusive root execution identity precedes launch; an immutable root-only link chooses admitted versus cancelled before customer code or source mutation. Retrying that execution inspects its existing claim; it does not launch again. Cancellation before admission prevents late customer launch. Preserve cancellation tombstones while any original native launch may still arrive; private setup is never permission for a late source write. Retention/cleanup cannot erase this fence merely by elapsed time. |
| Settlement | Require the matching still-pinned namespace inode, its protected procfs view, inability to fork into that dead namespace and an empty view. A terminal JSON record, group exit, empty ordinary directory, missing PID, failed observation or expiry alone is insufficient. A still-visible task (including uninterruptible I/O) remains active/unknown. Never treat another namespace's PID 1 as the old owner. |
| Cancellation / races | Address root control for the exact execution/generation, never a numeric host PID. The init owner settles its own namespace. A late cancel or finish observation on an old pinned namespace cannot reach a successor, even though both reuse namespace PID 1. Exit may win the race: preserve the actual terminal reason rather than fabricate cancellation/rollback. |
| Lost launch/finish reply | Inspect the original root claim and kernel view. Preserve unknown application/external effects. A missing terminal receipt with a proven dead/empty namespace permits local settlement while the command outcome remains unknown; no automatic command replay. An uncertain launch first records cancellation against its original admission identity before permitting late-start reconciliation. |
| DO restart, surviving compute | Reattach to the same protected identity/mounts; do not create a new namespace, restore files or repeat the command. Native/workerd eviction cases prove a still-live namespace and unchanged source, followed by exact cancellation. A request-local ExecProcess handle is not required for the later observer. |
| Physical replacement | Only confirmed physical-generation loss interrupts old executions and admits latest-verified-save hydration. The separate existing DirectoryBackup/R2 tests prove actual replacement + exact source restoration. Namespace shutdown itself retains disk and requires no hydration, destruction or blanket restart after ordinary failure. |
| Uncertain writers / continuation | Read-only source and saved-revision inspection remain available. For an admitted uncertain foreground execution, publish its cancellation decision, stop its exact namespace and wait for the kernel barrier; retain partial source, then read/edit/exec/save normally. Missing/corrupt protected kernel evidence or provider unavailability remains an explicit infrastructure blocker, with bounded inspection/export and no restore-over-existing or automatic destruction. 501 consumes this non-destructive route first; source-preserving replacement and confirmed-loss recovery retain their separately attributed source-publication rules. |
| Unsupported kernel/image | Fail preflight/admission; never fall back to uncontained root execution, process groups as universal settlement, cgroup assumptions or guest receipts. Re-run the same native/provider proof when image/kernel/tool versions change. |

Research distinguishes guarantees from observations: [Linux PID namespaces](https://man7.org/linux/man-pages/man7/pid_namespaces.7.html) documents init-death descendant termination, PID visibility and inability to fork after init death; [unshare](https://man7.org/linux/man-pages/man1/unshare.1.html) documents persistent namespace pins, private propagation and the separate mount namespace implied by `--mount-proc`; [setpriv](https://man7.org/linux/man-pages/man1/setpriv.1.html) documents privilege removal. The fixture leaves the ordinary `/proc` intact and mounts its namespace's procfs at a protected private path. Cloudflare's [Container API](https://developers.cloudflare.com/containers/api/durable-object-container/) and [process descendants](https://developers.cloudflare.com/containers/guides/execute-commands/#stop-the-processes-a-command-starts) do not themselves guarantee namespace privileges: actual native and hosted observations are mandatory.

Pinned observations: SDK 1.0.0, Wrangler 4.147.0, compatibility date 2026-09-21; local image `sha256:4e0b179d77855ad554cd4a6fea22e6add078e518bf621250cd4e77107661b6ef`; hosted development image `sha256:473ae12aeef29084866b34c3b3ef1ce3cb4e1067c1d9fe7f50476c2fb8fe877e` at release `965bcd8e7c1e5ad89300216d74d12e7f0213142e`, kernel `6.18.54-cloudflare-microvm-2026.9.16`, util-linux 2.38.1 and Node v24.21.0. The closed-pipe counterexample passed locally and hosted. Nine selected native cases passed, including four namespace lifecycle cases, DO eviction, successor protection and guarded cancellation; separate actual R2/source replacement cases passed. Hosted nonzero/timeout/cancel/cancel-before-launch passed in owned run `cloud-ece58a9b` and exact cleanup completed. 526 records the earlier transport failure, interrupted legacy rerun, human-directed completion using individual passes, with repeated combined/final expensive checks waived; this table does not certify a runtime rollout.

Consumed amendments: 494 owns privilege separation, protected receipts and namespace launch; 495 exact namespace cancellation/observation; 496 the sole DO admission owner and scoped settlement; 501 non-destructive uncertainty recovery before any physical replacement. The runtime UID boundary is atomic across generated-code paths: do not trust root receipts while any customer process can still run as root in that physical generation. Existing pre-cutover compute is handled only by 492/489's coherent owned development reset, not a compatibility mode.

## Assignment and completion contract

This parent is a design/acceptance index, not an executable task. Children follow [task-authoring](../docs/task-authoring.md) and [TEMPLATE.md](TEMPLATE.md), including no-open-question completion and verified commit/push delivery. Preserve each child's detailed failures, assigned proof and human deferrals. Parent closure requires its named child outcomes and integrated acceptance; a planning edit does not certify implementation.

## Human decision, scope and exclusions

The user accepted the code review and requested detailed implementation tasks. Make file creation/editing, execution, saving and recovery reliable on Cloudflare. Ordinary command failure, timeout, invalid input or development-server failure must not require an operator to edit Durable Object storage or delete the Project.

This is a targeted replacement of workspace control and recovery, coupled to [471](471-background-source-autosave-plan.md). [505](505-hosted-preview-removal-plan.md) now removes hosted dashboard preview completely through 506–513 after in-flight 452. This runtime redesign consumes that preview-free baseline; do not recreate preview APIs, ingress, schemas or compatibility paths. Keep Chromium, code intelligence, production health checks, authentication and Project isolation. Keep Chromium and semantic tooling on demand; their failures cannot disable ordinary file operations or saving. Humans can use the deployed application for review; optional browser checks are never fabricated as passed.

No legacy readers, duplicated coordinators, compatibility aliases, dormant feature flags, state importers or archived obsolete feature instructions. Existing VibeEasy development data/resources may be wiped and recreated under 492/489, including development-environment Live apps. Separate production and unrelated accounts remain excluded. A reset performed during rollout is not the product's recovery mechanism.

## Audit and evidence limits

Reviewed main bf05700d048fddb593def076177616411cb2bca6; refreshed at ae45c45ef0e1a9e1a47677ead5b0a22fa0332029, which completed 450. Preserve that completion and all later concurrent work. This is code/document research, not a hosted reproduction.

| Confirmed current boundary | Consequence | Owner |
| --- | --- | --- |
| sandbox/process-supervisor.mjs requires !timedOut for completed; ProjectSandbox.performAdmitted retains uncertain durable runCommand effects | A terminal timeout can retain a Project-wide fence | 494–496 |
| sandbox/coordinator.ts and ProjectSandbox.recycleCompute only automatically recover owners with nativeEffects === false | Native failures have a blocking path without general resumption | 496,501 |
| tests/runtime/native/lease-settlement.runtime.test.ts explicitly expects an invalid native source path to require recovery | Existing assertions preserve the wrong availability behavior | 496 |
| ide/service.ts admits reads, execution and checkpoint under one lease; sandbox/ide-service.ts supplies DB recovery to all normal source preparation | Cold source access can install dependencies or restore DB state | 497 |
| workspace.inspect caught observation failure into a cold-shaped result; inspectRole/roleLogs depended on process identity parsing | Resolved locally by [498](498-independent-workspace-observations.md): separate unknown components and retained bounded role logs; 504 still owns hosted acceptance | 498 |
| processes() lists dev/semantic roles; effect records lack command identity and phase | Unknown execution cannot be inspected as an exact command | 494,495,499 |
| project-maintenance.ts retries terminal/unknown intents; automatic checkpoint shares the failed admission | More logging/retries cannot repair the missing recovery path | 477,487,501 |
| Website check performs two build/Miniflare test passes plus another build, asserting starter identity and no script/form | Repeated template certification burdens normal development | 500 |

The first reported Pointsys command was interrupted after approximately 66.9 seconds; the current configured command maximum is 120 seconds. Do not assert which clock fired, that Chromium caused a crash, or that the original command is proven to own the retained effect. The second incident exposed role_supervisor_command_unknown: VibeEasy could not validate its supervisor's /proc identity, not an unsupported Cloudflare opcode. Preserve distinct parsing/read/identity evidence. Previously saved checkpoint integrity does not establish survival of later unsaved edits.

## Required implementation architecture

1. One ProjectSandbox-owned runtime control record decides admission and physical-generation transitions. Remove the separate ProjectCoordinator lease/effect/recovery authority in 496. PostgreSQL remains business truth for Projects, durable source revisions, checkpoints and deployment intents; R2 remains immutable source bytes. ProjectSandbox control state is execution coordination, not another latest-source pointer.
2. A small native command runner produces bounded logs and terminal receipts. A command has a stable platform-issued execution identity and a physical-generation identity. It can be inspected after the initiating request ends. Generic effect kinds do not replace command identity.
3. Distinguish transport wait, command outcome, local writer activity and durable-source coverage. A timed-out command may be stopped with partial file changes. A disconnected caller may have a still-running command. An external side effect can remain uncertain after local execution stops. Never automatically replay arbitrary commands.
4. Admission orders tool-initiated foreground mutations. It does not claim a filesystem-wide transaction or exclusion of arbitrary detached/background writers. Exact edits still validate current bytes; autosave captures observed bytes under 473/478's fidelity rules. Keep generation checks and process identity before signalling.
5. Pure authorized source inspection and bounded source capture do not queue behind an entire command. A cold read may hydrate verified source but does not install dependencies, restore/migrate D1 or launch dev/semantic roles. Runtime preparation is separate, repeatable where convergent, and reports its actual failing phase.
6. Mutating operations may return a concrete busy result naming the owning public execution. Expiry, a missing PID, a rejected RPC or receiverSettled alone is not proof of quiescence. Confirmed local settlement or confirmed physical replacement resolves local ownership; uncertainty about remote command effects remains attached to that command.
7. No PostgreSQL transaction spans provider I/O. Validate and authorize before native admission. Capture original error/cause once at its accountable boundary; preserve 450–470 diagnostics without restoring wrappers, generic labels or swallowed observations.
8. Public execution evidence is bounded and Project-authorized. Native receipts/logs/source remain untrusted bytes; a forged file cannot authorize cross-Project access, a save promotion or runtime replacement. Do not ship provider credentials to generated code.

Illustrative internal separation, not four competing sources of truth:

    execution: starting | running | exited | timed_out | cancelled | interrupted | unknown
    local_activity: active | settled | unknown
    source_save: pending | saving | saved | failed
    development_process: running | stopped | failed | unknown

Keep these meanings in their owning contracts; do not collapse them into workspace.outcome_unknown. A terminal exit is not application correctness, and a confirmed save is not a successful build.

## Public development experience

Keep workspace.exec as the start/short-wait entry point. 499 owns canonical execution IDs plus workspace.execution.inspect (bounded wait/output cursor) and workspace.execution.cancel. Extend existing process inspection so a lost start response can be reconciled without inventing a caller idempotency key or matching commands by argv. Normal reads, writes and exact edits retain their current public names.

One active foreground mutation per Project is sufficient initially. A start response lost after native launch does not permit another launch. Read-only status/wait does not restart commands, wake cold compute or extend user activity forever. Cancellation targets one known command and observes its result; transport cancellation is not rollback.

Hosted preview is absent. Basic file work does not require a local browser or semantic server or a receipt claiming that an agent read instructions. 502 replaces the queued 417–421 receipt-enforcement design with concise maintained guidance and focused contract evidence. It retains requirements clarification, exact Project selection, resumed-conversation inspection, no blind replay and truthful reporting.

## Request-budget integration

The [configuration request-budget contract](../docs/configuration.md#planned-workspace-request-budgets) adds finite wait/observer/refresh limits to 495/499, one-shot admission to 496, one observation projection to 498, and coalesced scheduling/retirement to 477/487. 486 owns adaptive visible-only UI refresh and 502 matching agent guidance. Each child records method counts at its existing proof boundary. [529](529-workspace-request-budget-acceptance.md) accepts their integrated local behavior immediately after 503 and before 492/489; 504-Q owns matched hosted request/duration evidence. No competing implementation task, permanent connection, new telemetry platform or weaker source/ownership guarantee is introduced.

## Source durability and recovery integration

471 remains source persistence/deployment owner. The following amendments supersede its older coordinator/maintenance implementation assumptions:
- 473/478 capture through the new runtime owner's bounded read lane; no secondary mutable executor and no network-length mutation lock.
- 477 moves autosave scheduling into the ProjectSandbox runtime owner. Reuse 454's classification/backoff, not its old DO topology. One alarm schedules source saves and idle work without waking cold compute or extending activity through its own scans.
- 481 selects/restores the latest confirmed source revision into genuinely fresh compute. 501 resolves execution/lifecycle state and never overwrites an uncertain live tree just because status says cold.
- 483 pins a captured remote revision and releases capture admission before upload/build waiting. No dev/semantic stop, dependency installation, Git-index mutation or D1 export merely to save.
- 487 flushes before intentional retirement and transfers the last old maintenance caller. 503 removes obsolete coordination/maintenance resources and docs; 492 may reset the development stack.
- 489 is the single coherent development rollout after all implementation children. Do not deploy partial control/receipt/API/schema changes to existing user Projects.
- 490 certifies source fidelity and exact-source release; 504 certifies continued development through failures. A matching shared run may satisfy overlapping assertions only with exact evidence references, not blanket equivalence.

Asynchronous saving has a visible unsaved window. No zero-loss guarantee is claimed. Before an intentional destructive runtime replacement, preserve accessible newer source or refuse that destruction with a precise reason. Ordinary uncertainty must not prevent inspecting/exporting saved revisions. If compute is already lost, resume from verified saved source and report possible unsaved loss; do not permanently fence the replacement.

## Executable children and dependencies

| Child | Dominant outcome | Prerequisite / execution slot |
| --- | --- | --- |
| [494](494-native-command-receipts.md) | Record native command lifecycle independently of application success | 522 and accepted 526 proof |
| [495](495-native-command-inspection-and-cancellation.md) | Inspect, wait for and cancel an exact native command | 494 |
| [530](530-short-workspace-database-phases.md) | Close workspace SQL scopes before runtime and provider waits | 495 and 522; retain current coordinator until 496 |
| [496](496-single-owner-workspace-admission.md) | Replace Project-wide effect fences with runtime-owned mutation admission | 530; migrate every existing consumer and remove the old coordinator together |
| [497](497-source-only-workspace-preparation.md) | Open and edit source without preparing the application runtime | 496; preserve 530's SQL boundary |
| [498](498-independent-workspace-observations.md) | Keep workspace diagnostics usable when optional roles fail | 497 |
| [499](499-resumable-workspace-exec.md) | Expose resumable command execution through REST and MCP | 498 |
| [500](500-website-development-validation.md) | Make Website validation appropriate for generated Projects | 499 |
| [501](501-source-preserving-workspace-recovery.md) | Recover development without manual coordinator surgery | 481 and 494–499 |
| [502](502-simple-agent-development-guidance.md) | Teach the simplified development workflow without admission receipts | 485 and 499–500 |
| [503](503-retired-workspace-coordination-removal.md) | Remove retired workspace coordination resources and instructions | 487–488 and 491 |
| [529](529-workspace-request-budget-acceptance.md) | Prove integrated request budgets before reset/cutover | 503; before 492 |
| [504](504-workspace-reliability-hosted-acceptance.md) | Accept continued development after execution and runtime failures | 490,501–503; before 517 and final 525 |

Each child follows TEMPLATE.md and owns at most three coupled milestones. Re-run sizing before assignment; split an unexpectedly broad caller migration rather than creating a generic execution framework or weakening invariants.

## Official research checked 2026-10-14

| Source | Verified constraint / design consequence |
| --- | --- |
| [Cloudflare Container API](https://developers.cloudflare.com/containers/api/durable-object-container/) | exec starts an argv process in running compute; request cancellation does not stop it; signal/kill addresses the directly launched process; observe exit and avoid signalling an exited handle. Keep guarded native cancellation and process-group ownership. |
| [Cloudflare background processes](https://developers.cloudflare.com/sandbox/commands/run-background-processes/) | Later requests cannot reuse a prior request's process handle; bounded on-disk lifecycle/output records are a supported pattern. Do not promise SDK 0.x session/process-manager methods in 1.0. |
| [Cloudflare command migration](https://developers.cloudflare.com/sandbox/sdk/migrate/commands/) | 1.0 has argv execution, explicit environment and no old core sessions; separate request waiting from process lifetime. A process-group timeout is not proof that arbitrary remote side effects never happened. |
| [Sandbox lifetime](https://developers.cloudflare.com/sandbox/concepts/lifetime/) | DO restart can leave the same container alive; disk is ephemeral on replacement; inactivity configuration must be re-established. DO eviction alone does not authorize restoring over files. |
| [R2 consistency](https://developers.cloudflare.com/r2/reference/consistency/) | Object visibility is strong, but a negative read does not settle an earlier in-flight PUT. Keep immutable convergent uploads and fenced publication. |
| [Astro Cloudflare adapter](https://docs.astro.build/en/guides/integrations-guide/cloudflare/) | Development uses workerd; build success does not prove dev runtime health. Diagnose the pinned adapter, not repeated speculative config variants. |
| [Container pricing](https://developers.cloudflare.com/containers/platform/pricing/) | Provisioned memory/disk accrue while running; CPU is active usage. Reduce needless server runtime and repeated builds; no unmeasured browser-removal savings claim. |

Pinned audit baseline: @cloudflare/sandbox 1.0.0, Node 24.21.0 image, Wrangler 4.147.0, Website Astro 6.4.8 / adapter 13.7.0, image-owned Playwright 1.63.0. Revalidate installed pins, image digest and official APIs before coding; dated documentation is not proof of the exact deployed revision.

## Proof ledger and final stop

[494’s completion record](494-native-command-receipts.md#accepted-completion--2026-10-15) supplies local evidence for protected execution identity/receipts, the atomic guest UID boundary, separate command outcome/scoped local activity, lost replies, escaped descendants, bounded output and late-launch cancellation. [495’s completion record](495-native-command-inspection-and-cancellation.md#completion-record) adds private cross-request inspect/wait/cancel, DO eviction with live compute, default and injected observer caps, disconnect release, exact cancellation/successor protection, spool quota/read-fault behavior and changed-generation refusal. These are local native proofs on their recorded image, not hosted rollout. 496/499 retain single-owner admission and public API ownership; 490/504 retain integrated source/recovery acceptance.

[496’s local completion record](496-single-owner-workspace-admission.md#accepted-local-implementation--2026-10-16) now owns the single ProjectSandbox foreground admission assertion. Its final local proof covers invalid path, settled nonzero/timeout, unknown external outcome with settled local writer, live writer exclusion, stale caller, DO eviction with running compute, physical replacement, source continuity, Project isolation, one-shot busy admission after 61 seconds, and exact release inspection. The native image remained root-owned at `/workspace`; the full source-backup file passed 27/27 with zero owned residue, native admission/checkpoint cases passed 6/6 before their redundant PostgreSQL fixture lane was removed, the moved stale-caller file passed 2/2 in native foundation, Workerd owner/continuity passed 13/13, client unit 8/8 and affected PostgreSQL integration 142/142. Retired FIFO/waiter/heartbeat/permanent-fence assertions are explicitly mapped in 496 to one-shot admission, exact native settlement and stale-owner proofs. This is local evidence only; 490/504 still own integrated source/release and hosted journeys, and 529 owns final request-budget acceptance.

[497’s local completion record](497-source-only-workspace-preparation.md#accepted-local-implementation--2026-10-16) now owns cold source-only preparation, file repair after an actual failed native package install, and a persisted inspect-first DB restore-pending fact. Focused unit 91/91, PostgreSQL hydration integration 22/22, the new native source-only case 1/1 with zero owned residue, and root 32/32 deterministic tasks passed. The unchanged R2 backup provider path retains 496's full native proof; a supplemental selected corruption case failed at the local gateway before its corruption step and is recorded separately in 497 without a success claim. 490/504 still own hosted source/recovery acceptance and 529 owns the final request-budget acceptance.

[499’s local completion record](499-resumable-workspace-exec.md#local-implementation-record--2026-10-17) owns the public Project-bound execution selector and one REST/MCP service path for start, bounded inspect/cursor and exact cancel. It maps running/unknown/nonzero/timeout results truthfully, exposes the last execution for lost-start inspection, and never replays by argv. Local shared contract, service, REST/MCP, workerd, PostgreSQL and pinned native lifecycle tests passed; the final forced repository check passed 32/32 tasks with zero cached. The native image was `sha256:b48834f96878957294b11885eedc5b8118796598fa5267f7b949b50fac163246`; native fixture cleanup reported zero owned container residue. This is local proof only: 504 still owns hosted two-request, lost-response, cancel and continued-development cases; 529 owns integrated DO call/held-duration acceptance; 490 owns source/release acceptance.

[500’s local completion record](500-website-development-validation.md#local-implementation-evidence--2026-10-17) moves immutable Website starter certification to Platform acceptance and leaves generated Project `check` with Astro/type validation and current application tests. New Website v2 is active; v1 remains retained for existing Projects. Both synthetic-origin build/Worker cases, exact native development health, local catalog migration and the forced 32/32-task deterministic gate passed; hosted Website/recovery and source/release proof remain with 504/490. No cloud rollout occurred here.

504 maintains one case ledger with assertion owner, candidate/image/config revision, local/native/hosted result, evidence reference and exact owned cleanup. Required journeys: ordinary nonzero exit; fully settled timeout; lost start/finish response; cancellation; invalid path; broken package/config; role identity mismatch; dev/semantic death; DO eviction with live compute; physical replacement; autosave while a long command runs; independent saved-source access; deployment from a pin; stale writer rejection; no duplicate command/provider side effect; isolation and bounded output. Preserve already-valid assertions and explicitly replace tests whose only purpose was permanent fencing.

Implementation is complete only when the final candidate permits continued source work and saves after ordinary execution failures, removes obsolete authority/resources/docs and passes 490/504. No task may close by adding a repair runbook that still requires manual DO ledger edits.

This planning commit changes tasks/indexes only. Active architecture docs remain current implementation truth until each implementation owner changes code and its contract together. 496 must update AGENTS.md §7 and relevant recovery rules explicitly; do not silently bypass the old invariant.

