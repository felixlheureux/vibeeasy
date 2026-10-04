# Task 193 — Native Sandbox development cutover and recovery acceptance

**Priority:** P0.
**Status:** Queued — next executable task, acceptance only. Native prerequisites and parent Task 214 are closed. [Task 220](220-development-r2-source-cutover.md) completed the full local/Neon reset, deployed GitHub-free DirectoryBackup architecture and passed three physical source+D1 recovery cycles. Continue remaining final acceptance without repeating the reset; historical failures and limits remain in the reports.
**Parent:** [188](188-sandbox-sdk-1-migration-plan.md). **Requires:** completed [189](189-sandbox-1-release-image-lifecycle.md)–[192](192-sandbox-1-workspace-integration-cleanup.md), completed [202](202-turbo-task-orchestration.md)–[206](206-test-architecture-ci-acceptance.md) under parent [201](201-cloudflare-style-test-architecture-refactor.md), final reconciliation/closure of [200](200-sandbox-migration-parallel-test-reliability.md), and closeout of [194](194-sandbox-1-review-remediation-gate.md).

## Goal / acceptance boundary

**Implementation freeze for this task:** do not add new runtime/test-harness or persistence implementation here. Route native lifecycle defects under Task 211 and source-durability work under Task 214. After Tasks 212–213 and parent Task 214 close, this task owns only final acceptance: repeated same-Project physical recovery from the finalized DirectoryBackup source backup + R2 D1 checkpoint pair, remaining semantic/public smoke, cleanup verification and closeout. GitHub must be absent from the accepted backend path.

Deploy the integrated native runtime to a verified development target and prove complete build/preview/checkpoint behavior plus recovery of an existing logical Project across runtime interruptions. Do not resume final acceptance until Tasks 212–213 are complete and parent Task 214 is closed in addition to the already closed 194/200/201–206 gates; a green serial workaround or one-off native suite run does not satisfy the pre-cutover verification gate. This is an explicit provider/product acceptance task, not another broad implementation task.

The user permits development downtime, coordinated code/schema changes and scoped disposable-state resets. No backwards-compatibility or seamless traffic migration requirement. That does not authorize production changes, deleting unrelated data, or calling an incomplete test a pass.

Task 141 remains completed. Test1's historical cause remains unproven until evidence establishes it; replacing the old daemon or passing a fresh Project test alone is not root-cause proof. Task 184's Inspector blocker is independent and must not block supported direct MCP test clients here.

## Mandatory pre-cutover review gate — 2026-10-03

Review of `migrate-sandbox-1` at `ad5feaa697ac265b9d361d2e572040549035097e` found five runtime correctness gaps after Task 192's reported green checks. That historical report is not sufficient readiness evidence for cutover.

Execute [195](195-sandbox-lease-settlement-certainty.md) → [196](196-sandbox-command-outcome-propagation.md) → [197](197-sandbox-stale-caller-fencing.md) → [198](198-sandbox-managed-role-restart.md) → [199](199-sandbox-native-cancellation-lifetime.md), then close [194](194-sandbox-1-review-remediation-gate.md) with exact tested SHA/image and the five-finding regression matrix.

Before this gate passes, do not run Task-193 staging deployment, shared-development cutover, `deleted_classes` migration or resource retirement. Read-only inventory and authoring of acceptance tests are allowed, but are not permission to bypass the gate. Tasks 141 and 189–192 retain their historical records; fix the reviewed defects in the new tasks rather than reopening them.

The required evidence is: edit conflicts preserve unsaved source without recycling; unknown command results cannot certify preparation/D1/checkpoint success; revoked callers cannot mutate replacement ownership; exited/failed roles restart safely; output deadlines never signal an already-exited native process. Re-run the full deterministic gate and the actual rebuilt-image native suite after the combined fixes. Prior isolated conversational probes or old image test logs are not acceptance evidence for the new SHA.

## Required context and exact artifacts

Read parent 188, remediation parent 194 and Tasks 195–199 reports, all migration child reports and final coverage matrix; current testing/configuration/local-development/infrastructure docs; the integration and remediation commit diffs; existing cloud preflight and fixture ownership helpers.

Starting acceptance owners:

- `tests/cloud/config.ts`, `preflight.ts`, `fixtures.ts`, `mcp.ts`, `oauth.ts`.
- `tests/cloud/providers/cloudflare.ts`, `operator-worker.ts`, `postgres.ts`.
- `workspace-cold-ensure.cloud.test.ts`, `workspace-git-recovery.cloud.test.ts`, `workspace-list.cloud.test.ts`.
- `development-db-recovery.cloud.test.ts`, `code-intelligence.cloud.test.ts`, `preview-hmr.cloud.test.ts`, `browser-loop.cloud.test.ts`, `control-panel-preview.cloud.test.ts`.
- Existing diagnostics and typed native destroy/reconciliation telemetry from 189/192.

Record exact repository SHA, helper package integrity/version, shim/custom image digest, Wrangler/workerd versions, compatibility date, Worker name/version, native container application and DO binding/class. Do not infer the running container image from package.json alone.

Recheck official deployment constraints:

- https://developers.cloudflare.com/containers/guides/migrate-to-durable-object-scheduling-policy/
- https://developers.cloudflare.com/containers/configuration/scheduling-policy/
- https://developers.cloudflare.com/sandbox/sdk/migrate/plan-the-move/
- https://developers.cloudflare.com/durable-objects/best-practices/error-handling/

Use the verified new namespace/application plan from 189. Do not try an unsupported in-place scheduling-policy change just because a separate Sandbox example describes it.

## Milestone 1 — Isolated native acceptance and cutover inventory

### Environment safety

Run standard typed preflight. Target development or an owned isolated staging deployment only. Check actual account/environment/binding identities, not only name suffixes. Staging must have distinct Worker, native DO namespace and container application names; a different Worker name alone is not container isolation.

Use dedicated admitted test users and uniquely named Projects. All reset/cleanup targets must originate from this run's owned fixture records. Do not pass Test1's ID into generic fixtures or fall back to an existing user Project when creation fails. Capture bounded diagnostics before cleanup, with trace/error/operation and explicit destroy reason; do not emit credentials, source bodies, signed URLs or private OAuth artifacts.

### Data/reset inventory

