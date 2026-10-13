# Task 438 — Start an App Only Within the Existing Active Workspace Generation

**Status:** Complete locally — 2026-10-13; no rollout. **Priority:** P1 correctness. **Parent:** [435](435-human-controlled-preview-plan.md). **After:** [437](437-explicit-development-process-start.md). **Next:** [439](439-human-preview-start-operation.md).

## Task-size gate

One outcome: a narrow runtime start operation cannot wake, create or hydrate a workspace, including races. Two milestones across the existing IDE runtime port and native admission/managed-process implementation. Human HTTP/UI wiring belongs to439/440.

Target one reviewable PR of roughly 30–90 minutes of focused human-equivalent implementation, normally a few hundred changed implementation lines. If the actual native/consumer work exceeds that boundary, split before coding; do not enlarge this task or alter in-flight scope.

## Engineering-quality gate

**A/B — path/pattern:** WorkspaceRuntime → SandboxIdeRuntime → ProjectSandbox.perform/native admission → existing process start/reuse/native supervision. Reuse the Project lease, source continuity, physical generation and role identity; do not call the ordinary wake-capable ensure from this path.

**C — races:** bind internal active-only authority to the observed current physical generation, revalidated after Project admission and at native effects. A prior status check is advisory. Stop/sleep/destruction/replacement during any await must produce rejected/unknown status without a call to container.start or cold preparation. Concurrent human/agent starts converge on the one managed role under Project coordination; no check-then-act-only guard.

**D — trust:** active-only admission is server-owned, cannot be relaxed by a request Boolean/header and cannot leak generation/provider tokens publicly. Preserve existing source dirty tracking, pending-effect settlement, lease completion and recovery fences.

**E/F — external/config:**435 links checked Cloudflare direct native exec documentation: it does not boot stopped compute. Inspect current native wrappers/types/config before coding. Existing ProjectSandbox startRole, runCommand and file helpers call ensureCompute; every reachable branch must obey active-only authority. Keep shared operation/dev-readiness budgets; no new environment knob, retry loop or larger timeout.

**G — proof:** native admission owner → disappearance/replacement injection at the real owned boundary; runtime port → narrowed active-only call; source/role owners → no hydration or duplicate role, preserved D1/auth; native harness → actual start and inactive rejection. No public DTO or UI/Form yet.

## Goal / context / map

Read root AGENTS.md, docs/README.md, architecture.md, code-architecture.md, configuration.md, testing.md, debugging.md, parent 435,436/437 results and TEMPLATE.md. Inspect ide/{runtime,project-operation}.ts, sandbox/{ide-runtime,workspace,project-sandbox,native-admission,native-io,processes}.ts and current native admission/generation/retirement tests.

The current unconditional ensureCompute calls make an outer “if running” check insufficient. The child operation must lack wake authority all the way through startup, prerequisite checks and local readiness probing.

## Locked scope and mechanism

Add the narrow active-workspace app-start port needed by 439. Enforce no-wake/no-hydration as an internal native admission invariant, using existing operation/generation ownership rather than a new coordinator, durable preview session or public idempotency token. Exact helper/argument placement is an implementation choice after tracing current native RPC; it must survive asynchronous boundaries without mutable global cross-request flags.

Require an existing active usable Project source generation. Reuse437's managed process logic, auth and Working D1. Warm validation/convergence may use existing files only where needed by that managed start; cold materialization, checkpoint/template restore, source replacement, generation creation and continuity reset are forbidden. If prerequisites require recovery, return unavailable/inspection-needed for the normal agent workflow.

Propagate active-only authority through every nested command, dependency/readiness helper or file operation; a helper must reject if satisfying it would require ensureCompute to wake compute. Reuse one semantic policy owner, not independent allow_start Booleans on unrelated methods. Preserve existing wake-capable behavior for authorized agent source/ensure operations.

A matching healthy process is reused. A known mismatching process follows current managed-role identity rules under the same generation/lease, with no duplicate or blind kill. Unknown start/stop settlement is inspect-first; cancellation does not authorize replacement or source recovery.

## Implementation playbook

### Milestone 1 — generation-bound active-only admission

