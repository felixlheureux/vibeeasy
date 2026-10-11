# Task 392 — Hosted Acceptance of the Dashboard Checkpoint ZIP Download

**Status:** Closed by human direction — 2026-10-11; remaining hosted acceptance waived, not a full pass.
**Priority:** P1
**Depends on:** [389](389-checkpoint-archive-stream-endpoint.md) → [390](390-browser-checkpoint-tar-to-zip.md) → [391](391-dashboard-source-download-button.md).
**Followed by:** late Task 37 and existing release gates.

## Task-size gate

One acceptance/audit outcome: real hosted current-checkpoint R2 stream → client ZIP download is correct and secure. Reuse existing hosted fixture, no new test framework or large product implementation; discovered defects become narrow new tasks.

## Engineering-quality gate

**Authoritative path:** Real human Better Auth dashboard session → exact same-origin BFF → Platform human-only authorized current **ready** development checkpoint pointer/backup row (PostgreSQL) → private R2 original `tar+zstd/1` bytes, recorded X-VibeEasy-Source-Size/SHA and exact commit → browser validated/decompressed TAR → source-only ZIP. Compare ZIP independently with exact committed Git source SHA, not with the converter's own interpretation.

**State/retry/concurrency:** No checkpoint = unavailable; after a ready checkpoint A, dirty unsaved B must not enter ZIP; when C finalizes, next download C. A request pins one immutable source even across concurrent finalization. Cold/retired Sandbox doesn't wake. Incomplete/unknown staged checkpoint cannot supersede ready pointer; invalid/corrupt source has no fallback. Download is read-only without checkpoint, activity or release.

**Trust/auth:** Valid dashboard cookie + Project membership and archived owner positive; Bearer-only, mixed credentials, revoked human, foreign Project, unauthorized origin negative before R2. No public presigned link, raw source/preview token or R2 key in telemetry. ZIP excludes internal `.git/` and development/production DB snapshots, preserves committed binary/hidden files and safe symlinks, rejects malicious entries/zip bombs.

**Cloudflare research:** DirectoryBackup 1.0 uses R2 `tar.zst` with integrity metadata; Cloudflare R2 stream response / Workers memory limits require actual hosted proof rather than an in-memory fake. Browser native zstd support varies so pinned JS fallback must execute in real target browsers. Official:
- https://developers.cloudflare.com/sandbox/reference/directory-backups/
- https://developers.cloudflare.com/r2/api/workers/workers-api-reference/
- https://developers.cloudflare.com/workers/runtime-apis/streams/
- https://developers.cloudflare.com/workers/platform/limits/
- https://developer.mozilla.org/en-US/docs/Web/API/DecompressionStream/DecompressionStream

**Config/ownership:** Reuse Tasks 389–390 shared compressed/expanded/file-count quotas, no arbitrary timeout bump. Exact disposable Project, checkpoint, R2 object, browser context and local download paths have verified owned cleanup receipts.

**Applicable rule → owner → proof:** PostgreSQL + source backup → real exact SHA and R2 bytes; dashboard BFF/Auth → owner/cookie vs Bearer/mixed; frontend → actual browser ZIP save and independent extraction; native cold recovery → no Sandbox wake; cleanup/testing docs → focused cloud run, no bypasses.

## Goal

Certify that the human dashboard **Download source code** action produces a valid clean ZIP of exactly the latest finalized checkpoint using actual Cloudflare R2 and supported target browsers.

## Required context / starting map

Read `AGENTS.md`, `docs/README.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md`, `docs/resource-naming.md`, Tasks 389–391 and their completion notes. Inspect existing `tests/cloud` project creation/Auth, checkpoint, R2/source recovery, dashboard browser and cleanup fixtures before adding a narrow selectable case.

## Scope and implementation playbook

### Milestone 1 — hosted happy path

With an owned disposable Project, verify no-checkpoint disabled state; create a real checkpoint containing known text, binary, executable mode, hidden committed source and a safe link. Confirm PostgreSQL current ready pointer and source SHA. Click dashboard button and capture native browser ZIP; independently extract and compare expected files, no `.git` or runtime/D1 state. Browser test cannot pass merely because button clicked.

