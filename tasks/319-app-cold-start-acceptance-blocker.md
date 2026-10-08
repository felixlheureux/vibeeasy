# Task 319 — Resolve Fresh App Cold-Start Acceptance Blocker

**Status:** In progress — cache/readiness correction passed cold startup; human-authorized additional timeout/CPU headroom and hosted preview verification are underway.
**Priority:** P0
**Parent:** [278 — App Authentication Beta Plan](278-app-authentication-recipe.md)
**Evidence:** [310 — App Authentication Working/Live Acceptance](310-app-authentication-acceptance.md#execution-evidence--2026-10-07)
**Successor:** rerun Task 310; then the existing late API audit/creation queue.

## Goal

Make a fresh retained authenticated App v1 Project reach real Working readiness
through the canonical public `workspace.ensure` path. Diagnose the owning phase
and correct the smallest source/runtime/image defect before accepting hosted
account creation, checkpoint recovery or Live releases.

## Preserved first-failure evidence

Task 310 published matching development code and the required Platform-only App
root, then attempted two fresh owned Projects without mutation retries:

| Run | Project | Error | Observed phase | Workspace duration | Phase duration | Remaining budget |
| --- | --- | --- | --- | --- | --- | --- |
| `e2e-04c5140f0376` | `prj_01m4ch33cnf3cv4qyd9atfyw1a` | `dbc9ec51-f6bd-4de1-94c6-4c2eb57662dc` | `workspace_ensure.local_d1_migration` | 117,807 ms | 8,106 ms | 2,255 ms |
| `e2e-1d48f8b0f841` | `prj_01m4chaeynfesajat8kjqtpn8x` | `99e651e0-b0be-48ca-9d57-01d3d218a3dc` | `workspace_ensure.dev_server_readiness` | 120,079 ms | 6,718 ms | 0 ms |

Both returned `workspace.outcome_unknown` before App password generation. The
first nested cause is `command_completion_unknown`. Both owned cleanup barriers
passed. Retain their logs and diagnostics named in Task 310; do not replace them
with a passing later run or invent a common cause from the shared outer deadline.

The ordinary deterministic gate passed 27/27 tasks and 1,811 tests. Those local
results do not prove hosted cold App startup. Cloud preflight and real human
Dashboard/passive Accounts Settings passed before the startup failures.

## Investigation and ownership

Authoritative path: Projects authorization/ProjectCoordinator → IDE ensure →
Sandbox workspace preparation → exact retained App/local D1 → managed dev role
and application readiness. PostgreSQL and the selected immutable App artifact
remain source authority; physical compute remains disposable.

Inspect the existing startup deadline and its actual phase allocation. Preserve
native command completion/unknown-outcome evidence rather than assuming a
migration was not applied or a server was not started. Instrument only bounded,
secret-free phase timing/receipts where existing telemetry cannot distinguish
compute acquisition, hydration, dependency installation, migration, launch and
readiness. No source, command output, credentials or environment values in logs.

A concrete lead: before this correction, `apps/platform/Dockerfile` and `Builds.Dockerfile`
prefetch only historical `templates/starter` lock/policy files. Authenticated App
v1 introduces a different dependency footprint. This is an observed image-input
gap, **not a proven explanation of these two failures**. Inspect exact retained
App/pinned package/cache behavior and measure install/cold acquisition before
choosing a correction. Preserve historical starter availability and immutable
Project template selection. Cache preparation must not become a new source path.

## Follow-up diagnostic evidence — 2026-10-07

The human requested deeper diagnosis and raised uncached dependency downloads
as a possible explanation. Three disposable local linux/amd64 containers used
the exact deployed image `sha256:36c1e0cfe4767fbf6f52de3ea198c880634636e5f3b398248131cd298eeea090`
with Node 24.21.0 and pnpm 12.5.1. The App package manifest, lockfile and policy
were checked byte-for-byte against the retained `app-v1.json` artifact. No
product, provider or test timeout changed; the isolated install was allowed to
finish so its actual duration could be observed.

- App `install --prefer-offline --frozen-lockfile --store-dir /pnpm/store`
  succeeded in 114.5 seconds (115 seconds at shell resolution), reusing 106 and
  downloading 179 packages. Downloads included the 39.83 MB
  `@cloudflare/workerd-linux-64@1.20261001.1` binary. Supply-chain policy validation
  completed in 7.2 seconds. Evidence: `/tmp/task319-exact-image-install.log`.
- Starter `install --offline --frozen-lockfile --store-dir /pnpm/store` succeeded
  in 2.4 seconds (3 seconds at shell resolution).
  Evidence: `/tmp/task319-exact-image-starter.log`.
- App offline installation failed in 3 seconds with `ERR_PNPM_NO_OFFLINE_META`
  for `@babel/runtime`. Evidence: `/tmp/task319-exact-image-app-offline.log`.

This proves the current image lacks App package/metadata cache coverage and that
network installation can exceed the 90-second install cap and consume almost
the entire 120-second overall budget. Local network timing is an observation,
not a measurement of the earlier hosted installs. Hosted failures occurred
after installation: only 8.1 seconds of migration time or 6.7 seconds of dev
readiness were observed before failure. Their exact earlier phase allocation
remains unknown. Startup phase timings are emitted only after successful ensure,
so the bounded operation lookup returned four failure/request events without
completed preparation phase timings (`/tmp/task319-operation-diagnostics.json`).

The strongest supported diagnosis is cumulative cold preparation exhausting the
shared budget, with missing App cache coverage a measured contributor. Preload
the exact retained App package and policy metadata, preserve starter coverage,
and measure fresh hosted startup before deciding whether a larger product clock
is also necessary. A longer isolated diagnostic can establish legitimate latency;
raising only the overall clock leaves the separate 90-second install cap intact.
The earlier Task 309 “offline bootstrap” proof materializes source/Git without a
GitHub dependency; it does not install App dependencies offline.

Use the smallest owning correction. Do not redesign lease admission, auth,
checkpointing, production orchestration or public APIs. Preserve the stable App
root created by Task 310; do not rotate or copy it into fixtures/build/Auth/MCP.

## Correction and validation — 2026-10-07

Both Project and clean deployment images now prefetch the lockfile and policy
from the exact retained `app-v1.json` through one build-only helper. The existing
starter cache remains. Deployment image preparation copies the combined registry
metadata to the unprivileged build user's cache and grants that user the package
store. The repository image-input check guards both images against omission of
the retained App prefetch. At this stage no source artifact, catalog descriptor, public DTO,
auth key, runtime telemetry code, startup deadline or install deadline changed.
The later human-authorized operation-clock change is recorded below.

- Corrected Project image: network-disabled, frozen install of the exact retained
  App passed in 15.4 seconds (17 seconds at shell resolution), down from 114.5
  seconds. Evidence: `/tmp/task319-cached-app-install.log`.
- Corrected build image: the actual `/opt/pnpm/pnpm` binary and UID 1000, with
  Internet disabled, installed the retained App in 7.7 seconds (9 seconds at shell
  resolution). Evidence: `/tmp/task319-build-user-install-corrected.log`.
- Real native/workerd integration passed 2 selected tests: canonical runtime
  hydration of exact App SHA, dependency install with Internet disabled, D1
  migrations, managed dev launch, preview `/health` and guest Notes 401; plus
  historical starter offline install/HMR. One unrelated case was excluded by the
  explicit selector. Owned cleanup verified five creations and zero residue.
  Evidence: `/tmp/task319-native-startup-corrected.log`.
- Image-input tests passed 13/13. Full `corepack pnpm check` passed all 27 tasks
  and 1,812 tests, with no cached tasks, in 3m 8.806s.
  Evidence: `/tmp/task319-version-tests.log`, `/tmp/task319-check.log`.

The first new native fixture incorrectly used the legacy synthetic `p-` prefix
with the canonical runtime, which rejects it before compute access. It was fixed
to `prj-` without altering a product invariant, assertion or clock. Cleanup passed
before rerun. An initial build-user diagnostic guessed a pnpm JS entrypoint that
does not exist in the pinned standalone package; the corrected probe uses the
actual runner executable. Preserve `/tmp/task319-native-startup.log` and
`/tmp/task319-build-user-install.log` as harness failures, not product failures.

Development publication initially failed awaiting a registry layer commit
response (`/tmp/task319-deploy.log`). Read-only inspection confirmed the corrected
image manifest absent and only the stable secret projection applied to the prior
Worker code. Publication was explicitly resumed after inspection; this does not
replay a Project mutation. Evidence: `/tmp/task319-deployments-inspect.log`,
`/tmp/task319-registry-inspect.log`, `/tmp/task319-manifest-inspect.log`,
`/tmp/task319-deploy-resumed.log`. That publication completed; final evidence follows below.

## Required proof

- Identify the exact expired clock and blocked invariant for each retained failure.
- Inspect cleanup/leaks, image/dependency inputs, native supervision and application
  readiness before classifying the cause. Distinguish guarantee, observation and
  hypothesis; consult pinned source/current official docs when external behavior
  matters.
- Reproduce the focused case unchanged after owned cleanup. The two Task-310 runs
  already provide isolated hosted evidence; do not blindly rerun side effects on
  their destroyed Projects or add automatic retries.
- For any image/store correction, prove frozen installation of the exact retained
  App in actual native compute, along with historical starter regression. Keep
  source/bootstrap tests on exact catalog SHA; do not substitute authoring files
  or an unauthenticated source fixture for product success.
- Publish only the necessary matching development change after deterministic
  validation. Prove fresh App cold startup through public APIs and real preview,
  with bounded phase evidence and exact owned cleanup.
- Run meaningful narrow checks and the full deterministic gate. Preserve native
  or hosted failures and actual cleanup evidence.

Absent a direct human override, no startup/test/runtime timeout may increase without the repository flake-policy
analysis and measured legitimate latency proving the existing bound wrong. Do not
add blanket retries, sleeps, serialization, worker caps, readiness shortcuts or
manual prewarming merely to get green. Prefer correcting missing work ownership,
cache inputs or actual readiness defects when evidence supports them.

The human subsequently explicitly requested a 180-second timeout and completion
of both Tasks 319 and 310 in this run. The existing shared operation default was
raised from 120,000 to 180,000 ms; no additional knob or test-timeout increase was
introduced. At that stage the 90-second install/command and 60-second readiness phase ceilings,
cleanup reservation and inspect-first semantics remained. The readiness correction
following measured process diagnosis is recorded below. The prior native proof
passed at the stricter 120-second product budget. Policy ceiling assertions were
updated to remain above the newly requested default, and the final policy suite
passed 33/33 (`/tmp/task319-timeout-policy-tests-final.log`).

## Acceptance criteria

- [x] failure phase/clock/cause classification is supported by retained evidence;
- [x] smallest owning correction implemented, with docs reconciled;
- [x] exact retained App native installation/startup and starter regression pass;
- [x] fresh hosted App reaches genuine Working readiness through `workspace.ensure`;
- [x] no secret/output leakage, mutation replay or concurrency/fencing weakening;
- [x] deterministic gate and receipt-owned cleanup pass;
- [x] Task 310 is unblocked and explicitly scheduled to rerun.

## Stop condition

Stop after the cold-start correction and fresh hosted readiness proof. Task 310
owns the full dashboard accounts, source+D1 recovery, Live release/session/data,
privacy and browser acceptance. Do not mark those downstream checks passed here.

## Final hosted readiness and gate — 2026-10-07

The corrected development images are Project digest
`sha256:a4afaddbf4a70a5d27a9871ae9dafe1d9c721eddd73f803e569240a10d197bbc`
and clean build digest
`sha256:20e6f143c1c9c2aa39ac427a5a397d2f9b7971cd41d35a5750ca05a369a4f0e0`.
The human-requested 180-second operation default was published to development;
Platform version `01da6d7c-a809-4213-941b-26f65264da42`.
Publication evidence: `/tmp/task319-deploy-180.log`.

Fresh Project `prj_01m4cknn8kfv0t36q8zn3063yq`, run `e2e-1f48785a0856`,
reached canonical `workspace.ensure` success in 87,044 ms, verified the retained
App Git SHA, public health, closed signup and unauthenticated Notes rejection.
Existing telemetry reported container acquisition 13,402 ms, source hydration
19,265 ms, dependency installation 7,855 ms and dev readiness 33,286 ms.
These are observed hosted timings, not retroactive measurements of the original
failures. Evidence: `/tmp/task310-cloud-final.log` and the bounded existing-event
lookup `/tmp/task319-hosted-startup-timings.json`. No runtime telemetry was added.
That Task-310 run later failed in the concurrent browser credential sequence;
its provider/database/browser cleanup passed with zero failures. The test opened
a competing dashboard tab after generating pending credentials, triggering the
established cross-tab identity check that clears them. Both tabs are now admitted
before either pending password is generated. Full downstream Task-310 acceptance
is separate from this completed startup proof and is being rerun.

The final 180-second deterministic gate passed 27/27 tasks, without cache, in
2m53.196s (`/tmp/task319-check-complete.log`). Browser quota expectations reflect
the existing operation-plus-idle lifetime formula (240/300 seconds); inner command,
install and readiness limits remain effective. Cloud MCP uses the canonical
operation default plus its existing 30-second transport margin (210 seconds),
so it can observe the requested 180-second product bound. No mutation retry,
prewarming, sleep or readiness shortcut was introduced.

A subsequent fresh Task-310 run (`e2e-e5dfcfbe7e14`, Project
`prj_01m4cm1zhwfve8xn4gjt2ds3hv`) returned `workspace.outcome_unknown` in
`dev_server_readiness` after 147,946 ms, with 32,110 ms remaining overall and
56,104 ms in that phase. Status/output inspection and role cleanup were unavailable;
there is no captured application-output evidence. This differs from exhaustion
of the overall 120-second clock and is retained as provider/readiness uncertainty,
not attributed to dependency downloads or treated as proof of process failure.
Error `06ffc132-b852-4651-b12b-62df94755bf3`, operation
`b450e216-807f-4d5f-8b64-7d16d5ba6674`; evidence
`/tmp/task310-cloud-tab-admission.log`,
`/tmp/task310-tab-admission-startup-diagnostics.json`,
`/tmp/task310-readiness-failure-fields.json`. Full owned cleanup passed before
another new acceptance Project; the uncertain operation was never replayed and
no inner bound was increased. The earlier actual hosted readiness proof remains
valid; it does not claim every future cold start is infallible.

## Reopened readiness investigation — 2026-10-07

A second fresh run `e2e-73e46f2727eb` returned `workspace.unavailable` in
`dev_server_readiness`: 122,783 ms overall, 54,768 ms in the phase and 57,283 ms
remaining overall. The preserved cause is `Native deadline exhausted`; startup
status/output inspections failed, but role cleanup succeeded. Error
`3aa0e174-0511-4619-9a09-95872dbf5a9d`, operation
`820111eb-e011-4879-b8b0-2b08989d601e`; evidence
`/tmp/task310-cloud-owned-rerun.log`,
`/tmp/task310-second-readiness-diagnostics.json`,
`/tmp/task310-second-readiness-private.json`. Cleanup passed.

A focused private post-failure log observation on fresh run
`e2e-d66f7fc52b45` returned `not_running` with no output before owned cleanup.
The operation had already released its lease and recycled uncertain compute;
post-failure observation cannot recover that lost process evidence. Evidence:
`/tmp/task310-cloud-startup-evidence.log` and
`/tmp/task310-startup-e2e-d66f7fc52b45-private.json`. Cleanup passed. Temporary
harness-only diagnosis now reads bounded logs during startup, before settlement;
it is removed after classification. No runtime/customer-output telemetry is added.

The cache/87-second readiness proof remains valid but does not resolve these
subsequent inner-bound failures. Final Task-319 closure is reopened pending that
investigation, rather than accepting the earlier success as a reliability claim.

## Owning readiness clock found and corrected — 2026-10-07

The outer operation default of 180 seconds did not change the independent
60-second dev-readiness clock. `startDevServer` reserves ten seconds from that
clock for exact process-group cleanup, leaving at most 50 seconds for native
launch, repeated role/probe commands and actual Vite/workerd startup. This is the
owning clock behind the later 54–56-second phase failures with 32–57 seconds still
remaining overall. Expired native observation can surface as `Native deadline
exhausted`, rather than proving the application crashed.

The exact retained App was measured separately through ordinary public
`workspace.exec` on a fresh owned real Sandbox. A bounded helper launched the
unchanged `pnpm dev --host 0.0.0.0 --port 5173` process with synthetic diagnostic
auth material and observed actual health; no real App password or root was used.
Vite reached ready in 43,310 ms and `/health` returned 200 after 44,928 ms. Every
Cloudflare plugin stage completed. Evidence:
`/tmp/task310-cloud-isolated-launch.log`,
`/tmp/task310-vite-probe-e2e-13174a0b5952-private.json`.
The diagnostic test intentionally stopped after collecting evidence, so its
reported test failure is not an acceptance pass or an application failure.

A disposable, network-disabled local container used the exact retained source,
corrected image and the documented standard-1 resource limits (0.5 CPU, 4 GiB).
It reached Vite ready in 46,613 ms and actual health in 54,954 ms, exceeding the
old 50-second useful readiness window even without managed launch/probe overhead.
Miniflare fell back to default `Request.cf` after its network fetch was unavailable;
this is observed diagnostic behavior, not a claim about hosted network timing.
Evidence: `/tmp/task310-cpu-startup-private.log`. Container cleanup passed.
[Cloudflare instance limits](https://developers.cloudflare.com/containers/platform/limits/)
define the production compute size; pinned Vite 6.4.3/plugin 1.57.0 source and
[Vite configureServer](https://v6.vite.dev/guide/api-plugin#configureserver) were
checked. A reported upstream restart deadlock requires a different bundled-dev
restart scenario; it is not established as this fresh App's cause.

A separate disposable source-only hook trace completed Vite in 33,706 ms and
canonical ensure succeeded; its harness also intentionally stopped afterward.
Evidence: `/tmp/task310-cloud-vite-hooks.log`,
`/tmp/task310-startup-e2e-a99bc43ce16b-private.json`. This does not replace exact
retained-source acceptance. Earlier during-startup observation retained a live
process still before Vite readiness; post-failure compute recycling explains why
later log inspection could not retrieve it. All diagnostic Projects had verified
owned cleanup.

The smallest owning correction raises `devServerReadyTimeoutMs` from 60,000 to
90,000 ms. The shared 180,000-ms operation budget still caps preparation plus
readiness; command/install remain 90 seconds, cleanup remains reserved inside
the owning clock, and unknown outcomes still require inspection. No automatic
mutation retry or readiness shortcut is added. Development Platform version
`6cf57953-8ada-4c56-90bc-606a40f8828d` published this correction
(`/tmp/task319-readiness-deploy.log`). The final policy suite passed 33/33.
Temporary source hook traces, private observation code and diagnostic helper scripts
were removed before the normal hosted acceptance rerun. No runtime telemetry
instrumentation was added.

## Further acceptance and human-directed capacity change — 2026-10-07

The normal run `e2e-c114353f2bed` reached browser preview navigation after
successful ensure, then expired the separate 30-second navigation clock.
Evidence: `/tmp/task310-cloud-readiness-90.log`; owned cleanup verified zero
failures. The unchanged navigation reproduction `e2e-68a71086ad92` completed
navigation within 30 seconds but failed the default five-second Sign in heading
assertion. Evidence: `/tmp/task310-preview-navigation-diagnostic.log`; cleanup
again verified zero failures. This distinguishes browser load/semantic rendering
from dev-process startup; it does not establish a common cause for the two waits.
Temporary network timing listeners were removed. No runtime telemetry was added.

The human then explicitly requested an additional 30 seconds for all timeout
budgets and one CPU instead of half a CPU. Canonical runtime request/operation
budgets and the Task-310 browser/release waits were increased by 30 seconds;
leases, idle/session lifetimes, retry cadence and cleanup reserves remain
unchanged. The overall operation deadline is now 210 seconds; command/install/dev
readiness each 120 seconds; checkpoint 330 seconds. Project, clean deployment
build and trusted production-migration compute use `standard-2`, the documented
one-vCPU/6-GiB/12-GB instance. This is a direct human override of the timeout
change policy; the preceding measured evidence is retained. Current values are
owned by `docs/configuration.md`, not this historical execution record.

While investigating preview, source inspection found a separate concrete App
session defect: default Better Auth cookie names collide with the preview
boundary's platform-cookie stripping. Task 310 owns the application cookie
namespace correction and the final full Working/Live acceptance. Do not close
that task or this blocker from a startup-only result.