Trace the complete native effect graph, introduce the narrow invariant in existing admission, and adapt the managed runtime start to consume it. Prevent nested compute startup and all cold restore/materialization, including during readiness polling. Retain current retirement and lease/source fences.

### Milestone 2 — focused native race and lifecycle proof

Prove actual warm/no-server start plus reuse, cold rejection, disappearance before native launch, stop/replacement between awaits, uncertain launch settlement and current source fences. Record zero container-start/restore calls from this operation and exact source/D1 preservation. Use real native fixtures for native guarantees and narrow owned-boundary fault injection for deterministically timed races; do not claim mocks prove provider behavior.

## Failure/recovery / verification

Cold/changed generation → unavailable without startup. Unknown native completion → preserve ownership/fence and inspect. Missing source prerequisites → return to agent preparation, never fallback. Late completion must not write to a successor. No fake running role, barrier shortcut, reset or destructive cleanup.

Start with existing native-admission/process/role focused tests. Use corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sandbox/native-admission.test.ts plus actual changed selectors, then the current test:runtime:sandbox:foundation harness with verified native fixture selection. Retain relevant idle-retirement/lease-completion/source tests, then affected type/architecture/docs checks and fresh corepack pnpm check.434 owns matching hosted behavior; no repeated provider experiments.

## Acceptance criteria

- [x] Active prepared workspace with no server can start the existing managed app process through the narrow port.
- [x] No reachable path can boot compute, hydrate/restore source or create a replacement generation.
- [x] Sleep/stop/replacement races fail closed at native effects, not only at an earlier status check.
- [x] Existing managed-role convergence, auth/D1 and source/lease/retirement ownership remain intact.
- [x] Lost/unknown outcomes and late results preserve fences without replay or successor mutation.
- [x] Focused/native/fresh deterministic proof documents actual no-wake and source-preservation evidence.

## Stop / report

Stop at the active-only runtime capability. No HTTP route, UI, public preview session service or general admission rewrite. Report TEMPLATE fields, complete reachable effect audit, direct native guarantee versus observation, exact race evidence, config ownership, hosted limits and debug residues.

## Execution evidence — 2026-10-13 (in progress)

Main refreshed before implementation: local/remote `7e89a6cfc3eb2335f655326df494ab6beb86fdad`.

Before expensive native proof: question is whether the actual image-owned generation
check preserves PID/pipes and prevents startup in stopped/replacement compute across
nested file, command and managed-role calls. Unit tests cannot establish direct native
exec or execve behavior. Build the existing development image, select Basic startup/race
and retained App auth/D1 fixtures in the foundation harness; existing ownership receipts
remove exact containers/sidecars/tags. No hosted deploy or customer Project is involved.
Existing budgets, retry zero and source/lease recovery fences remain unchanged.

First native candidate: Basic startup/reuse, stop and replacement races, and prepared
source observation passed4/4; App auth fixture hit its existing180s outer test clock.
Runner548.74s;12 exact owned creations cleaned, zero residue. Bounded read-only fixture
observation confirmed prepared source/dependencies but no dev record. No timeout
changed. A direct output-free execve under the same amd64 emulation completed normally.
Effect-graph review identified redundant generation execs in active ensureCompute,
plus a second Node launch around already-owned supervisor calls. Correction preserves
the native check within each supervisor launch and the guarded execve for Files/pinning;
active ensureCompute only checks running because the following native effect checks
physical identity. Next experiment is the isolated App fixture with fixed safe phase
receipts, using the rebuilt matched image, unchanged clocks and exact owned cleanup.

Isolated corrected App/native fixture passed1/1:143.47s test,164.15s runner,
matched image `sha256:09775ae22ffde8b449d97538303cd05ae5ae70b5fc8e229a6fb8532bc97dbd3c`.
Exact cleanup verified3 owned creations and zero residue. Preparation-first active
startup and repeated auth-identity reuse, Chromium signup/login/session/protected
Notes and canonical preview login share the actual Working D1. Existing180s clock
unchanged. This establishes supported local execve/Files/pinning and role pipes,
not a hosted latency guarantee or proof of the initial timeout's exact phase.

