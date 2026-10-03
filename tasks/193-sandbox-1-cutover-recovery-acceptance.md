# Task 193 — Native Sandbox development cutover and recovery acceptance

**Priority:** P0.
**Status:** Blocked on [201 — Cloudflare-style test architecture refactor](201-cloudflare-style-test-architecture-refactor.md) through Task 206, final reconciliation of Task 200, and closeout of [194](194-sandbox-1-review-remediation-gate.md). Do not start cutover before those gates pass.
**Parent:** [188](188-sandbox-sdk-1-migration-plan.md). **Requires:** completed [189](189-sandbox-1-release-image-lifecycle.md)–[192](192-sandbox-1-workspace-integration-cleanup.md), completed [202](202-turbo-task-orchestration.md)–[206](206-test-architecture-ci-acceptance.md) under parent [201](201-cloudflare-style-test-architecture-refactor.md), final reconciliation/closure of [200](200-sandbox-migration-parallel-test-reliability.md), and closeout of [194](194-sandbox-1-review-remediation-gate.md).

## Goal / acceptance boundary

Deploy the integrated native runtime to a verified development target and prove complete build/preview/checkpoint behavior plus recovery of an existing logical Project across runtime interruptions. Do not start this task until Tasks 194, 201–206 and final Task-200 reconciliation are complete; a green serial workaround or one-off native suite run does not satisfy the pre-cutover verification gate. This is an explicit provider/product acceptance task, not another broad implementation task.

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
- `tests/cloud/providers/cloudflare.ts`, `operator-worker.ts`, `github.ts`, `postgres.ts`.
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

Classify affected development resources as retained or disposable. Retained Project source and supported D1 data need verified durable checkpoint pairs; preserve incident evidence. A necessary dev DB reset is allowed, but enumerate its exact database/schema, migration history replacement, reseeding and associated Git/R2/runtime cleanup first. Stop old writers before reset. No reset is required if the new runtime needs no DB schema change.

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

- Freeze affected development writes and confirm no active checkpoint/import/command remains unfenced. Record the retained/disposable disposition before modifying data.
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

- [ ] Task 194 is complete: Tasks 195–199 regressions, full checks and rebuilt native-image proof pass at the recorded pre-cutover SHA.
- [ ] Exact native artifacts and actual deployed Worker/container identities are recorded.
- [ ] Staging/environment/resource isolation and retained/disposable data decisions are verified.
- [ ] Real source/edit/exec/build, semantics-after-edit, Browser Run and preview/HMR flows pass.
- [ ] Source+D1 checkpoint and exact-pair cold restoration pass through real providers.
- [ ] Same-Project recovery is tested repeatedly; DO-only, physical reset and lost-response evidence are accurately distinguished.
- [ ] Failed transport is not reused; unknown mutations are not replayed or certified successful; conflict handling cannot trigger destructive recovery.
- [ ] Stale callers are fenced, managed roles recover on the next valid request, and native post-exit cancellation is absent in the required regressions.
- [ ] Destruction is owned and attributed; any lease-recovery shutdown follows the proven settlement model; Test1 is not reused as a fault-injection fixture.
- [ ] Complete development cutover and obsolete-resource/code cleanup finish, or a precise pending blocker is recorded.
- [ ] Final repository/config/image gates are green; no production changes or permanent compatibility layer.
- [ ] Historical Test1 causality and untested provider fault mechanisms remain explicitly qualified.

## Stop / report

Report tested commit/artifacts; Task-194 closure and five-finding matrix; environment and data disposition; exact suites and results; native versus local proof; reset cycle evidence; unknown-outcome/lease behavior; rollout/retirement actions; rollback limits; final resource inventory; remaining historical uncertainty; docs and checks. Stop after verified development migration. Do not broaden into production rollout, platform redesign or Task 187 approval changes.

## Task 192 config handoff

The reviewed config retains applied v1–v5 history and appends v6 `deleted_classes: ["Sandbox"]`. Pinned Miniflare derives exported DO classes from migration history, so leaving the removed class live prevents local Worker startup. This config has not been deployed. Before applying it to shared development, inventory the exact old namespace/application and dependent bindings, stop old writers, preserve retained checkpoint/source/incident evidence and explicitly classify its remaining runtime data as disposable. Follow the [supported deletion migration](https://developers.cloudflare.com/durable-objects/reference/durable-object-class-migrations-legacy/); it permanently removes that class's stored DO data. Remove the old container application through its authoritative provider owner after native shutdown/disposition, and verify the final inventory. Do not infer container application deletion from the class/config removal. ProjectCoordinator, BrowserQuotaLedger and control-plane PostgreSQL remain outside this retirement.
