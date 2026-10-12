# Task 411 — Preserve Failed Deployment Build Output in Private Cloudflare Logs

**Status:** Complete and deployed to development — 2026-10-12. Hosted materialize-stage failure ingestion verified; nonempty command tails proven locally. Historical release untouched.
**Priority:** P0 — fix build-error evidence loss before further release-failure debugging.
**Scope:** ONE executable, reviewable deployment-build diagnostic fix. No new log storage, dashboard log viewer, public API, retry policy or customer Project mutation.
**Incident:** Failed Build application on `dep_01m4rmhp92fzqajdmxdhygr83p` (Project `prj_01m4rkszdhekws4paxd9wfmtfr`), October 12, 2026. Production-style development build passed; isolated checkpoint release build failed. Underlying release error is **unknown**, and previously discarded output **cannot be recovered** by this change. Do not retry that Project's release in this task.

## Task-size gate — must pass before implementation

[x] One outcome: for a **new** isolated release-build failure, the operator finds the actual bounded command-error text, stage and release ID in **private Cloudflare Workers Logs**.
[x] Two coupled implementation seams: `apps/platform/build-tooling/runner.mjs` + `apps/platform/src/sandbox/deployment-build-runner.ts`; focused existing tests and small operator docs. Two milestones.
[x] One failure model: command exit/stage failure whose child stdout/stderr was drained but discarded.
[x] No broad observability redesign, event exporter, DB/R2 log store, API/UI change, new provider or Workflow mutation.
[x] Scope remained within the existing runner/native diagnostic seam; no additional independent domain owners.

## Engineering-quality gate

### A. Current authoritative path / concrete cause

`apps/platform/src/deployments/builder.ts` chooses exact ready **manual checkpoint + R2 backup** → deployment-scoped `DeploymentBuildRunner.build` restores immutable source into fresh Container → `execNative(["node", "/opt/build-tooling/runner.mjs"])` → `runner.mjs` materializes exact Git tree and runs **frozen pnpm install, production compile, collect** as unprivileged user.

Inside `runner.mjs`, `command()` drains/counts child stdout and stderr for the existing `maxOutputBytes` kill policy **without keeping useful text**; top-level catch prints only `build_<source|materialize|install|compile|collect>_rejected`. `deployment-build-runner.ts` accepts only 128 bytes of runner stderr for that category, then `buildFailure` returns a safe semantic error. `DeploymentService.runPhase` records generic `deployment.failed`, and `DeploymentObservationErrorSchema` + Dashboard/agent show only that safe code. Hence existing Cloudflare/Sentry cannot retrieve the real compile message, even though the operator owns the infrastructure.

`apps/platform/scripts/wrangler-config.ts` already enables **development** `api-dev` observability logs at head-sampling rate 1; `DeploymentBuildRunner` is a DO in the Platform Worker. No new Cloudflare infrastructure/config is needed.

### B. Existing patterns to reuse

Current streaming child readers/process-group kill/deadline and `getQuotaPolicy(env).workspace.maxOutputBytes`, `boundedBytes` DO IPC bounds, `buildFailure`/`DeploymentPhaseFailure` for outcome, and `redactDiagnosticString` in `apps/platform/src/errors.ts` for targeted known credentials. Completed Tasks 147–149/152/111–113 already establish **private operator diagnostics vs public-safe errors**. This task is a feature-specific **bounded, redacted derivative** of build output; it must **not** place raw output in generic `Telemetry`/Sentry.

### C. Concurrency/state/retry and process lifetime

Emit **one structured operator-only log for a settled failed build attempt**, keyed by canonical `dep_...` release ID (format trusted `identity.deploymentId`), stage and observed exit code (or absent when unknown). Include bounded stdout/stderr tails and explicit `truncated`. No success log. Collection must not break existing drain, child-process group cleanup, enforced combined output budget or deadline. A malformed/missing diagnostic frame or logging failure never replaces the primary exception, authorizes a retry, changes `never/safe/unknown`, destroys source, alters durable receipt/Workflow or active Live pointer. No duplicate event on reconciliation, no logging to compensate for a lost acknowledgement by repeating a build.

### D. Trust and privacy

