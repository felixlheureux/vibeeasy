# Task 455 — Preserve Native Build Failure and Cleanup Evidence

**Status:** Complete locally (2026-10-14); matching hosted retrieval remains with 470. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 454. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Retain the originating build failure when inspection or cleanup also fails. One native build execution/settlement boundary and its deployment adapter. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** DeploymentBuilder → DeploymentBuildRunner → native process/build diagnostic → deployment capture. Reuse `sandbox/build-diagnostic.ts` bounded output and Task 443 native-origin reporting.

**State, trust and configuration:** Deployment builds use exact saved source in deployment-owned compute. A lost execution/cleanup response stays unknown; cleanup does not authorize reuse or destruction of another operation's compute. Restricted build output remains separate from public problems and general telemetry.

**Applicable rule → owner → proof:** Native cause fidelity → build runner/composition → actual native/adapter result and private envelope retain primary, inspection and cleanup phases without publishing source. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Retain the originating build failure when inspection or cleanup also fails. The runner can overwrite the build error with a generic cleanup-unknown error, making the original build impossible to diagnose. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`architecture.md`](../docs/architecture.md), [`code-architecture.md`](../docs/code-architecture.md), [`configuration.md`](../docs/configuration.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/platform/src/sandbox/deployment-build-runner.ts` — inspect, stderr read, run/final cleanup.
- `apps/platform/src/sandbox/build-diagnostic.ts` — existing bounded protected build evidence.
- `apps/platform/src/deployments/build-composition.ts` — RPC classification restoration.
- `apps/platform/tests/runtime/native/deployment-build.runtime.test.ts` and `tests/deployment-build-tooling.test.ts` — native/tooling proof.

**Confirmed gap at the planning baseline:** Inspection exceptions become status unknown, stderr-read failures disappear, and cleanup can replace primary failure with a new generic error. The caller may retain classification without the source exception graph. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Do not dump arbitrary build stdout/source/package environment into Sentry or public error text.
- Preserve exact-source build ownership, publication gating and uncertain compute fence.
- Failure to read a diagnostic tail is secondary evidence, not proof that the tail was empty.

**Expected to change:** deployment-build-runner.ts and build-composition.ts. **May change:** existing build-diagnostic/narrow native-origin types if needed. **Do not change:** builder redesign, dependency upgrades, new build retries or relaxed cleanup/source validation. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Revalidate pinned Sandbox/container native execution and RPC serialization. Which stdout/stderr streams and process exit observations are available before cleanup? Preserve bounded origin evidence before RPC and prove it with the actual image; reconstructed caller stacks cannot substitute. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Retain execution, inspection and cleanup causes

1. Keep original exceptions through build inspection and execution; attach phase/classification only where the result meaning changes.
2. Aggregate the original failure and independent cleanup failure without changing unknown execution status or releasing unsafe compute.
3. Read diagnostic streams within existing bounds; record missing/partial/read-failed evidence explicitly rather than returning an unexplained empty tail.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Prove the native-to-deployment diagnostic handoff

1. Retain origin projection/reference before RPC; validate the existing selected field contract at build-composition.
2. Exercise native command failure plus cleanup failure and inspection failure through actual runner fixtures, then the deployment adapter.
3. Assert one terminal capture, origin reference and stable product status alongside positive useful message and negative source/credential canaries.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 455-A | Build command exits nonzero | Useful bounded build reason/exit/phase survives; candidate is not published. |
| 455-B | Build fails; destroy/cleanup also fails | Both causes retained with roles; primary not overwritten; compute remains uncertain. |
| 455-C | Inspection RPC rejects | Unknown observation carries retrievable cause, not a success-shaped absence. |
| 455-D | stderr/tail read rejects or truncates | Primary survives; evidence explicitly partial; no unbounded buffering. |
| 455-E | Real native/RPC crossing and ordinary success | Source occurrence/caller reference work without custom prototype dependence; success/cleanup unchanged. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm exec vitest run --config vitest.root.config.ts tests/deployment-build-tooling.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sandbox/build-diagnostic.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.builds-native.config.ts tests/runtime/native/deployment-build.runtime.test.ts
```

Native proof uses the documented pinned Docker image; build it only when source/image changes require it. The integration owner `apps/platform/tests/integration/deployment-builder.integration.test.ts` covers affected persistence handoff. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** 470 retrieves an owned build-origin failure and terminal deployment record with the same correlation and both causes where injected. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/beta-defect-runbook.md` for locating build evidence; architecture/testing only if the handoff or proof owner changes. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [x] Build, inspection and cleanup causes remain available at their actual owner and caller.
- [x] Cleanup cannot overwrite the primary error or falsely free uncertain compute.
- [x] Restricted output remains bounded/private with explicit partial or unavailable evidence.
- [x] Real native/RPC proof retains source identity and one correlated terminal capture.
- [x] Success, exact-source publication gating and current retry outcomes are unchanged.
- [x] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.


## Pre-implementation record — 2026-10-14

Sizing: one native build settlement boundary and its existing deployment adapter;
no builder redesign, public API, dependency/configuration change or new retry.
Authoritative path remains DeploymentBuilder → DeploymentBuildRunner. Durable
receipt/R2 ownership, exact backup/SHA and admission remain authoritative; cleanup
failure retains running intent and unknown outcome. Source/output is untrusted;
only existing bounded private projections cross RPC, never raw process tails.

Research: pinned `@cloudflare/sandbox@1.0.0`, generated native `ExecProcess`
(stdout/stderr streams, `exitCode: Promise<number>`), compatibility date 2026-09-21.
[Official command guide](https://developers.cloudflare.com/containers/guides/execute-commands/)
and [Sandbox command migration](https://developers.cloudflare.com/sandbox/sdk/migrate/commands/)
confirm launch is not exit and nonzero exit does not throw; streams must be drained
concurrently and within owning bounds. [Official RPC error handling](https://developers.cloudflare.com/workers/runtime-apis/rpc/error-handling/)
(updated September 4) documents enhanced serialization enabled at this date:
serializable own properties/cause survive, custom prototypes/source stacks do not.
Task assumption remains valid. Reuse native-origin capture before transport,
restore selected classification and origin context at composition. No SDK change.
Local Node v24.19.0; existing native image
`sha256:ea07e83d7788f73a6bbb3b59439e7cd283e169b6375b0b10f034522d19b97bd3`.

Hypothesis: discarded inspection/stderr exceptions and overwritten cleanup failure
are the loss points (confirmed in current catches). Smallest proof: focused
build-diagnostic tests plus injected failures through the actual native runner;
then real image build/adapter RPC and affected PostgreSQL handoff. Existing image
is present; no image rebuild is needed because image/tooling source is unchanged.
Native runs answer stream/native/RPC questions unit tests cannot. They use only
owned local compute, R2 fixtures and unique image tags; existing finally/global
teardown owns exact cleanup. Full deterministic gate runs once the focused candidate
passes, to check repository compatibility; no hosted mutations are required here.

Focused evidence: initial compiler profiles (normal, cleanup failure, stderr read
failure) passed 3 selected native cases; exact cleanup verified 10 owned creations,
zero residue. Build-tooling initially had 22/23 passing: Astro's local listener was
denied by the sandbox (`listen EPERM 0.0.0.0:9229`); same command outside the sandbox
passed all 23 without code changes. Build diagnostic/native-error tests pass 8/8;
affected real PostgreSQL deployment-builder handoff passes 8/8.

Broad native attempt exposed an existing direct inspection consumer at the
identity-drift boundary. Throwing inspection errors changed its unknown-result
contract: that consumer awaited an unknown result without handling rejection.
Source logs retained `build_identity_drift`; the run was interrupted before its
full verdict. This is not evidence of a provider timeout or lost response.
Stopped this method; no timeout change or repeated cloud work. Correction: preserve `status: unknown`
with an optional bounded, origin-captured failure in the private runtime port;
the deployment adapter restores/throws that failure locally for terminal capture.
This keeps native observation truthful, retains unknown ownership and avoids
relying on a remote rejection for inspection evidence. Refresh focused inspection
and normal-build success before another complete native acceptance.

Corrected focused native inspection/normal-build run: 6 selected tests passed
(10 omitted by filter), 25.33 s; four owned creations cleaned, zero residue.
This exercised normal exact-source build/recovery, unknown inspection including
cleanup/storage rejection, private evidence transport and adapter classification.
Interrupted broad-run cleanup was independently settled using Docker creation
receipts from its exact time window, full container IDs/names and unique image tag:
six remaining containers (one main + five proxies) and tag removed, absence verified.
The ownership check first rejected a proxy image mismatch (digest-qualified image),
then used the exact creation-receipt digest; unrelated historical resources untouched.

Next acceptance: complete native build file after the focused seam passed, then
fresh repository gate. New evidence is the corrected unknown-result contract and
successful focused recovery/inspection. Full native coverage is required to retain
Vite/Astro/Game, success, corrupt/missing source/upload, eviction and upload receipt
behavior; focused runs cannot replace it. Use unchanged image, deadlines and exact
fixture-owned cleanup. Final repository gate answers cross-package compatibility,
not diagnosis; no deployed/cloud resource is involved.

Complete native regression passed 16/16 in 137.52 s; teardown verified 28 owned
creations, zero residue. Retained real Vite/Astro/Game builds, exact source, R2
lost-response/eviction, missing/corrupt backups/artifacts, cleanup and inspection.
Final review strengthened caller-envelope assertions for secondary cause/phase and
origin reference and guarded null thrown values (canonical cause-required wrappers
must not replace them with `error_cause_required`). The focused final run adds a
null receipt-read rejection with explicit unsupported/partial evidence, and reruns
the three compiler-failure variants against the final source. Other native paths
are unchanged; this is focused verification of a concrete new branch, not an
unchanged broad repeat.

## Completion evidence — local candidate

Implemented: preserve build execution, stream observation, inspection and cleanup
causes at DeploymentBuildRunner; reuse bounded native-origin projection before
RPC and selected classification/origin restoration at deployment composition.
Restricted build events distinguish diagnostic availability and retain known exit
codes even when a tail read fails. Cleanup's unknown outcome retains the original
failure and leaves compute/receipt ownership fenced.

Engineering evidence:
- Authoritative path reused: DeploymentBuilder → deploymentBuildRuntime →
  DeploymentBuildRunner; existing DeploymentService terminal capture and
  `captureNativeOrigin`/`restoreNativeFailureContext`, without a new sink/framework.
- Invariants/atomicity/concurrency: receipt admission/sync, busy guard, exact
  source backup/SHA, artifact publication and uncertain cleanup remain unchanged.
  Observation errors never establish settlement or authorize replay/destruction.
- Configuration owner: existing native absolute deadline/group-cleanup budget,
  artifact quotas, 112 KiB diagnostic-frame bound and two 8 KiB tails; no new knob.
- Applicable proof: native owner → real RPC projection → adapter → real emitted
  protected envelope; real PostgreSQL proves reconciling state and no replay.
- Shortcuts avoided: no stdout/source copied into generic telemetry/public errors,
  capture-call spy, fake DB, timeout increase, dependency/image rebuild or retry.

Research: official native command guide, Sandbox 1.0 migration and enhanced RPC
serialization links/installed types above. Documented own-field serialization is
separate from local observed native/RPC behavior. No hosted delivery claim.

Tests:
- `corepack pnpm exec vitest run --config vitest.root.config.ts tests/deployment-build-tooling.test.ts`: 23 passed (actual Astro/workerd included).
- `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/deployments/build-composition.test.ts src/sandbox/build-diagnostic.test.ts src/sandbox/native-error.test.ts`: 14 passed; existing build-composition assertions unchanged.
- `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.builds-native.config.ts tests/runtime/native/deployment-build.runtime.test.ts`: 16 passed, 137.52 s, 28 owned creations cleaned.
- Same native command with `-t 'inspection read rejection|compile-failure'` on the final source: 5 passed, 12 intentionally unselected, 43.51 s, 10 owned creations cleaned. Adds null rejection and stronger caller-envelope/secondary-phase assertions; the remaining previously passed native branches are unchanged.
- `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/deployment-builder.integration.test.ts`: 9 passed, actual PostgreSQL, 3.70 s.
- Platform `exec tsc --noEmit`, `check:architecture`, `docs:check`, changed-file Biome and `git diff --check`: passed. Fresh final `corepack pnpm check` passed: 32/32 tasks, zero cached, 3m56.932s. CI is manual-only; no push/CI claim.

### Case ledger

Candidate: working tree based on `faca0ee2a7dc4cc83ee7c56f440f72b7f8171da7`;
implementation/test paths named here. All listed local cases passed; matching
hosted retrieval remains with 470.

| Case | Actual owner / exact selectable proof | Retained evidence and product outcome |
| --- | --- | --- |
| 455-A | `DeploymentBuildRunner.build`; native command above, `-t 'compile-failure|install-failure'`; tooling command above | Actual compiler/install reason, stage, exit 1, bounded tails and origin frame survive. No artifact published; settled failure remains `never`. |
| 455-B | Same native owner, `-t 'fault.*cleanup'` (also in full/native focused commands) | `build_compile_rejected` and `distinctive cleanup acknowledgement lost` survive origin and caller envelope with `build.cleanup`; canary removed. One origin graph, one tail event, one deduplicated terminal envelope. Outcome unknown, receipt running, native compute still present until owned test teardown. |
| 455-C | `DeploymentBuildRunner.inspect` → adapter → service; `-t 'inspection read rejection|inspects'`; integration `-t 'captures a failed build inspection once'` | Receipt/cleanup rejection keeps useful cause, `build.inspection` and source reference; null rejection is explicitly partial (`unsupported_message`). Private observation remains unknown; PostgreSQL step stays reconciling, `retrySafe=false`, no artifact, build called only once. |
| 455-D | Same native owner, `-t 'compile-failure'`; build-diagnostic unit/tooling commands above | Actual truncated compiler output stays bounded; injected stderr-read rejection retains `distinctive diagnostic stream read refused`, `build.stderr`, exit 1 and `diagnostic_status=read_failed`. Primary survives, outcome `never`; no tail/source enters origin or caller envelope. Invalid/not-read evidence is explicit. |
| 455-E | Full native command, Vite/Astro/Game/success/eviction paths plus compiler helper RPC; real stub build-rejection origin assertions | Own-field classification and `origin_error_id` survive real workerd RPC without custom prototype dependence; source frame exists at origin. Ordinary successful build/reuse/cleanup and exact immutable artifacts remain unchanged. |

Failure/recovery evidence: both primary+cleanup causes survive with roles/phase;
unknown inspection and receipt state remain inspect-first; corrupt/missing artifacts
and lost R2 acknowledgement retain exact read-only reconciliation without rebuild.
Repeated terminal capture in one invocation emits one record with origin correlation.

Bounded synthetic before/after from the changed boundary:
- Before: cleanup replaced the compiler cause with `build_cleanup_unknown`; a failed
  tail read appeared as empty tails, without availability or retained read cause.
- After: native `platform.error` graph has `phase=build.cleanup`,
  `build_compile_rejected`, exit 1 and the separately phased
  `distinctive cleanup acknowledgement lost token=[REDACTED]`; caller envelope
  retains both plus `origin_error_id`. Restricted `deployment.build_failed` carries
  compile/exit 1, `diagnostic_status=available`, truncated sanitized 8 KiB tails.
  The failed-read case instead carries `diagnostic_status=read_failed`, exit 1 and
  empty unavailable tails; `build.stderr` retains the useful read failure. Generic
  envelopes exclude `Cannot resolve module fixture` and stdout/source markers;
  token/cookie/password/control canaries are absent at their output boundaries.

Provider/cloud/AX evidence: real local Docker image, native streams, DirectoryBackup,
R2/workerd and RPC executed; no hosted deployment/provider mutations or UI changes.
470 must retrieve matching build-origin and terminal deployment records, both
causes, correlation and restricted tails on the same deployed release/image.

Docs impact: operator runbook describes availability, origin lookup, phases,
unknown ownership and 470 handoff. Existing architecture/test owners are unchanged.

Deviations: private inspect port carries an optional bounded failure with its
unknown result; composition propagates that failure into the existing terminal
capture. This preserves native observation semantics instead of making inspection
reject remotely. The one-field private port addition is in `deployments/builder.ts`.

Follow-ups intentionally not done: 456–469 and 470 hosted acceptance; no preview
work, scheduling redesign, builder redesign, cloud rollout or suspended 513 work.

Debug residues: no product probes/bypasses/temporary configuration. All completed
native fixture teardown verified zero owned residue; the interrupted run's exact
resources/tag were separately removed and verified from creation receipts. Other
historical Docker resources remain untouched. Temporary local test logs were removed
before final completion; only this redacted synthetic evidence is retained.

### Final-gate regression and focused correction

First fresh repository gate stopped with 25 successful tasks / 30 admitted tasks:
five existing `src/deployments/build-composition.test.ts` assertions failed. Exact
first loss point: calling `receiveNativeFailure` normalized recognized coded errors
before build-specific classification, adding an unnecessary wrapper and changing
unrecognized error identity. The tests correctly require the original exception
as the direct semantic cause and untouched unrecognized errors. Their assertions
were retained unchanged. Correction: extract the existing context restoration into
`restoreNativeFailureContext`; the Project native receiver still normalizes as
before, while deployment composition restores only origin/diagnostic context and
its own selected phase classification. No new capture or runtime policy.

Smallest distinguishing test: existing build-composition owner plus native-error
and build-diagnostic units. Then rerun the five affected native owner/adapter cases
and nine PostgreSQL handoff cases; a fresh complete gate follows only if those
pass. Original native 16-case source/compute coverage is retained; this correction
only removes the caller's extra normalization wrapper. Expected evidence: useful
primary/secondary causes and origin correlation survive with fewer wrappers,
unknown/malformed errors retain identity, PostgreSQL remains reconciling, no replay.
Native runs retain exact receipt-owned teardown; deterministic gate has no cloud
mutations. Temporary failure logs retain only synthetic test material locally and
are removed after the redacted record is complete.

Correction verified: build-composition (all six existing assertions unchanged),
native-error and build-diagnostic units pass 14/14. Final native owner/adapter
selection passes 5/5 (12 intentionally unselected), 43.51 s, ten owned creations
cleaned with zero residue. Real PostgreSQL handoff passes 9/9, 4.24 s. Both original
and secondary reasons, phase and origin reference survive the actual terminal
envelope with no raw tails/canaries. Begin the second fresh full repository gate
on this focused-green candidate; it is required final compatibility acceptance
after the diagnosed correction, not another experiment at an unexplained failure.


Final acceptance: the corrected candidate passed fresh `corepack pnpm check`
(32/32 tasks, zero cached, 3m56.932s). All six acceptance criteria link to the case
ledger and executed evidence above. Implementation/test diff SHA-256 against the
recorded base is `645391afeeb4fa1e0dc813ab8f2fb1899a3ee69da4553541006851fb3d11d4d9`.
Tracked/untracked changes were inspected; no other contributor edits, source probes,
bypasses or debug configuration are present. Native observer/process inspection
found no remaining test/observer process. Only intentional implementation, tests,
runbook and task/queue records remain. Hosted retrieval is unrun here and explicitly
handed to 470; it is not a local acceptance claim.