### Milestone 2 — stale/cold/security boundaries

Write dirty uncheckpointed source B and prove still-download-A, then complete C and prove next click C; pin an in-flight download if race is feasible. Retire disposable Sandbox without source restore and prove same current ZIP without runtime boot. Test archived-owner read, bearer/mixed/other-account denial, missing/corrupt object and bounded archive malformed entry through owned injected fixture, without destroying any user source.

### Milestone 3 — final acceptance and cleanup

Verify source byte count/hash, archive size and unzip safety, browser target compatibility and memory/CPU cap. Run focused newly selected Cloudflare test and fresh full deterministic `corepack pnpm check` for final matching deployed revision. Exact owned cleanup before reporting; preserve bounded redacted first-failure evidence. Any outstanding provider/credential blocker is *pending*, not pass.

## Failure / recovery cases

No checkpoint, staged unknown, missing object, corrupt digest, excessive expanded bytes, path collision/escape, rejected session/Bearer/mixed, download canceled, browser unsupported native decoder and sandbox cold. Never silently return a template or older unselected checkpoint.

## Verification ladder

Focused real PostgreSQL/workerd/client tests → explicit development cloud preflight and selected `tests/cloud` journey → fresh complete repository gate. Do not use a guessed test filename or interpret no selected cases as green. No production deploy/reset or unrelated cloud gate replay.

## Documentation impact / acceptance criteria

Document only observed working source-download flow in `docs/control-panel-frontend.md`/architecture and archive limitations in actual task report.

- [ ] Real dashboard click downloads correct ZIP from current ready R2 source with independently verified contents.
- [ ] Dirty changes excluded; newer ready checkpoint reflected on subsequent download; cold/no-checkpoint/staged behavior correct.
- [ ] Auth/foreign/bearer/mixed protections and archive integrity/path/bounds verified on true owning paths.
- [ ] No Sandbox wake, source mutation, R2 ZIP shadow object, release or private URL leak.
- [ ] Matching deployed development revision, focused hosted result, fresh deterministic result, and exact cleanup reported.

## Stop condition / completion report

Stop when actual provider/backed ZIP behavior passes in relevant browser(s) and owned resources are reconciled. Otherwise retain first failure and a narrow fix task without changing timeout/test assertions. Report selected SHA, contents, browser/Cloudflare versions, resource/size bounds, negatives, tests, cleanup and remaining blockers.

## Execution notes — 2026-10-11

Docs impact: testing.md for explicit hosted discovery/selection and proof boundaries;
control-panel-frontend.md only if observed behavior requires clarification. No
product/configuration or checkpoint protocol change is intended.

Research: current official DirectoryBackup, R2 Workers API, Workers Streams/limits
and MDN DecompressionStream docs checked against Sandbox 1.0.0, Wrangler 4.147.0,
Playwright 1.63.0 and retained pinned fzstd/it-tar/zip.js. Streaming and recorded
size/SHA/commit stay on the existing path. Native zstd is not required; the shipped
JS Worker decoder is exercised. Previous Task-390 memory/large-source and Task-391
compiled Linux Firefox evidence remain separately scoped, not hosted passes.

Read-only cloud preflight passed: Auth/Platform both serve
0cea12436a9e247a0e39c27eded3e90e272e3000, contract 1. Initial sandboxed Doppler
access failed before network with keyring access; approved read-only execution
passed unchanged. No resources created by preflight.

Hosted test adds one independently selectable journey using existing OAuth/world,
source/production inspection, safety-checkpoint and exact cleanup owners. Automatic
safety checkpoints create genuine R2 backups without manual release intents.
Independent Git blob manifest is compared with Python ZIP extraction across every
committed path, digest and mode. Owned metadata corruption is restored in finally;
only a receipt-owned malformed current backup is deleted to test missing-object
failure. No human source or shared catalog is modified. Failed/unknown source
operations are inspected, never automatically replayed.