Build output is **untrusted customer text**; it can include paths, source excerpts and secrets. The human has explicitly selected a **private Cloudflare operator-log diagnostic**, not public release details or Sentry payloads. Retain a **small byte-bounded tail of both streams** (choose/prove a named local constant, e.g. 16 KiB combined maximum; don't use a post-hoc unbounded string). Remove terminal controls/log framing, apply existing targeted credential redaction **before logging**, bound encoded JSON size and do not emit full source/env/request bodies, cookies, bearer tokens, DB URLs or provider credentials. Note that pattern redaction cannot prove arbitrary customer-printed secrets absent: Cloudflare account-authorized access and retention are part of this restricted boundary. Do not copy build output into `Telemetry.emit`, `Telemetry.capture`, `platformDefectCapture`/Sentry, REST/MCP, dashboard, R2 or PostgreSQL. Verify the chosen log path has no automatic extra exporter.

### E. Official Cloudflare guarantee vs actual code

- [Cloudflare Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) indexes structured `console.error` records for account operators. Current docs: a single record ≤256 KB; retention depends on plan (up to 7 days). It is **not permanent log storage**.
- [Durable Object observability](https://developers.cloudflare.com/durable-objects/observability/metrics-and-analytics/) surfaces DO logs under its declaring Worker when observability is enabled.
- [Real-time logs](https://developers.cloudflare.com/workers/observability/logs/real-time-logs/) / `wrangler tail` are not retrospective storage and may sample/drop events.
- Current repository generation config already sets `api-dev` logs enabled/sampling=1. Verify the actual matching deployed Worker revision and pinned workerd/Wrangler if doing provider smoke; online docs do not prove an event was captured for this release.

### F. Config/constant ownership

Existing `QuotaPolicy.workspace.maxOutputBytes` is the **command kill policy**; keep unchanged. A private diagnostic tail cap is a local named constant in the owning build-tooling module, with one matching bounded IPC-frame size in the DO reader. It is **not** a product quota or operator-configurable environment variable. Do not change global log sampling, test timeouts, deployment clocks, build asset quotas, retry durations or Sentry quotas to make this pass.

### G. Rule → owner → observable proof

- `runner.mjs command()`: preserve only bounded stdout/stderr tail while draining/counting all original bytes; nonzero pnpm/Vite/Astro command includes recognizable **actual error lines**, not just stage name.
- `runner.mjs` → `DeploymentBuildRunner`: a **small strictly parsed runner stderr diagnostic frame** delivers stage, exit, text, byte/truncation metadata without contaminating **stdout**, which must remain the successful artifact JSON protocol. Missing/malformed/overlarge diagnostic safely falls back to existing category.
- `DeploymentBuildRunner.build` failure: one structured private `console.error({event:"deployment.build_failed",deployment_id:"dep_...",stage,exit_code,stdout_tail,stderr_tail,truncated})` with redaction and bounds. Non-command stage failure reports only what is genuinely known. No generic telemetry payload or rethrow-log duplicate.
- `DeploymentService`, `DeploymentPhaseFailure`, `DeploymentObservationErrorSchema` and `DeploymentDetail`: no public wire/storage/retry/UX changes.
- `tests/deployment-build-tooling.test.ts` + narrow `DeploymentBuildRunner` native/workerd test and existing build-composition/public-observation regression: prove output fidelity, privacy, lifecycle and no-effect guarantees.

## Goal / why now

An operator currently cannot answer **why a release failed**, even in their own Cloudflare account: the command output was discarded upstream of observability. A passing development workspace build proves neither frozen production dependency installation nor exact checkpoint build and artifact collection. Restore **actionable private evidence for subsequent failures** without turning build errors into public customer data.

## Required context / starting map

Read `AGENTS.md` (deployment/native/log trust and privacy), `docs/README.md`, `docs/code-architecture.md`, `docs/architecture.md`, `docs/configuration.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md`, `docs/beta-defect-runbook.md`, `docs/task-authoring.md`, `tasks/TEMPLATE.md` and completed Tasks 147–149, 152, 111–113. Inspect current:
- `apps/platform/build-tooling/runner.mjs` — `command()`/`buildStage`/outer catch.
- `apps/platform/src/sandbox/deployment-build-runner.ts` — runner stderr, result, cleanup and receipt.
- `apps/platform/src/deployments/{builder,build-composition,build-artifact,phase-failure,service,observation}.ts` — exact build/semantic state.
- `apps/platform/src/{errors,observability,sentry}.ts` and `apps/platform/scripts/wrangler-config.ts`.
- `tests/deployment-build-tooling.test.ts`, `apps/platform/src/deployments/build-composition.test.ts` and actual native/workerd build runner fixtures.

## Locked implementation decisions

**Expected:** record one small redacted operator diagnostic only when a build fails, using the existing build Container stderr/RPC seam and Cloudflare Logs. Keep public `deployment.failed` and its retry hint, immutable source provenance, and deployment receipt/state machine as-is. Recognize no output can be reconstructed for the incident ID above.

**Excluded:** user-facing logs, error schema expansion, dashboard viewer, R2 log objects, new DB tables, general `workspace.exec` output logging, new Sentry/OTel exporter, full raw process capture, forced build retry, experimental Cloudflare configuration or customer release operations.

## Implementation playbook

### Milestone 1 — bounded command-error text from runner

In `command()` keep draining child streams and enforcing the **same combined output limit** while retaining an explicitly byte-limited rolling terminal portion of stdout/stderr; preserve newlines/useful UTF-8 and flag truncation. On nonzero exit/overrun/timeout pass the failure reason, stage, observed exit, bounded tails to a single **runner stderr** diagnostic frame. Keep successful `stdout` artifact JSON completely unchanged; a failed diagnostic frame must not convert failure to success. No unlimited buffering, new shell command, or changed process-group wait/kill.

**Gate:** synthetic real child writes distinct failure markers to both stdout and stderr → both reach the bounded private frame; huge output remains capped/killed by original policy; clean success emits the same artifact protocol.

### Milestone 2 — operator-only Cloudflare event and tests

Validate/limit diagnostic frame in `DeploymentBuildRunner`, redact known credentials/terminal control sequences, emit a **single** indexed structured private failure event with real canonical release ID and stage. Use a safe fallback for missing/corrupt frame or earlier restore errors; log exceptions never alter original cleanup/semantic error. Existing public release inspection/UI/Sentry remain generic.

**Gate:** focused native/workerd test verifies one failure event with actual synthetic `Cannot resolve module` or `ERR_PNPM_*` text and stage, truncation/credential masking, no event on success, no duplicate on inspect/reconcile, and unchanged public `deployment.failed` / retry. Check current generated dev Wrangler observability. If safe, one **development-only test-owned** failed build plus Cloudflare Observability lookup by `deployment_id` can prove actual hosted ingestion; record **not run** if account access/prerequisites missing, never claim it passed.

## Failure/recovery cases and verification ladder

Nonzero install, nonzero compile, Astro collect failure, no child output, huge output/ANSI/secret-looking text, malformed frame, logger throws, container cleanup uncertain, RPC response lost, and current active Live unaffected. For materialize/source errors with no child log, emit only genuine stage/category—not a fabricated npm error. No retry solely to collect more logs.

Use **focused** `tests/deployment-build-tooling.test.ts`, selected native/workerd build runner test and public deployment/build-composition tests first. Then affected Platform typecheck, `corepack pnpm check:architecture`, `corepack pnpm docs:check`, and a **fresh** `corepack pnpm check` on the cleaned final candidate. A real-cloud smoke uses only isolated owned fixture + matching development SHA, explicit preflight and exact cleanup; do not rerun an affected human release without separate authorization. Preserve first failure evidence, owned resource receipts and debug residue. Do not accept cached/zero-selected suites as proof.

## Documentation impact / acceptance criteria

Add **one concise operator instruction** to `docs/beta-defect-runbook.md` or owning `docs/debugging.md`: open development `api-dev` Workers Observability / DeploymentBuildRunner logs, filter event `deployment.build_failed` and canonical `dep_...` during available retention. Do not direct beta users to Cloudflare or promise retroactive recovery.

- [x] Actual bounded stdout/stderr failure lines, stage, canonical release ID, exit and truncation emitted through the private structured console boundary in real local native/workerd proof. Hosted materialize-stage ingestion verified in the subsequent diagnostic below; nonempty command tails remain locally proven.
- [x] Only one failure event per attempt, no full-output accumulation or unrelated provider/exporter/Sentry/public leak, recognized credential redaction and strict byte caps.
- [x] Existing artifact stdout, process lifetime/output kill threshold, checkpoint Git SHA/source, cleanup, Workflow/receipt and safe/never/unknown retry semantics preserved.
- [x] Public `deployments.inspect`/MCP/REST/Dashboard remains strict generic `deployment.failed`; the historical incident stays untouched.
- [x] Focused child/native/public-error tests and clean deterministic gate pass; actual hosted Cloudflare collection labeled unverified and resources reconciled.

## Stop condition / completion report

Stop at **private operator evidence for new failed builds**. Do not build a customer log product, change deployment semantics or repair the unknown incident without new facts. Report changed files/owners, redacted synthetic error example, measured byte bounds and truncation, stage/correlation, unchanged public/retry evidence, focused/full/provider results, docs update and exact cleanup/debug residue.

## Implementation evidence (2026-10-12)

Authoritative runner → native stderr → deployment-scoped DO seam confirmed; no
business state, public error, Workflow or retry owner changes. Local tail constant:
8 KiB per stream (16 KiB combined), with 112 KiB encoded frame/event ceiling for
JSON escaping. Cloudflare official Workers Logs and DO observability docs confirm
structured console fields and declaring-Worker collection; pinned Wrangler
4.147.0 / Miniflare 5.20261001.0-alpha inspected. Development generator enables
sampling=1; no tail consumer/export destination; Sentry disables default
integrations/breadcrumbs and drops logs/metrics. Hosted ingestion remains unverified.

First focused run: 15/16 root tests passed; unchanged Astro fixture listener failed
with sandbox EPERM on port 9229. Unsandboxed rerun: all 16 assertions passed, but
huge-output regression exposed unhandled kill EPERM from a subsequent data chunk
attempting another kill after output overflow. Hypothesis: the original drain
repeatedly kills the same retired group. Smallest correction: trigger the unchanged
kill threshold once, continue draining/counting/retaining every chunk. Falsifier:
focused huge-output case still reports kill EPERM after that change.

Next expensive experiment: rebuild the existing local deployment-builds fixture
image with only changed runner layers, then select synthetic install/compile
failures and clean success in native build suite. A Node-only test cannot prove
native stderr IPC, Worker logging, receipt settlement and physical cleanup. Target:
local Docker/workerd only; no customer release/provider mutation. Existing native
harness owns unique image tags/container creation receipts and exact R2 fixture
cleanup. Cached base image positively inspected before build. No timeouts raised.

Focused evidence: clean root run passed all 16 then-existing tests; diagnostic,
artifact and build-composition unit suites passed 15 tests. Real PostgreSQL builder
and public observation passed 16 tests. Platform typecheck including Wrangler
4.147.0 generated-types consistency passed. Native selected three actual cases
passed in 45.58s: frozen install ERR_PNPM_*; compile Cannot resolve module fixture,
both tails/truncation and masking; successful build/artifact + cached return silence.
Failure inspection emits no duplicate and preserves settled receipt/retry-safe
inspection with terminal public deployment.failed. Exact native cleanup verified
10 owned creations, zero residue. Earlier zero-selected filter was not acceptance;
its one owned observer creation was cleaned before corrected selection.

Image setup: stopped host-default arm64 build on pinned amd64 shim mismatch,
then explicit linux/amd64 rebuild reused all dependency layers successfully.
Updated local fixture image: sha256:9bbf8cf7abeddeb9bb03fa7945bbc85c10bf8350c319e16e2518951316e2e274.
No cloud rollout/smoke: matching deployed revision containing this change does not
exist yet; hosted ingestion unverified. Incident Project/release untouched.

Final expensive gate question: does the cleaned candidate preserve deterministic
repository behavior beyond focused release tests? New evidence: focused real
child/Container/DB cases and affected typecheck now pass; an additional worst-case
JSON-escape real-child regression covers both exact 8 KiB tails and full byte counts.
Cheaper tests cannot certify required repository acceptance. Run corepack pnpm check
(cache=false in existing Turbo tasks), local tests/builds only, plus full existing
native build runner regression for lost-acknowledgement/cleanup evidence. Existing
harnesses own DBs/Containers/fixture artifacts and exact cleanup. No clock/policy
changes or external deployment. Removed owned /tmp context scratch; permanent
operator event and regression tests intentionally retained under their code owners.

Final review identified a drain-lifetime edge: an escaped descendant can keep a
pipe open after the direct child exits. The added close wait now races the original
command deadline's existing timer (no new clock), so output fidelity cannot extend
build lifetime. This is new evidence for the narrow correction, not a timeout
increase. Rebuild only the changed image layer and rerun focused/native proof;
the repository gate's root tests have not yet begun and will load final source.

Final results and cleanup:
- Final root command/tooling suite: 17/17 passed, including both-stream byte counts,
  UTF-8 fidelity, output kill, command deadline, real Astro output and worst JSON
  escaping. Measured 16,384 retained bytes → 98,481-byte worst escaped frame,
  below the 114,688-byte ceiling.
- Final native image sha256:caff5bb92caee0fc1505ec93f1ff99faa613b049e1d976418f0d654942d1e714:
  selected install/compile/success cases 3/3 passed (45.60s), 10 exact owned
  creations cleaned. Full native suite before the final deadline-race adjustment:
  13/13 passed (149.12s), including source integrity, lost upload acknowledgement,
  eviction, unknown cleanup and retained artifact reconciliation; 22 creations cleaned.
- Additional network-disabled Linux Container probe of final runner: escaped child
  retained pipes after observed exit 0; command failed with reason deadline at
  1,004ms for its original 1,000ms budget. Exact child killed, auto-removed
  e2e-task411-drain-proof absence positively verified. No shell/build retry.
- Fresh corepack pnpm check: 32/32 tasks successful, zero cached, 4m48.662s.
  Relevant final-source root lane ran after the deadline correction: 35 files,
  344 tests passed. Platform types/generated types, architecture, docs, lint,
  configuration scan, Sandbox parity and other deterministic lanes passed.
- Synthetic private example: stage compile, exit_code 1, stdout failure marker,
  stderr Cannot resolve module fixture / Bearer [REDACTED] / cookie=[REDACTED]
  / token=[REDACTED] / [REDACTED_DATABASE_URL], truncated true. Public error
  remains deployment.failed with never outcome; safe/never/unknown composition
  and real DB public observations passed without output fields.
- Docs: operator lookup/access/privacy/retention in beta-defect-runbook;
  configuration distinguishes local diagnostic caps from unchanged kill quota.
  No source, output, log object or diagnostic metadata added to DB/R2/public APIs.
- Research: official Workers Logs structured indexing/limits, Durable Object
  observability, Workers best practices, and Node child-process exit-vs-close
  documentation; close can follow exit, hence the existing-deadline drain bound.
- Hosted/provider smoke not run: no matching deployed Worker/build-image revision
  containing this change. No remote resources created; historical failure output
  remains unrecoverable and the incident release/Project was untouched.
- Debug residues: temporary context/check log removed after preserving this bounded
  evidence; no probe in source or deployed bytes. Native/test DB harness resources
  cleaned; no unresolved owned resource. Existing reusable local build-test image
  intentionally refreshed/retained for regression; shared build caches and unrelated
  work untouched. Permanent private operator log and proper regression tests are
  intentional product diagnostics, not temporary debugging instrumentation.

## Authorized development rollout (2026-10-12)

Human requested "deploy now" after local acceptance. Target development via
canonical launcher --platform-only (Platform plus required Dispatch/preview
siblings), including Wrangler's deployment build-image publication and exact
Sentry artifact upload. No Auth/dashboard behavior changed. Tested source will be
committed before launch so VIBEEASY_RELEASE equals exact source identity. Question:
can the verified fix be published with matching native image and Worker metadata?
Cheaper local tests cannot prove provider publication/configuration. Inspect live
version/configuration after rollout; no retry on uncertain publication, no
customer Project release retry, no DB/infrastructure changes. Temporary upload
artifacts are owned/disposed by existing tooling; preserve bounded rollout receipts
and remove the owned temporary deploy log after verification.

Rollout succeeded once through the canonical development --platform-only launcher.
Serving release: `4a0bad0602cfda6eaf1f73f58ea2dcab9624080e` (tested implementation
already committed as `b8008b18`, followed by the rollout-preflight note commit).
Published receipts:
- Platform `api-dev`: `09735ba0-5909-4431-b48c-96d3cbc6ce8f`, confirmed 100% traffic.
- Dispatch: `9326c37a-1f7d-4e9a-a40c-85912d0b1283`.
- Preview `sandbox-dev`: `a9c432f5-0412-4a3f-849c-a410c5a24892`.
- Build image prepared ready and pushed by Wrangler:
  `sha256:60f15a48c77676bf9ba11bc385bc678239c6e286701060c8e5289350b6daddae`.
- Exact Platform source-map debug ID `728019ac-6c32-578b-8718-299884a35bbd`,
  Sentry bundle `3b1afb25-97a2-549f-99c3-71f2c7eb6f4c`; upload acknowledged for
  this exact release, not a new symbolication test.

Read-only live verification passed: `/ready` reports ready/development with the
exact release; current deployment metadata confirms the version and 100% traffic;
live Worker settings confirm logs enabled, sampling 1, no tail consumers or log
export destinations. Build namespace maps to application
`04e4f97845364fe09fd3891956d4ad07`. Its current API configuration projection is
empty; the legacy single-image lookup assumption is inapplicable. Image publication
is evidenced by the successful canonical multi-image Wrangler push/preparation and
deployment receipts, not a fabricated configuration.image readback or an invoked build.
Optional source-package downloads exceeded the 8 MiB owning read cap and were
canceled; they were not used as acceptance and no publication was repeated.
Verification narrowed to current release/configuration/readiness metadata.

No customer Project/checkpoint/release retry, cloud failed-build smoke, production
rollout, Auth/dashboard publication, DB migration/reset or infrastructure apply.
Actual ingestion of a new failed-build event remains unverified; the new code/image
is now published for subsequent builds. Earlier local-only notes above describe
the pre-rollout evidence rather than the current deployment status.

Debug residues: exact source-map temporary directory disposed by launcher;
owned /tmp verification script and deployment log removed after these redacted
receipts. No fault injection or remote test fixture created. Published Worker,
image and private source-map artifacts intentionally retained as release resources.

## Subsequent human release diagnostic (2026-10-12)

Human reported a newly checkpointed failed release and requested its platform log.
No restart or new checkpoint was initiated by this agent. Canonical inspection of
`dep_01m4rq99yxe7h97pfv4tb23k0k` confirmed failed/desired, build failed with never
retry, downstream steps pending. A bounded private Workers Observability lookup
by exact deployment_id and api-dev returned **one** deployment.build_failed event
at `2026-10-12T18:52:24.630Z`: stage materialize, reason stage, no observed child
exit, stdout_bytes=0, stderr_bytes=0, both tails empty, truncated=false. This proves
actual hosted ingestion/correlation of the new diagnostic; a hosted pnpm/compile
failure with nonempty tails is still not exercised.

Read-only Project inspection found clean Git HEAD
`0f40bff576275b0ee9929c82d14c337af6ead1e1`, 30 tracked files / 242,981 bytes,
largest file 183,370 bytes, matching supported pinned package/build versions,
lockfile and Astro configuration. Exact bounded PostgreSQL READ ONLY query
confirmed this failed release's ready checkpoint owns that same source SHA
(the current checkpoint pointer has since advanced). Manifest validation found
one unavoidable platform build-source blocker: `src/pages/blog/[slug].astro`
is rejected by runner.mjs safePath's ASCII whitelist, which omits square brackets.
Astro uses bracket parameters for valid dynamic route filenames. The private event
locates the failure before pnpm install/compile; materialize currently emits no
finer failed-check identity, so the log alone cannot prove which earlier guard
ran first. Bracket-path rejection is independently confirmed against exact source,
not a package version, output quota or customer source repair hypothesis.

No product correction, relaxed path policy, source mutation, release retry,
provider reset or timeout change performed. Fixing build path acceptance belongs
to a subsequent focused correction, preserving traversal/link/bounds protections.
Optional /tmp log lookup initially selected CommonJS and failed before any network
request; changed to .mts, then one actual query succeeded. DB client closed;
owned /tmp query scripts and private filtered log artifact removed after preserving
this bounded evidence. No external fixture created or unresolved owned cleanup.

## Human-authorized bracket-route correction (2026-10-12, complete and deployed)

Human explicitly requested fixing the diagnosed release blocker. This is subsequent
scope beyond the completed diagnostic feature: accept literal square brackets in
existing build-source/collected-artifact paths and the deployment payload parser.
Authoritative path: immutable backup → materialize/collect → buildPayload → exact
artifact publication. Existing per-component traversal/absolute/empty checks,
no-shell execution, regular-file/no-follow/link policy and byte/file bounds remain
mandatory. No business-state, retry, source, Workflow, checkpoint or activation
mutation is needed for the correction. Literal brackets are ordinary filenames,
never glob/shell patterns. Official Astro routing docs establish bracket dynamic
parameters; pinned Astro 6.4.8 and current source use that syntax.

Hypothesis: exact ready source SHA 0f40bff576275b0ee9929c82d14c337af6ead1e1
cannot materialize because src/pages/blog/[slug].astro fails the narrow ASCII
allowlist. Reproducer: real Git fixture containing the same route syntax,
materialize exact SHA and build pinned Astro, then collect/validate/render output.
Falsifier: bracket path still rejects or existing traversal/link/output protections
stop holding after adding only [] to the existing character class. Lowest-cost
proof comes first; then selected real native Astro backup/build/recovery and fresh
repository check. Only after green, publish matching development Worker/build
image through canonical launcher and verify exact serving SHA/readiness. Existing
terminal never-retry deployments must not be reset or bypassed; no new customer
checkpoint/release is needed to deploy this platform correction.

Correction focused proof: root build tooling 23/23 passed, including exact Git
literal [slug]/[...slug] materialization, real pinned Astro static dynamic route
output, bracket module/asset collection, shell/backslash/symlink/hardlink rejection.
Artifact/reader/composition suites 26/26 passed, including bracket traversal,
absolute, empty/dot, backslash, newline, shell and encoded-traversal rejection.
Only [] was added to the existing source/artifact character class; no shell/glob
execution, output quota, retry, lifecycle or process-clock changes.

Next costly gate: refresh only the changed native image layer, select existing
real Astro backup/build/eviction/reconciliation case with the new bracket route,
and run fresh corepack pnpm check. Node-only proof cannot establish native source
restore/clean build and receipt cleanup; focused passes cannot establish the
required final deterministic gate. Targets local Docker/workerd/PostgreSQL only;
existing fixture receipt ownership and teardown remove exact native/DB resources.
Final diff inspected; no temporary probes/overrides. After green, human-authorized
canonical development rollout will use exact committed source/Sentry identity;
no blanket rerun, provider reset or terminal retry bypass.

First native correction run failed: selected Astro test 107.47s; build reached
runner, emitted fallback stage runner with empty tails, then artifact-upload spy
observed zero calls. The assertion displayed undefined cause, so no compile error
or exact primary exception was recovered from that run. The 90-second inner build
budget is the suspected expired clock (fixture setup accounts for remaining time),
not the 120-second Vitest case clock. Native image ea07e83d… was confirmed;
4 exact owned creations cleaned, zero residue. Concurrent repository integration
startup was delayed until native completion, suggesting contention worth testing,
not proving it. No timeout/worker cap/retry/product correction applied.

Next discriminating experiment: let the already-running fresh repository gate
settle, then reproduce this exact native case unchanged in isolation on the same
image. A root Astro pass cannot identify native scheduling/pipe lifetime failure;
current native cleanup evidence permits a fresh owned fixture safely. Predicted:
isolated pass supports scheduling contention; same runner failure rejects that
hypothesis and requires observing the exact native exception/process phase.
No provider/customer release replay; no blanket broad-gate repetition.

Isolation result: unchanged native Astro case passed in 39.01s (34.81s case),
including dynamic-route generated HTML, lost acknowledgement/eviction/artifact
recovery; 4 owned creations cleaned, zero residue. This supports scheduling
contention as the first native timeout contributor; no timeout increase or
product patch needed. External host CPU load was observed read-only and untouched.

First repository gate also failed: 23 tasks succeeded; Platform integration had
497 pass / 8 fail across deployment-workflow and production-workflow suites,
with statuses still running at existing expect.poll bounds. None of these
application/provider Workflow paths changed in this correction. Preserve this
failure rather than accepting partial gate. Next cheapest test is those exact two
unchanged real PostgreSQL/workerd suites after native resources have settled;
only if green, rerun full gate with no concurrent native run. No test clocks,
coverage, polling or runtime concurrency policy changed.

Focused Workflow diagnosis: the exact two unchanged PostgreSQL/workerd suites
passed 22/22 in 16.69s after native cleanup, with original poll/test clocks.
Together with unchanged isolated native success, this supports overlap/contention
rather than a semantic regression in the bracket correction. New evidence now
justifies one fresh full gate with no parallel owned native run. Existing runner
concurrency remains unchanged; no sleeps/retries/worker caps were added to tests.

Correction final local acceptance: unchanged fresh corepack pnpm check passed
32/32 tasks, zero cache, 4m30.348s; Platform integration 43 files / 505 tests
passed. The earlier overlapping failures remain evidence, not silent passes.
Affected types/generated types, architecture, docs and diff checks passed. Proper
regression fixture is retained; no product/test timing or concurrency tuning changed.

Authorized correction rollout: commit only this tested path-rule correction,
regressions, owning architecture docs and current diagnostic receipts, then use
canonical development --platform-only launcher once. It owns temporary exact
Sentry bundles/images; verify serving /ready release and acknowledged image push.
Human's earlier request to restart the build/test persists: after deployed fix,
inspect current source and use a new manual checkpoint/release through the normal
application path because the prior build is terminal never-retry. Preserve
source, do not reset a failed deployment/Workflow or write DB state manually.
Inspect any unknown checkpoint/release outcome before any further mutation.

Correction rollout first attempt: source commit 45c21d812c9ec6145d350be98f5a156ec1100478,
exact maps uploaded (bundle c7b58eed-88d7-5795-bf6e-bfd1e33f2de8), build image
abfea00c6ca1c1c274a64adbb2fd817e001897f38325ab66fa04f23ad863eada pushed.
Wrangler then failed fetching preparation status, before a Worker script upload
request; launcher stopped without publication replay. /ready and account settings
confirmed old source release 4a0bad06 still serving (version 474b1869-0fa3-40b6-b31b-67b53b4992a9
at 100%, reflecting secret synchronization of the old script).

Reconciliation: current official Cloudflare Containers images.prepare API is
explicitly idempotent: starts or observes one digest-pinned image preparation.
Pinned Wrangler 4.147.0 uses this same POST for status polling. One exact-image
status observation now confirms ready, runtime artifact digest
3f6ac301d6c88d1b651eeb3e30785952537cbd074b643e91e8ebdd029ea1ccbb.
No infrastructure/reset/clock change. This new provider state and confirmed old
Worker code justify resuming canonical deployment once with the already-prepared
image; no unknown Worker publication or Project release is blindly repeated.
Runtime source/tests remain identical to the accepted candidate; only this rollout
receipt changes in the next commit. Maps/registry objects remain owned release
artifacts. Project source remains clean SHA 0f40bff5; no new checkpoint sent yet.


Correction rollout and hosted completion:
- Second canonical rollout succeeded after exact-image ready reconciliation.
  Serving release 5bc6f86e58eecbc76196c517050fc70c492441fd; /ready confirmed
  ready/development with this SHA. Runtime source is identical to tested correction
  45c21d81; intervening source-integrity queue commits changed docs/tasks only and
  were preserved, not overwritten or represented as runtime implementation.
- Platform version 4e2b3fc8-a5cf-447a-a07a-9be47c1208b8;
  Dispatch c122b787-084f-4cb4-b9da-732397078a0b;
  preview 6e77b964-bdaa-4fe1-900e-c1a8cdba8ecd.
  Prepared build image abfea00c6ca1c1c274a64adbb2fd817e001897f38325ab66fa04f23ad863eada.
  Exact map debug ID fd16995e-4f33-5a52-9fe7-54a600e3f5ba,
  acknowledged Sentry bundle dade500d-84d7-54b1-9fb9-683bd0b141ff.
- Before checkpoint, Project Git HEAD again matched unchanged clean source
  0f40bff576275b0ee9929c82d14c337af6ead1e1. One authorized manual checkpoint
  saved and accepted release dep_01m4rspn2qfjx8bskj37tt8t82.
  No source edits, failed-release reset or Workflow retry bypass.
- Hosted release succeeded: build 19:33:49.891Z–19:34:31.703Z (41.812s),
  database/migrate appropriately skipped for source-only Website; publication,
  exact candidate health and activation succeeded; finished 19:34:45.692Z.
  production.inspect confirms succeeded/current/desired.
- Independent bounded PostgreSQL READ ONLY observation confirms ready-source Git
  SHA and immutable build artifact Git SHA both equal the same unchanged 0f40bff5
  revision, and projects.active_deployment_id equals the new succeeded release.
  Client closed. This is exact-source hosted proof, not a changed app workaround.
- Public Dispatch URL https://prj-01m4rkszdhekws4paxd9wfmtfr.apps.vibeeasy.dev
  returned HTTP 200, text/html, 9,940 bytes. Current application is now Live.
  No permanent customer source change or production-environment platform rollout.
- Debug residues: exact two owned temporary source-map directories disposed and
  absence verified; exact /tmp image/query/test/deployment logs and scripts removed
  after preserving first failures and these bounded receipts. Native harness
  cleanup verified; no unresolved owned test resources or debug product code.
  Reusable local native image and published platform/image/map/checkpoint/active
  application resources intentionally retained under their existing owners.
  Wrangler's standard managed log records remain under its normal local retention;
  no arbitrary raw customer source/output/request/secret was added to repo notes.