**Updated clean-cut authorization (2026-10-04):** Task 226 rebases the entire PostgreSQL schema/migration history to one clean baseline, and Task 220 fully resets the Neon development database before final acceptance. All existing development DB rows—including Auth identities/sessions, workspaces, Projects, checkpoints and other control-plane data—are disposable. Task 193 final acceptance must use fresh post-reset identities/workspaces/Projects and the finalized architecture. Historical Test1 evidence remains documentation only.

The reset must prove the exact Neon development target, stop old writers first, clean disposable Project-owned external artifacts before ownership rows disappear, apply only Task 226's fresh baseline, and preserve production/shared infrastructure. No existing development Auth/account rows are retained.

Removing a Wrangler entry does not remove the cloud application. Record the exact retirement actions and resource owners. Do not delete OpenTofu-managed infrastructure out-of-band then leave state inconsistent. Do not rewrite already-applied DO migration tags. Unrelated ProjectCoordinator, BrowserQuotaLedger, Auth, Neon/Hyperdrive, R2, domains and production resources stay outside the reset unless the migration has an explicit demonstrated dependency and scoped change.

### Initial product journey on native staging

Use the real current MCP HTTP client and Auth-issued token, not mocked adapters:

1. Create an owned Project through the public tool. Verify correct identity/ownership.
2. Observe status while cold without waking compute; then read/list source. Validate bounded results.
3. Perform a focused source edit, run a real build/test command and confirm source readback. The command must execute in the right cwd/env and produce real bounded output.
4. Prepare preview via `browser.open` without a redundant public ensure preflight. Verify rendered application and browser inspect/interact/screenshot.
5. Exercise explicit ensure for its preview URL path; verify dashboard Open Preview with actual auth/bootstrap cookies and HTTP/WebSocket HMR. No public native control/semantic port access.
6. Modify supported D1 data through the generated application, checkpoint with source, independently verify durable Git SHA and snapshot pairing, and recover the pair after an owned cold replacement.
7. Load TypeScript semantics, edit source, verify new diagnostics/locations/outline after synchronization, then read/exec again. A semantic-only green result does not prove post-semantic source execution.

Reuse focused existing suites; do not build a parallel generic acceptance framework. If OAuth preflight fails before Project creation, classify it as an environment/Auth blocker and preserve runtime tests as unexecuted—not failed native recovery and not passed.

## Milestone 2 — Existing-Project interruption proof

Fresh Projects are insufficient. Add a narrow `workspace-native-recovery.cloud.test.ts` or extend the closest existing provider suite with clearly separated cases. Run repeated cycles on the **same owned logical Project**, with a bounded repetition count (at least three supported recovery cycles as a regression sample, not a statistical reliability claim).

### A. DO memory/connection interruption with surviving compute

Through a documented supported test harness/provider mechanism, reset/evict only the owned Project DO or sever the owned RPC connection. Do not introduce a publicly callable crash/reset route. If Cloudflare cannot expose that exact mechanism safely, record the limitation; do not substitute physical destroy and label it a DO-only reset.

Prove fresh-stub observation and whether the physical container survived, using generation/role evidence from the runtime rather than an invented provider guarantee. With surviving compute, an unsaved synthetic file and healthy dev/semantic process must not be overwritten or duplicated because DO memory restarted. Egress/inactivity setup must be restored.

### B. Physical replacement / idle resume

Checkpoint a unique source and D1 marker, then stop/destroy only owned physical compute through the privileged fixture. Re-ensure the same Project ID using fresh handles. Prove exact durable source/DB recovery, fresh generation-local processes, build/test success and real preview. A process handle from the prior generation must not be reused.

Also exercise the intended inactivity behavior: idle work can stop; subsequent explicit work resumes safely. Ensure a permanent monitor, HMR bridge or semantic sidecar has not accidentally defeated the idle policy. Keep the verification bounded and do not alter production timing just to shorten the test.

### C. Lost response after a possible mutation

Use an owned, bounded synthetic command that changes a marker/counter before its response is lost. Demonstrate that VibeEasy returns/handles unknown outcome without automatic duplicate execution and that subsequent observation can determine the actual state. If only deterministic failure injection is feasible, label it local proof; real physical reset does not prove every admitted-RPC loss case.

Check lease/fencing while two requests target the same Project, failed fresh observation, and deadline exhaustion. Never treat a missing process record as proof no mutation occurred. An edit conflict or uncertainty alone must not trigger destructive recovery. Any remaining explicit lease-recovery shutdown must follow Task 197's proven admission/settlement model, protect replacement ownership and record its data consequences; do not describe a path that still exists as absent.

### D. Explicit destroy attribution

Observe distinct typed reasons for test physical reset versus cleanup and correct operation/run correlation. No attribution claim is made about Test1's old destroy unless actual historical evidence supports it.

### E. Post-review regression continuity

On the same owned Project, carry forward the Task-194 cases through the real public/runtime path where the supported fixture permits:

- Write an unsaved marker; trigger missing and ambiguous edit context; immediately read it back. Verify no physical recycle, no generation replacement and no unnecessary lease-expiry wait.
- Produce or inject an explicitly unknown internal command result at a supported test boundary. It cannot yield successful preparation, import or checkpoint certification. Distinguish deterministic injection from real-provider evidence; never add a public arbitrary fault switch.
- Revoke a paused old caller and admit replacement work only after prior effects settle. Resume the old continuation and verify no stale write/exec/start/cleanup/publication is accepted. Cite the native/DB race tests for boundaries not safely injectable in cloud.
- Terminate only the owned semantic/dev role, then verify the next request restarts it and later source/exec/preview operations work without another manual reset.
- Rerun the native exit-before-output-drain regression for the exact cutover image/runtime. If the precise cloud timing cannot be induced safely, report that limit rather than claiming the absence of a late signal from a happy-path run.

These checks complement, not replace, source/D1 durability and repeated same-Project recovery. No Test1 reset or production fault injection.

### Evidence rules

Keep separate results for deterministic A/B-stub regression, native provider interruption, physical replacement, fresh-project compatibility and the historical incident. Do not reproduce a Cloudflare storage failure by corrupting storage, flooding resources or resetting non-owned objects. If the storage-reset trigger remains unavailable, say so; prove the reachable recovery contracts and retain the historical limitation.

## Milestone 3 — One deliberate development cutover and retirement

Only after the integrated gate and staging acceptance pass:

- Freeze affected development writes and confirm no active checkpoint/command remains unfenced. Task 220 owns the full Neon development reset; this acceptance task operates only on the fresh post-reset database/environment rather than reusing old identities or Projects.
- Deploy the complete native Worker/config/image to the verified development target through its existing toolchain. Resolve every Project through the new binding in the same application version; no percentage rollout routing one logical Project to two runtime namespaces.
- Apply only required database/DO/schema changes. Development downtime and reconnecting clients are acceptable. Do not transfer live process handles or pretend unsaved memory is durable.
- Verify routes/bindings/application readiness after deployment, not just CLI exit status. A partially applied provider change is a failed cutover, with state recorded before another attempt.
- Rerun representative source/exec/semantic/checkpoint/D1/preview/HMR/browser smoke on owned Projects using the deployed release. Distinguish code release from old physical container generation.
- Retire old compute/application/class/binding resources in the supported order once their data is retained or intentionally discarded. Remove temporary exports, migration-only config, helper scripts and dependency residues. No permanent old-SDK fallback remains.
- Rerun parity, generated types/config and full deterministic checks after final cleanup. Update active docs to the single supported path and mark each child/parent complete only with actual evidence.

### Failure/rollback plan

Document the provider's exact supported reversal limits before cutover. A new native namespace is not the old namespace; post-cutover writes do not appear automatically in the old one. A converted scheduling-policy class may be irreversible. Therefore do not promise `wrangler rollback` to old code restores a usable old runtime.

Prefer a verified native-compatible recovery artifact/forward fix. Recreating a disposable development target is allowed only with its recorded checkpoint/reset disposition and IaC reconciliation. No automatic fallback to the preview SDK or repeated blind deploy/destroy cycles. Preserve the failed deployment's version/resource evidence before recovery.

## Verification ladder

Before and after cutover:

```bash
corepack pnpm check
corepack pnpm check:architecture
corepack pnpm docs:check
git diff --check
```

Run exact current `test:cloud` invocations for the relevant named suites above, plus native recovery coverage. Missing prerequisites, skipped suites, stale deployed release or failures before the target scenario are never passes. Do not retry a failed mutation suite without inspecting and cleaning only its owned resources.

The local llama.cpp suite may be rerun as additional MCP client regression, but its DB-only/provider-substituted scenarios do not prove native Cloudflare runtime behavior. Inspector #2517 remains a separate blocker; do not patch it or lower its acceptance to make this migration green.

## Acceptance criteria

- [x] Task 194 is closed through Task 206 operator acceptance; exact passing/failing/waived and unexecuted evidence remains qualified.
- [x] Exact native artifacts and actual deployed Worker/container identities are recorded.
- [x] Staging/environment/resource isolation and the development data reset/disposition boundary are verified.
- [x] Real source/edit/exec/build, semantics-after-edit, Browser Run and preview/HMR flows pass on the recorded staging/development artifacts.
- [ ] Source+D1 checkpoint and exact-pair cold restoration pass through real providers.
- [ ] Same-Project recovery is tested repeatedly; DO-only, physical reset and lost-response evidence are accurately distinguished.
- [x] Failed transport is not reused; unknown mutations are not replayed or certified successful; conflict handling cannot trigger destructive recovery.
- [x] Stale callers are fenced, managed roles recover on the next valid request, and native post-exit cancellation is absent in the required regressions.
- [x] Destruction is owned and attributed; any lease-recovery shutdown follows the proven settlement model; Test1 is not reused as a fault-injection fixture.
- [x] Complete development cutover and obsolete-resource/code cleanup finish, or a precise pending blocker is recorded.
- [ ] Final repository/config/image gates are green; no production changes or permanent compatibility layer.
- [x] Historical Test1 causality and untested provider fault mechanisms remain explicitly qualified.

## Stop / report

Report tested commit/artifacts; Task-194 closure and five-finding matrix; environment and data disposition; exact suites and results; native versus local proof; reset cycle evidence; unknown-outcome/lease behavior; rollout/retirement actions; rollback limits; final resource inventory; remaining historical uncertainty; docs and checks. Stop after verified development migration. Do not broaden into production rollout, platform redesign or Task 187 approval changes.

## Task 192 config handoff