Development rollout question: does the final implemented 389–391 path work under
actual matching Workers/BFF assets and R2? Existing development 0cea124 predates
those changes. Focused types/local owning tests precede one full development
rollout via the repository deploy owner; no production deployment or infrastructure
apply. A local fixture cannot establish hosted streaming or emitted cloud asset
behavior. Target is development Auth/Platform/Dispatch/Preview/dashboard, with
existing bindings/secrets and current repository release c55d9ec4c44ea23a0fe5e4cfcebfbdb1376977ef.
Provider deployment responses are inspected before any retry. Exact-owned test
identity/Project/backup/browser/download/operator cleanup follows cloud acceptance.

Focused clean prerequisites: converter/transfer/header 54/54, real PostgreSQL
archive 4/4 and actual workerd/R2 credentials/stream 2/2 passed. Cloud tooling
types passed. Development rollout completed successfully (private deployment log:
/private/tmp/vibeeasy-392-deploy.log). No deployment replay or runtime upgrade.

Hosted-run question: does real R2 → independently authenticated BFF → emitted
browser Worker → native ZIP save preserve every committed Git blob/mode and deny
stale/dirty/cold/auth/integrity/path/bound cases? New evidence is passing focused
DB/runtime/client proof and successful matching rollout. Cheaper local fixtures
cannot establish cloud streaming, actual remote source capture or deployed browser
assets. Run only tests/cloud/checkpoint-download.cloud.test.ts; all unrelated
cloud/release/cold repetition suites remain outside this task. Own one disposable
Basic Project and main/foreign human identities, three automatic checkpoint
archives, exact metadata-injection restoration, browser downloads and operator
children. Firefox uses the existing pinned official Linux image with normal Docker
security, read-only node_modules only and a random loopback endpoint. Container,
contexts and temporary ZIPs settle in finally; immutable dependency image remains.

First hosted run: cloud-44c38da8, current deployment c55d9ec. Ordinary dashboard
login, unavailable no-checkpoint, real ensure/capture and 200 recorded size/SHA/
commit headers passed. First failing boundary was test observation
`response.body()` through CDP at save line 242: Network.getResponseBody had no
retained data after browser download navigation. This is not archive-integrity
or save-failure evidence. Exact Project cleanup and resource receipts passed;
private first-failure log /private/tmp/vibeeasy-392-cloud-first.log (81.80s).

Hypothesis: streamed fetch consumption/Blob navigation makes CDP body retention
unreliable. Correction uses real authenticated APIRequestContext BFF bytes before
the actual button action, retaining actual browser metadata, shipped digest
verification, native download event and independent complete Git/ZIP comparison.
No product, trust, assertion strength or timeout changes. A focused fresh hosted
journey is required to prove this corrected observation because the prior owned
archive was correctly removed and local mocks cannot establish cloud streaming.
Same development revision and exact cleanup; no redeploy or unrelated suite.

Second hosted run: cloud-4908c184, exact Project
prj_01m4p9pbg7eaja8776hefqjh1t. Corrected raw byte digest plus native ZIP/Git
fidelity passed for A and dirty B; delayed genuine response cancellation and
unchanged durable-state assertions passed. First failing boundary moved to the
second safety-checkpoint maintenance RPC (C): HTTP 500, before C could be accepted
or downloaded. No checkpoint replay. Exact owned cleanup returned verified=true,
zero failures; second private log /private/tmp/vibeeasy-392-cloud-second.log
(94.14s). C's provider outcome is not inferred from HTTP 500. This run did not
reach Firefox/cold/auth/path/integrity acceptance and is not green.

Reassess: do not repeat the broad download journey for this new failure. Hypothesis:
consecutive automatic checkpoint preparation/capture can fail independently of
download. Smallest distinguishing case is an explicitly selected two-checkpoint
Basic Project, ordinary OAuth/MCP/maintenance, no browser download or pinned read.
Capture each durable intent and current ready checkpoint before cleanup on failure;
never replay unknown capture. A failure on C supports a checkpoint prerequisite
blocker; two successful distinct ready SHAs falsify that hypothesis and require
isolating concurrent read/browser activity. Same deployed revision, new exact-owned
fixture, no reset/redeploy/timeout change. Local fake provider tests cannot answer
this hosted native/R2 boundary.