Before final native Basic proof: supervisor generation enforcement now occurs in the
same helper launch; race interception follows that actual owned boundary. Re-run
Basic's four existing/added cases to prove the final candidate's concurrent role
convergence, unsaved/prepared-byte preservation, actual stopped/replacement rejection,
zero product starts, successor absence/sentinel and persistent unknown-outcome fence.
Unit tests cannot prove native delivery into actual replacement compute. The same
foundation ownership receipts clean exact fixture resources; no cloud or reset of
customer Projects. After native proof, perform residue audit/focused clean regression
and one fresh full deterministic gate for final acceptance.

Final-candidate Basic attempt:3/4 passed; stopped injection exhausted180s outer
clock and its receiver completed only during teardown (440.45s test;659.20s
runner).10 owned creations cleaned, zero residue. Warm/concurrent reuse, native
replacement/successor protection and source observation passed. No clocks changed.
Diagnosis: the stop was injected inside the borrowed Container.exec implementation,
after execNative's synchronous running guard; Miniflare's cold launch remained
uncertain and the receiver correctly retained its tracked continuation. No compute
was automatically started. This is not evidence of a guaranteed stopped-provider
response. Reassess fault timing: actual stop now lands at the owned ensureCompute
await inside startRole, so the following native effect must reject; replacement
still lands inside Container.exec and must fail its image-owned generation check.
Unknown completion remains covered by the existing tracked continuation/deadline
unit seam and persistent native coordinator fence assertions. Next smallest
experiment: unchanged180s stopped selector only, then final Basic file once focused
proof succeeds, with exact owned teardown before fresh full acceptance.

Focused stopped selector after fault-timing correction passed1/1 (three unrelated
cases deselected),61.06s test/68.27s runner;3 owned creations cleaned, zero residue.
Actual stop at nested readiness is rejected at the next native exec owner, with
zero compute starts and persistent uncertain-start fencing. Temporary phase
wrappers are removed; bounded evidence above is retained instead of debug probes.
Before clean final native acceptance: run both selected Basic/App files together
on the matched image to certify all five assertions after fixture cleanup changes,
with unchanged operation/test clocks and exact ownership teardown. Cheaper unit
checks cannot establish actual native/auth/D1 behavior on the cleaned fixtures.
Fresh full deterministic acceptance follows only if that final candidate passes.

Clean final native acceptance passed5/5 across Basic and local-App-auth files,
417.93s runner/407.16s summed tests, matched image above. Exact creation-receipt
cleanup verified12 owned creations and zero residue. Warm/no-server start and
concurrent/repeated one-role convergence preserve unsaved source/prepared bytes;
cold and stopped nested-helper effects cannot start compute; native replacement
rejects the old generation without source/runtime-role creation or sentinel changes.
Both race outcomes preserve coordinator inspection fences. Actual Chromium and
canonical preview login/session/Notes share Working D1 with unchanged managed auth
identity. Hosted ingress/HMR/client rendering remain434-owned.

Clean focused regression:167/167 across native admission/exec, ProjectSandbox,
workspace/runtime, process bounds and role identity; Platform typecheck, scoped
Biome and docs/architecture checks passed. Diff/residue audit found only intentional
product/tests/docs; temporary phase probes removed, no bypasses or changed clocks.
Before full deterministic gate: question is whether the final internal runtime/RPC
capability preserves all affected type, transport, source/checkpoint, lease, auth,
PostgreSQL and architecture contracts across the repository. Focused/native proof
cannot certify the whole consumer graph. Run fresh corepack pnpm check with existing
uncached scheduling; existing fixture owners settle all test resources. The private
owned captured gate log is temporary and will be removed after bounded evidence is
recorded. No deployment or customer resources are part of this gate.

## Completion report — 2026-10-13

Implemented: narrow WorkspaceRuntime.startActiveDevelopmentProcess, with one
ProjectSandbox admission spanning existing preparation checks and managed startup.
No HTTP/UI/public DTO changes. Generation is observed before auth composition and
revalidated by the native effect owner after coordinator admission and nested awaits.

Engineering evidence:
- Authoritative path reused: WorkspaceRuntime → CloudflareWorkspaceRuntime →
  admitted ProjectSandbox.perform → WorkspaceManager's existing managed start/reuse
  and native supervision. No ordinary ensure fallback.