The reviewed config retains applied v1–v5 history and appends v6 `deleted_classes: ["Sandbox"]`. Pinned Miniflare derives exported DO classes from migration history, so leaving the removed class live prevents local Worker startup. This config has not been deployed. Before applying it to shared development, inventory the exact old namespace/application and dependent bindings, stop old writers, preserve retained checkpoint/source/incident evidence and explicitly classify its remaining runtime data as disposable. Follow the [supported deletion migration](https://developers.cloudflare.com/durable-objects/reference/durable-object-class-migrations-legacy/); it permanently removes that class's stored DO data. Remove the old container application through its authoritative provider owner after native shutdown/disposition, and verify the final inventory. Do not infer container application deletion from the class/config removal. ProjectCoordinator, BrowserQuotaLedger and control-plane PostgreSQL remain outside this retirement.

## Current execution evidence — 2026-10-03

Baseline: `d355bfbebb28c1f7b5fb2e81cff7c2e6fd661b5a` plus this task's working-tree changes. Tasks 194/200/201 are operator-accepted through 206; their exceptions are preserved. The user confirmed development-only scope, exclusion of Workers-for-Platforms dispatch namespaces, allowance for development Sandbox Durable Object namespaces, and permission to discard disposable development data if needed. No retained development data has been deleted; exact owned synthetic fixture cleanup is recorded below.

Read-only development inventory (actual API + PostgreSQL observations):

| Resource | Observed identity / disposition |
| --- | --- |
| Cloudflare account | `672764fb301314616907f08c99358164` |
| Worker | `api-dev`, ready release `d131cfc555c82227a8bd20dc90c7d7e190095210` |
| Auth | `auth-dev`, ready release `566da80886914d1dd7e88f79a09def6c15b75624` |
| Old container application | `a03acadc-51a0-4d1d-9d4a-0004892bba08`, `api-dev-sandbox`, version 13, `default` scheduling |
| Old image | `registry.cloudflare.com/672764fb301314616907f08c99358164/api-dev-sandbox@sha256:d75fdbe288569d43db67750a60bed35fea6327a4c787cfb21919f02e28c78ecd` |
| Old Sandbox namespace | `9b0be6a9c28c4a7bb036ee657d5ae474`; the configured cloud-test application still selects this old runtime |
| Retained coordinator / browser quota | `04b1d0f22e3e46cc892d54193cca0e39` / `0d18c4b8db8047f1844b95e64528f098` |
| Hyperdrive / snapshot bucket | `eff3c3328b12413b9efafdf1ee226aea` / `snapshots-dev`; retained, OpenTofu-owned |
| PostgreSQL | `neondb`, `public`; no schema reset required by these changes |
| Existing Project | Test1, internal `01a0fed7-ccf2-7cf7-b786-6d2fc5482975`, repository number `1402436333`, no current development checkpoint pair; unchanged |
| Native application / namespace | None deployed at inventory time |

Current [Containers migration guidance](https://developers.cloudflare.com/containers/guides/migrate-to-durable-object-scheduling-policy/) confirms a replacement application needs a new class and namespace; an existing application's scheduling policy cannot change in place. [Legacy class deletion guidance](https://developers.cloudflare.com/durable-objects/reference/durable-object-class-migrations-legacy/) confirms v6 permanently deletes the old class's DO storage. No old-code rollback promise is made: a native-compatible forward fix is required after retirement. Existing PostgreSQL, repositories, R2, ProjectCoordinator and BrowserQuotaLedger remain outside retirement. Old application deletion must be verified separately from the class migration. Current scheduling, Sandbox migration and DO error-handling docs were also reviewed; local legacy skill examples were not copied into the native API implementation.

Implemented acceptance preparation reuses the existing `development-db-recovery.cloud.test.ts`, `CloudAcceptanceWorld`, current MCP/OAuth clients and provider fixtures. It removes stale creation arguments, shares the owned PostgreSQL fixture with OAuth, and repeats three source/D1 checkpoint + dirty mutation + physical replacement cycles on one owned Project. PostgreSQL ready-pair ownership/status and exact GitHub source are independently checked; signed preview, semantic outline followed by source read/typecheck/build, clean Git state, changed boot identity, ephemeral sentinel loss and integer-extreme D1 values remain asserted. New read-only native-target inspection refuses an application/account/scheduling/Worker-namespace mismatch before fixture creation. Seven deterministic guard tests cover successful identity matching, old policy, wrong account/application, absent namespace, mismatched binding and provider rejection. No public fault switch or parallel acceptance framework was added.

An isolated temporary staging configuration was prepared and dry-run built with Worker `task193-native-stage`, separate container application name `task193-native-stage-project-sandbox`, and separate ProjectSandbox/ProjectCoordinator/BrowserQuotaLedger classes. Its data upstreams are development Hyperdrive/R2, with a separately deployed staging Auth Worker; it has no production or dispatch binding and does not apply `api-dev`'s v6 migration. Wrangler 4.136.2 dry run passed. The current Dockerfile rebuilt from cache with linux/amd64 manifest `sha256:4e88257c5c9712a7f9da4c95443e17308017d6850932d02ce6658e6e53308e3c`, config `sha256:b2407345e281f17d000d48cf371f2c94924f6d61f7b125b628106c9d8777b7e8`; shim 1.0.0 is pinned to `sha256:5bc187515bad0d9d486a4f1476f7d8ad39fe97c57965f044e4b0a0dcc93eac06`. Package integrity remains `sha512-+TZVuCey6OBDTvPLWisq4Ie7/R5Zy3zFyYOFCNRpdEIyQsKq3xwzpctonE43DfZ+wYZvvu6QYpR138PayDjF+A==`. Compatibility date is 2026-09-21, pinned workerd is 1.20260921.1. A dry run supplies neither cloud application identity nor deployed-image proof. Staging deployment and routing observations are recorded below; production routing remains untouched.

Verification so far: standard development preflight passed; the focused real-cloud suite **failed native-target preflight** against the old application before authentication/Project creation. Its three recovery cycles, semantics/build and preview cases are **unexecuted**, not passing. The first full deterministic run caught a reused `Response` object in the new test's provider-error fixture; that fixture was corrected. Final full deterministic check passed **999 tests**, all 25 Turbo tasks, generated types/tooling typechecks, dashboard build, live starter D1 and static checks (82.675 seconds). Focused native-target tests passed 7/7; standalone cloud TypeScript, architecture, Sandbox parity, docs and whitespace checks passed. Existing warnings remain. The aggregate native outcome and subsequent staging work are recorded below. Shared-development cutover, v6 application, old-resource retirement, PostgreSQL reset and production changes remain unexecuted.


The rebuilt local native image `sha256:d5c96d35d72e3722e654459ec6c6758ca9c4507ab2164deefb8199e18100421e` passed the complete explicit native runtime suite: **29 tests across seven files**, 325.68 seconds, exit 0. Expected exercised failure diagnostics in that suite are not runner failures. A subsequent full deterministic gate passed **1000 tests / 25 Turbo tasks**, 121.003 seconds. These precede the final cloud-fixture corrections and must be refreshed when those settle. Native tests establish the deterministic race/unknown-outcome/cancellation contracts; they do not establish Cloudflare-only eviction or historical Test1 causality.

Two isolated image-upload attempts failed (registry response-header timeout, then upload connection closed). Provider state was inspected before retry: only the owned secret-bearing Worker shell existed, with no native application or namespaces. That exact shell was removed and its absence verified. After the operator reported a network interruption, registry connectivity recovered; publishing the reviewed image succeeded. Actual isolated resources now observed:

| Staging resource | Provider identity |
| --- | --- |
| Platform Worker | `task193-native-stage`, origin `https://task193-native-stage.vibeeasy.workers.dev`, current version `596aecf9-b7ae-42ce-931d-ec5a003c0f6b` (canonical command result correction; previous preview correction `91553cd5-68be-49da-895b-b30195b4da0f`) |
| Auth Worker | `task193-auth-stage`, origin `https://task193-auth-stage.vibeeasy.workers.dev`, version `b349fa3f-0a2f-4438-8060-a927d5bf6740` |
| Native application / ProjectSandbox namespace | `d5bc37ac9c6c4ac8995c36678baabeff`, application `task193-native-stage-project-sandbox`, `durable_object` scheduling |
| Staging coordinator / browser quota namespaces | `6ff466f682f64ff09d56d52acf5a7e80` / `6b44f42351934187be4dae60b80e3af5` |
| Uploaded native image | `registry.cloudflare.com/672764fb301314616907f08c99358164/task193-native-stage-projectsandbox-project@sha256:4e88257c5c9712a7f9da4c95443e17308017d6850932d02ce6658e6e53308e3c` |

Auth and Platform use their own mutually aligned staging issuer/resource URLs, the development Hyperdrive/PostgreSQL and snapshot bucket, and no production/dispatch binding. Namespace identity is verified against actual Worker settings before fixture creation. The observed native application ID is 32 hexadecimal characters; the acceptance validator now supports that observed provider format alongside legacy UUIDs (five deterministic cases).

The attempted staging preview route `stage193-p-*.vibeeasy.dev/*` was rejected by Cloudflare (10022: unsupported wildcard position); no route was created by that attempt. Acceptance now uses an exact owned Project hostname through targeted development OpenTofu plan/apply and targeted retirement in `finally`, reusing existing wildcard DNS/TLS. No broad shared-development route was changed.

Early staging attempts stopped before Project creation: one temporary test-target alias selected the old application and correctly failed the guard; after correction native identity preflight passed, but the OAuth fixture expected obsolete sign-in wording. The fixture now inspects the actual rendered credential form with Playwright. A first selector matched social-provider submit buttons as well and was narrowed to the credential submit. Exact synthetic identity ownership is recorded before signup; workspace ownership is captured before authorization. These are fixture corrections, not native recovery passes. The interrupted subsequent run has no result and no created Project/active native container in read-only inspection. A new owned acceptance run is in progress; its results must be recorded before cutover.


The next attempt reached native source hydration but failed preview URL issuance. Live structured tracing identified `Invalid preview host prefix` (error `d019b8c8-9c7b-4bd4-a9d3-4b107b5095ad`); this was an isolated staging configuration error, not native boot/recovery evidence. The temporary configuration now reuses canonical `p-`, and its exact owned Project route uses `buildPreviewHost`. No public hostname contract was widened. Both staging `/ready` endpoints independently verified development, contract v1 and release `d355bfbebb28c1f7b5fb2e81cff7c2e6fd661b5a`.

**Staging source+D1 acceptance passed** after that correction: `development-db-recovery.cloud.test.ts`, one test, **three physical replacement cycles on the same owned Project**, 497.18 seconds, exit 0. Owned run `cloud-92166111`, internal Project `01a10411-2cf2-7eb8-bde0-d359f5378369`, public `prj_01m4212b7jftwbvr6kb7tkf0v9`. Each cycle asserted missing/ambiguous edit conflicts preserve unsaved bytes and physical boot identity, exact GitHub source/ready PostgreSQL checkpoint-snapshot pair, dirty source/D1 state before reset, changed boot identity and lost ephemeral sentinel afterward, exact restored source/SHA/clean Git/D1 rows, semantic outline followed by real read/typecheck/build, and rendered signed preview. This is a bounded regression sample, not reliability statistics, DO-only reset proof or arbitrary lost-RPC proof. The test's owned repository, Project, identity/workspace and native compute cleanup completed; its exact preview route was retired through OpenTofu.

Actual provider image evidence during that run came from the documented [native instance API](https://developers.cloudflare.com/api/resources/containers/subresources/applications/subresources/instances/methods/list/): actor `37aec5e5ceb27b1d0c020ea674df9ec473a3df35bc890cd3f9bf99e214238a98`, owned Project name above, running in `ewr16`, reporting the uploaded `sha256:4e88257c5c9712a7f9da4c95443e17308017d6850932d02ce6658e6e53308e3c` image. A mid-run independent PostgreSQL observation showed ready checkpoint `01a10414-eb56-70f0-97f2-70384dbf3bf9`, SHA `61e6f35ecd2eba5761a8efaaafec0dbd1eb5f5b9`, ready snapshot size 1,134 bytes. The test independently checked each cycle's pair before cleanup.

Pinned Wrangler 4.136.2's `containers instances` command validates only UUID application IDs and cannot inspect the new 32-hex native application. Its existing fixture diagnostic path was replaced by documented `instances-v2` with provider-side name-prefix filtering, exact-name selection, bounded pages/records and validated ownership/state metadata. Missing names retain actual actor identity. Fourteen deterministic observation/cleanup cases pass, including pagination, cross-application rejection, provider failure and explicit inspection bounds; seven target-guard cases also pass. This is diagnostic metadata, never business truth or destructive target discovery.

One interrupted synthetic signup remained after the killed process: exact user `WsNhzaPCKywdOzT7HATzDGtKCHOU3ZwL`, workspace `01a10407-0e6e-7ecd-a95f-f0d82b6d7db5`. Their exact email/name/ownership and absence of Projects were verified, then the existing owned PostgreSQL fixture removed them. Test1 was untouched. Existing Browser Run and semantic suites now use current name-only Project creation, record identity before signup and workspace before authorization. Browser Run proves cold `browser.open` without an ensure prerequisite. The semantic suite additionally checks managed role termination/restart without physical replacement, source/real execution after semantics, and provider-observed inactivity plus checkpointed resume. These two cloud suites are running; their outcome remains pending.


The next grouped staging run completed in 258.69 seconds: Browser Run **passed** cold `browser.open`, signed preview bootstrap, retained-session HMR, interaction, application error/recovery, bounded event cursors and JPEG screenshot assertions. Code intelligence reached cross-file semantic/diagnostic assertions but **failed** the first subsequent source command: the real SDK, after `tools/list`, rejected an additional property in the advertised `workspace.exec` output. Native framing `kind: "result"` was being spread through `runCommand` into the public response. The provider-to-IDE boundary now maps only the six canonical result fields, preserving timeout/unknown-outcome semantics. D1 recovery acceptance also loads advertised tool schemas so future SDK calls validate every reply.

Focused native command boundary tests passed 17/17; the full deterministic gate passed **1,009 tests / 25 tasks**, 64.93 seconds after correcting import order in the temporary staging copies. The complete native rerun then passed 28 tests and failed the D1 integration fixture solely because it still required native framing from the normalized IDE result. That fixture now validates the strict public schema and all prior exit/timeout/truncation/certainty requirements. Direct native RPC fixtures retain their native-frame requirement. Twelve deterministic setup-admission cases cover both boundaries, including unknown outcomes and frame rejection. The subsequent complete native rerun is pending. Neither semantic managed-role nor cloud inactivity cases were reached in the failed staging attempt; they remain unexecuted until the corrected deployment passes.

The corrected native suite passed **29/29 tests in seven files**, 332.90 seconds. Corrected staging code intelligence and preview HMR both passed (503.53 seconds): semantic/dev roles restarted on subsequent valid requests without physical replacement; provider-observed inactivity was followed by checkpointed resume and real source/semantic/typecheck/build checks. HMR retained page state, received the WebSocket update, and rejected the other owned Project's origin. Temporary exact preview routes were retired.

Acceptance cleanup inspection found four R2 objects left by the earlier fixtures after PostgreSQL ownership rows were removed: three for the recorded recovery Project and one for owned semantic Project `01a1042e-833c-7a09-819b-8709c6b97695` (`prj_01m422x0swf84r36w7173bjxmn`). Both ownership receipts came from the completed tests and exact owned route/structured checkpoint evidence. Scoped inspection and the private loopback operator deleted these four objects and independently verified both prefixes empty. No bucket-wide deletion occurred. The fixture now retains PostgreSQL snapshot/Project ownership until its recorded objects are deleted and absence verified through the target's actual R2 binding. Eight operator selector/unknown-outcome tests and a real PostgreSQL ownership-preservation test pass. Current [remote binding support](https://developers.cloudflare.com/workers/local-development/bindings-per-env/) and [R2 consistency and 1,000-key delete limit](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/) were checked against pinned Wrangler.

The complete pre-cutover deterministic gate passed **1,024 tests / 25 Turbo tasks**, 84.205 seconds, including the real PostgreSQL cleanup test, generated types, tooling, architecture/docs/config checks and starter D1. The development-only complete cutover configuration dry run passed; it preserves coordinator/browser quota, Hyperdrive/R2/Auth identities, includes the reviewed v1–v6 migration history, and has no dispatch namespace. Shared development routing freeze, native publication and final retirement remain pending at this point.

## Development cutover — 2026-10-04 UTC

Development-only routing was frozen through the infrastructure owner: a temporary `task193-dev-maintenance` Worker, targeted saved OpenTofu plans for the Platform/apex Custom Domains and preview wildcard route. Actual API, apex and an exact Project preview request all returned the maintenance 503. Old application health reported zero active/assigned/starting compute; PostgreSQL had no unsettled development checkpoint. Test1's durable Project and Git repository were retained, and its old uncheckpointed runtime data was intentionally disposable under the user's explicit authorization. No PostgreSQL/schema reset was necessary.

The canonical complete development configuration was published in one controlled Wrangler attempt, with projected secrets through stdin, no automatic deploy retry and no percentage split between runtimes. Worker `api-dev` version **`e221d163-25be-4b98-8488-86861d6b1724`** now owns native application/ProjectSandbox namespace **`ed09350c2a0940cf8ac2bff08bdb472a`**, `vibeeasy-development-project-sandbox`, `durable_object` policy. Actual settings/application and retained coordinator, browser quota, Hyperdrive and R2 bindings were verified. The reviewed v6 permanently removed old namespace `9b0be6a9c28c4a7bb036ee657d5ae474`. The separate idle old container application was deleted through its provider owner, and its absence was independently verified.

Development preview ingress `sandbox-dev` version `f7472655-8924-463f-8a27-a8471ca75e82` and dashboard `dash-dev` version `b71b572d-c3a3-456d-9c15-79fa8fe23720` were built/published through the existing Wrangler toolchain. The temporary routing override was removed; a reviewed targeted saved plan restored all three routes to `api-dev`. The cloud-test application coordinate now selects the verified native ID. Standard typed preflight passes Platform release `d355bfbebb28c1f7b5fb2e81cff7c2e6fd661b5a`, retained Auth release `566da80886914d1dd7e88f79a09def6c15b75624`, contract v1. The release SHA identifies the baseline; the explicit working-tree changes and immutable Worker version identify this acceptance artifact.

Owned staging application `d5bc37ac9c6c4ac8995c36678baabeff`, staging Platform/Auth Workers and maintenance Worker were retired and independently verified absent. All three staging namespaces are absent. Exact temporary staging routes, their declarations, routing override and copied test files are removed. No production resource, deployment or dispatch namespace was created/modified. The native uploaded image is `registry.cloudflare.com/672764fb301314616907f08c99358164/api-dev-projectsandbox-project@sha256:4e88257c5c9712a7f9da4c95443e17308017d6850932d02ce6658e6e53308e3c`; an actual running owned development instance reported that image (actor `ae28d0ff0f6361e2d397d5d009ec244e13b630e9b8c4ed968329b233e34470da`). Code release and physical generation evidence are recorded separately.

The final deterministic run passed **1,024 tests / 25 tasks**, 75.872 seconds, after temporary test removal and the cold-source/directory fixture corrections. The first six-suite canonical development run completed in **1,334.28 seconds: three passed, three failed**. Browser Run, preview HMR and bounded directory listing passed. The semantic, checkpoint and dashboard failures are recorded below; none is counted as a pass. Command: `corepack pnpm test:cloud tests/cloud/development-db-recovery.cloud.test.ts tests/cloud/code-intelligence.cloud.test.ts tests/cloud/browser-loop.cloud.test.ts tests/cloud/preview-hmr.cloud.test.ts tests/cloud/control-panel-preview.cloud.test.ts tests/cloud/workspace-list.cloud.test.ts`.

The first shared-development semantic attempt failed before recovery cases (151.94 seconds), error `15a407d6-d1ad-4d4c-8f69-44b09f87444d`. A read-only Workers Observability query restricted to that exact error and timeframe established `semantic_query_project_load_timeout`. This is the first cold semantic project load; it is not a managed-role or idle recovery failure and is not counted as a pass. Its owned compute/repository/Project/identity cleanup completed; independent PostgreSQL inventory confirmed its Project absent before any new attempt. Other development suites continue. No timeout/assertion was loosened and no mutation was replayed. The full development OpenTofu plan reports **no changes** after route restoration; shared infrastructure/state is reconciled.

## Recovery evidence boundaries

| Reviewed invariant | Highest-fidelity executed evidence | Cloud limitation |
| --- | --- | --- |
| F1: settled edit conflict preserves unsaved work | Native combined regression, three same-Project staging cycles and two completed development cycles | Full three-cycle development acceptance pending |
| F2: unknown result cannot certify orchestration | Native/real-PostgreSQL command/checkpoint admission and strict result tests; public MCP schema validation; development checkpoint refused unknown supervision outcome | No public arbitrary fault-injection endpoint |
| F3: stale caller cannot mutate replacement ownership | Native/DO/PostgreSQL receiver admission, settlement and publication races | No safely exposed Cloudflare DO-only eviction or lost-RPC trigger was used |
| F4: managed role restarts without replacing compute | Same-Project real staging and development semantic/dev role termination, next-request restart and idle resume | First development attempt timed out before this case; fresh focused run passed |
| F5: exited native process is not canceled by later output deadline | Complete 29-test native suite on the recorded image/runtime, including controlled drain barriers | Exact timing not induced on Cloudflare; no happy-path negative claim |

Physical destruction, inactivity resume, DO-memory eviction and lost-response injection remain distinct claims. The repeated owned physical resets prove exact source/D1 restoration; they do not prove DO-only eviction or every admitted-RPC loss. Staging success and development migration do not establish Test1's historical storage-reset cause. No new public crash/reset route, legacy runtime fallback, schema reset or production test was added.

Shared-development recovery run `cloud-2697b2de`, Project `01a10445-0aaa-7135-8c0f-380a4852f05b`, completed **two full physical replacement cycles** with exact source/D1 restoration, semantic outline followed by source/typecheck/build and real signed preview. Cycle 1 paired SHA `376c373ecbb19a3bbfefec7f710ca29ee8bcf0f9` with checkpoint `01a10447-ffb2-724a-897f-6a5fb6444313` / snapshot `01a10447-faca-7839-b8ec-29bbe80bf90f`; cycle 2 paired SHA `ee2c6983cc2124fc7223b7cc89b26d50ca79cbb5` with checkpoint `01a1044c-6423-718e-a2e4-2635f45a0c1e` / snapshot `01a1044c-5f3e-7e66-b3b3-a55c7cdc2415`. Observed boot identities changed `72b768f9-75dd-4a02-b4d2-e85be1b2bd99` → `9fca02fb-ea63-4741-8909-3fe615f49c8a` → `dcec37ac-593c-4af8-8ef0-f6bb2667d897`.

The third checkpoint failed with **`workspace.outcome_unknown` / `inspect_first`**, error `cbec001b-0cbc-4f15-b342-fb1ee1b4e2db`, so the 738.18-second suite is **failed**, not a three-cycle pass. An exact-error read-only telemetry query established the failure arose in `quiesceDevServer` / `prepareLocalCheckpoint`, cause `Native supervision failed`; the existing supervisor intentionally suppresses more specific guest failures, so the precise reason is unproven. Failure diagnostics observed the prior cycle-2 Git SHA still current, with no successful third checkpoint claimed. There was no automatic mutation replay. The owned compute/repository/Project/identity cleanup completed and both recorded R2 snapshots were deleted and absence verified before PostgreSQL ownership cleanup. Remaining suites continue; a fresh owned rerun requires independent cleanup inspection first.

The dashboard attempt stopped at its stale sign-in transport assertion (28.73 seconds): actual sign-in 204, authenticated identity 200. Current `apps/control-panel/src/worker.ts`, its Worker tests and `features/auth/api.ts` explicitly define no-content 204; the cloud fixture is corrected to that existing authoritative contract. No production or preview behavior changed, and the actual authenticated identity, detached opener, signed host-only cookie and credential-isolation assertions remain. It was not a passing preview test. Cloud TypeScript and focused formatting checks pass after the fixture correction (existing warning retained).

Before a fresh owned rerun, independent PostgreSQL inspection found only retained Test1 and no synthetic identities/checkpoints; exact failed-run Git repositories were absent, Test1's private repository identity was retained, all inspected native instances were stopped, and the three recorded snapshot prefixes were empty. No failed checkpoint was replayed. The focused rerun used new owned Projects with unchanged recovery assertions: `corepack pnpm test:cloud tests/cloud/development-db-recovery.cloud.test.ts tests/cloud/code-intelligence.cloud.test.ts tests/cloud/control-panel-preview.cloud.test.ts`. It completed in **766.39 seconds: two passed, one failed**. Code intelligence proved managed-role restart and inactivity resume; dashboard preview passed with the current sign-in contract.

Recovery Project `01a1045a-3f12-73e9-afca-65f5ed6a8ce7`, run `cloud-c8f99474`, restored its first source/D1 pair after physical replacement, then failed at `code.outline` before the first cycle's build/preview assertions. Error `5f1ba573-f795-45da-b631-15a16aa41eab` was independently traced to **`semantic_query_tsserver_project_info_timeout`**, distinct from the earlier project-load timeout. This is not a completed cycle or a three-cycle pass. Its one snapshot was deleted and verified absent before PostgreSQL ownership cleanup; subsequent read-only PostgreSQL inventory again found only Test1 and no synthetic identity/checkpoint rows. A scoped fresh-Project timing diagnostic is investigating the pinned bridge with the unchanged 30-second deadline; neither a timeout increase nor an automatic replay is used.

The bounded timing diagnostic used a copy of the deployed bridge on owned compute, recording only request IDs/methods/progress timings. Its initial unsupported public timeout argument was rejected before command admission and corrected after owned cleanup. A completed probe's passing-test console output was suppressed by the runner, so no timing result is claimed for it. The artifact-capture attempt then failed dev-server readiness before semantic execution, error `8c324d89-c09e-484d-87f2-28dbf3c1a324` (`inspect_first`); read-only telemetry confirmed that phase, and its owned fixture was cleaned without replay. The final probe installed dependencies without starting dev compute processes and captured a **200 outline response in 26,604 ms** on owned Project `prj_01m42776m7fz9rzyy0ty8tyrm0`. Initial progress ran from 2,884 to 26,400 ms; `projectInfo` triggered a second progress cycle before returning at 27,381 ms, and symbols returned at 27,698 ms from bridge startup. This demonstrates limited margin under the former 30-second budget, not proof of the precise cause of every earlier timeout or shutdown failure. Pinned [typescript-language-server 6.0.1 progress handling](https://github.com/typescript-language-server/typescript-language-server/blob/v6.0.1/src/ts-client.ts) and [custom request handling](https://github.com/typescript-language-server/typescript-language-server/blob/v6.0.1/src/commands/tsserverRequests.ts) were inspected. The product default `semanticReadyTimeoutMs` is increased to a bounded 60 seconds; test assertions, count/output bounds, mutation certainty and retry semantics are unchanged. Validation and the development-only forward deployment remain pending. The temporary diagnostic test is removed.

The semantic-budget deterministic gate passed **1,024 tests / 25 tasks**, 67.579 seconds, followed by the complete native gate **29/29 tests / seven files**, 307.89 seconds. Native semantic restart took 25.267 seconds in that run. The image remains unchanged. New shared-workspace commits were preserved; the forward artifact is baseline **`06e7f0ccb6920bb9425513e7bba5742e50ca9e26`** plus the explicit semantic-budget/config/docs changes and temporary diagnostic removal. The development-only dry run passed. One controlled forward deployment published `api-dev` version **`4a817ca6-4291-4279-bd9f-653b669358e7`**, 100% on the existing native namespace/application, with the same image manifest/config digests; actual retained bindings and old-namespace absence were reverified. No infrastructure change, production deployment or dispatch namespace was introduced. Before final acceptance, exact owned Git repositories were absent, four recorded snapshot prefixes were empty, and PostgreSQL again contained only retained Test1 with no synthetic identities/checkpoints. Focused final command: `corepack pnpm test:cloud tests/cloud/development-db-recovery.cloud.test.ts tests/cloud/code-intelligence.cloud.test.ts --silent=false --reporter=verbose`; verbosity retains owned cycle evidence without changing assertions. Results remain pending.

That forward-artifact cloud run **failed both tests** in 290.62 seconds. Recovery Project `01a1047f-61cd-71c7-a887-dafca88ddbf8` (`cloud-e86a8a98`) stopped at initial ensure, error `0d40fa21-1a01-43b0-8c59-800e23d1cbd9`, before any replacement cycle. Exact telemetry established a 40,283-ms startup phase, uncertain readiness probe, unavailable one-second status/log observations, and confirmed role cleanup; it did not certify readiness or imply rollback. Semantic Project `01a10481-18c0-7988-8f34-95d9fad2d865` reached role-recovery/source/build checks, then checkpoint failed at `quiesceDevServer` with `Native supervision failed`, error `ec389642-3488-490c-ad23-e0fd9ba3925b`, before idle proof. Both owned fixtures were cleaned; neither failed mutation was replayed.

Two further narrow fixes retain the original operation deadline and fail-closed identity model. The curl readiness command's complete native execution budget increases from two to ten seconds, clipped by the existing readiness deadline; curl's HTTP timeout remains one second. A focused delayed-native-response regression fails under the old cap and passes under the new one, while prior unknown-result cases still refuse readiness. Supervisor identity now reobserves process state after command-line inspection: disappearance or a matching zombie settles normal exit, while live malformed identity, PID reuse and observation failure remain unknown. The stop path accepts `ESRCH` only after fresh role inspection proves exit and no surviving group. [Linux cmdline documentation](https://man7.org/linux/man-pages/man5/proc_pid_cmdline.5.html) confirms zombies return empty command lines; [kernel proc documentation](https://www.kernel.org/doc/html/latest/filesystems/proc.html) confirms process lifetime/PID reuse limitations. These establish a real exit-race defect and its deterministic correction, not definitive historical attribution of the cloud checkpoint failures. Supervisor errors now expose only eight exact bounded diagnostic categories; arbitrary stderr stays private. Nine identity tests, three privacy tests and the probe regression complement the existing tests. Focused tests passed **46/46**; the broad gate passed **1,037 tests / 25 tasks**, 80.575 seconds, after adding the helper's missing TypeScript declaration. The rebuilt final image has manifest `sha256:6a611e54527c1adfd128403ec02901edb991833b78c6b84e80daa1f9f5bcbc1d`, config `sha256:cc18408c75ed58bf2609d242082207e09c0392c06e4f30c17ce962fc50e12f85`. Complete native validation and development forward deployment are pending.

The first rebuilt-image native gate **failed one test / passed 28**, 375.63 seconds: the atomic-source I/O test's second file read exceeded its existing ten-second operation deadline. Role/semantic/DB/fencing/cancellation cases passed; this remains a failed aggregate gate. Owned test teardown completed. Local process/container inspection showed substantial desktop/virtualization load and older idle proxy containers; unrelated processes/containers were untouched, and no root-cause attribution is made from that observation. The exact failed source-read case then passed unchanged on the same image (one executed test, 15 explicitly unselected sibling cases; 16.11-second run). A full unchanged native rerun is required and is running; the isolated pass does not satisfy the aggregate gate or authorize deployment.

The full unchanged rerun **failed one test / passed 28**, 360.50 seconds. The source-I/O case passed, but `project-sandbox.runtime.test.ts`'s `starts, reinitializes around live compute, and destroys only with attribution` exceeded the existing 30-second test deadline. That foundation case uses direct native Container/Files and owned DO eviction, without the new supervisor identity helper. Its exact stuck sub-operation and root cause remain unproven; no test timeout/assertion was loosened. Both aggregate failures remain evidence, and there is no green combined rebuilt-image gate. Therefore the readiness/supervisor image **has not been deployed**. Development still serves `api-dev` version `4a817ca6-4291-4279-bd9f-653b669358e7`, release `06e7f0ccb6920bb9425513e7bba5742e50ca9e26` plus the earlier semantic-budget working-tree adjustment, using the prior `4e88257c...` image. The next required work is to diagnose the native foundation timeout, pass the complete rebuilt-image gate, publish the verified development-only artifact, then finish the unchanged three-cycle source/D1 and semantic public acceptance. Isolated successes do not close Task 193 or its parent.

Final independent development inventory verified retained coordinator/browser quota/Hyperdrive/R2 and native application identities, old namespace absence, and the current 100% Worker version. PostgreSQL contains only retained Test1, with no synthetic identities/checkpoints; eight exact recorded fixture repositories are absent while Test1's private provider repository identity remains verified. All six recorded snapshot prefixes independently returned zero objects. No production deployment, dispatch namespace, broad bucket sweep, Test1 reset or unrelated Docker/process cleanup occurred. Temporary diagnostic tests/config/routes are removed; scoped local inspection helpers close in `finally`.


## Native lifecycle prerequisite closed by Task 213 — 2026-10-03

[Task 213](213-development-process-lifecycle-convergence.md) deployed the rebuilt readiness/supervisor artifact once to development and passed two consecutive fresh owned startup/replacement/semantic-restart/checkpoint journeys. Independent cleanup and actual image/version/traffic identity are recorded there. This closes the native lifecycle prerequisite and parent 211; it does not certify R2-native source recovery, three-cycle final acceptance, inactivity acceptance or Test1 causality. Task 215 is next. Task 193 remains acceptance-only and paused until Tasks 214–221 complete; no three-cycle test was run during Task 213.