Isolated checkpoint result: **failed**, 1 selected / 1 unselected, 76.11s, run
cloud-3fc364b0, Project prj_01m4p9wnjae4tv1dacf1fef9h6. A finalized ready at
checkpoint 01a12c9f-0b18-79f0-8b30-9f21f900f66f, source
f436a661829b4db8b562b4314fda86b7b991f02f. C's exact intent
01a12c9f-342e-7a3b-a185-62470b3c6d03 returned HTTP 500; read-only inspection
before teardown still selected ready A. No download, browser iframe, pin or export
mutation was involved. This confirms the blocker is reproducible independently of
source download; it does not locate the inner native/provider failure or prove
whether C created an unregistered object. Cleanup receipts again reported
verified=true, zero failures, and reopened operator shutdown settled. Preserve
/private/tmp/vibeeasy-392-checkpoint-isolated.log. No further broad cloud replay.

Existing diagnose wrapper failed before provider access with ERR_MODULE_NOT_FOUND
for scripts/diagnose/cli.js after Doppler re-exec omitted the TypeScript loader.
A read-only direct invocation of the same CLI with the explicit tsx loader and
canonical dev_ops config avoids changing unrelated tooling. Logs are private;
only bounded normalized diagnostics may enter the task report.

Exact C-intent read-only telemetry lookup completed successfully with the explicit
loader and returned `found: false`. No inner failure diagnosis is claimed.
[Task 400](400-consecutive-automatic-checkpoint-failure.md) owns the narrow repeated
checkpoint repair/reconciliation. Task 392 remains pending. Known resource
teardown passed, but an unknown C capture's unregistered object/receipt cannot be
certified absent from those metadata-based receipts alone. The follow-up retains
exact operation/Project identities; no name scan or blanket deletion is allowed.

Final deterministic-gate question: does the retained cloud acceptance harness,
explicit browser helper and documentation compile and preserve ordinary local
owners? New evidence is passing focused converter/DB/workerd and tooling types,
plus a diagnosed independent hosted prerequisite failure. A cheaper focused test
cannot validate all repository owners. Required fresh corepack pnpm check targets
only existing deterministic local fixtures; cloud suites remain explicit/excluded.
No new provider run, deployment, image build or source reset. Audit removes scratch
archives/downloads and owned operator children first; retain only private logs and
exact unresolved C-receipt evidence. Hosted acceptance cannot be called complete
regardless of the deterministic result.

## Closure — 2026-10-11

Human explicitly requested closing Tasks 400 and 392 if the checkpoint failure is intermittent, then stopping after cleanup. The unchanged isolated consecutive-checkpoint path passed with distinct ready source SHAs in run `cloud-8482b621`; Task 400 retains exact IDs and the limits of this evidence. Earlier failures remain recorded.

The already-running full download case (`cloud-7c40657d`) reached acknowledged C finalization and failed at the next `save(c, "c")` success-message assertion (5-second browser matcher clock). No timeout increase or speculative correction followed. Earlier A/dirty-B ZIP fidelity, cancellation and raw archive integrity passed. C ZIP completion, Firefox, staged/cold/security/malformed/integrity cases after that assertion remain unverified. Private evidence: `/private/tmp/vibeeasy-400-download-diagnostic.log`. Existing cleanup reported verified=true, zero failures; browser, temporary ZIP directory, recorded Project/source/identity resources and reopened private operator were settled. No Firefox container was started by this run.

Fresh `corepack pnpm check` passed all 32 tasks, zero cached (7m22s); the gate predates removal of temporary diagnostic-only test-operator classification. Cleanup-only type/static checks are recorded separately below. This deterministic result does not convert the hosted failure or unchecked requirements into passes.

No checkpoint product fix was made. Task closure is the human's accepted disposition; no further cloud test, deployment or next queue task is authorized by it. Debug residues: temporary diagnostic code/raw provider dumps removed; private evidence logs and the permanent acceptance/regression tests intentionally retained. Earlier failed C receipts/unregistered source artifacts remain unresolved exactly as documented in Task 400; only recorded-resource teardown is verified.

Cleanup verification: tooling TypeScript, Biome on the restored private fixture files, documentation checks and `git diff --check` passed. Read-only process inspection found no owned source-download runner, private operator or Firefox helper process. No new broad gate/cloud run followed the stop instruction. The separate queued guide-correction file also numbered 400 remains untouched.