- Atomicity/concurrency: existing Project lease and native effect ledger; one
  invocation-local active restriction survives nested awaits and late continuations.
  The existing generation/role lock converges concurrent and repeated starts.
- Complete reachable effect audit: source readiness uses observePreparedSource and
  compatible preparedState; dependency fingerprints use descriptor-pinned reads;
  local D1 validation and module/Git checks use bounded runCommand; role inspection,
  start, stop, logs and HTTP readiness share execNative. ensureCompute under active
  admission checks running without configuration/start. Supervisor actions check
  expected generation in their own native launch; Files/pinning use guarded execve.
  Continuity admission/establishment and restoreSource explicitly refuse this
  authority. Install, migration, hydration, source replacement, DirectoryBackup and
  cold materialization have no reachable startup branch.
- Config/constant ownership: existing operation, command, output, readiness, lease,
  role identity, D1/auth and filesystem policy owners retained. No new knob,
  dependency, budget increase, public generation token or caller policy Boolean.
- Proof: actual no-server start, concurrent/repeated reuse, unsaved/prepared byte
  equality, native cold/stop/replacement negatives, successor absence/sentinel,
  durable inspection fence, actual Working auth/D1; retained lease/retirement/source
  tests are included in focused and fresh full validation.
- Shortcuts avoided: no global flag, status-only admission, wake-capable nested
  fallback, source reset, blind role kill, unknown replay or weakened test clock.

Research: [direct Container API](https://developers.cloudflare.com/containers/api/durable-object-container/)
proves exec does not boot stopped compute and running is not app readiness;
[Sandbox1.0 changelog](https://developers.cloudflare.com/changelog/product/sandbox/)
and pinned Sandbox1.0.0 Files/shim source, generated Container types,
Wrangler4.147.0 and Miniflare5.20261001.0-alpha were checked.
[Node24.21.0 execve](https://nodejs.org/docs/latest-v24.x/api/process.html#processexecvefile-args-env)
is experimental and preserves standard pipes while replacing the same process;
actual native App/Basic fixtures prove this candidate's supported Linux behavior.
[Durable Object concurrency rules](https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/)
retain explicit admission across external awaits. No provider guarantee of a bounded
stopped-launch response is inferred from the no-boot guarantee.

Tests: clean focused167/167; final native5/5 with12 owned creations cleaned and
zero residue; Platform typecheck, scoped Biome and architecture/docs passed.
Fresh corepack pnpm check:32/32 tasks successful, zero cached,5m48.902s.
Existing uncached runner summary is retained in its ordinary ignored .turbo location.

Failure/recovery evidence: earlier failed experiments and exact cleanup are recorded
above. Native replacement cannot write source or roles in the successor. Known
missing preparation settles without forced recovery; unknown native/start outcomes
keep coordinator fences, tracked receiver continuations and inspect-first behavior.
Lost RPC replies are normalized without automatic startup replay. The stopped race
uses actual destruction after owned nested readiness; borrowed provider uncertainty
remains uncertainty rather than a fake bounded rejection or recovery permission.

Provider/cloud/AX evidence: matching local Docker/workerd native proof executed;
no hosted rollout, customer Project, real-agent or supported-host rendering claim.
Agent-facing contracts/guidance are unchanged, so no new AX scenario is introduced.
Task434 owns matching development/hosted evidence.

Docs impact: architecture.md, code-architecture.md and testing.md updated for the
internal active-only boundary and precise proof tiers. configuration.md rechecked;
existing config/tuning ownership remains unchanged. Queue and parent progress updated.

Deviations from task: native foundation used its package Vitest config with explicit
fixture file/selector selection. Stop injection targets the owned nested-helper await;
replacement injection targets native launch. No scope or acceptance waiver.

Follow-ups intentionally not done:439 human admission/API,440 dashboard action,
434 integrated hosted acceptance and later guidance tasks. Parents435/428 remain open.

Debug residues: removed temporary phase probes and private captured gate log after
preserving bounded failure/pass evidence. Native ownership teardown verified zero
residue; no test bypasses, changed clocks, scratch files or unresolved owned resources.
The rebuilt local development fixture image is intentionally retained as normal
native tooling. The pre-existing developer PostgreSQL container is untouched.
