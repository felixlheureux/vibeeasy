# Task 466 — Preserve Source-Conversion Worker Diagnostics

**Status:** Complete locally (2026-10-15); matching hosted Worker/browser evidence remains with 470. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 465. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Distinguish expected archive rejection from unexpected browser conversion failure across the Worker boundary. One private browser-worker conversion protocol and its consuming download flow. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** Source download stream/metadata → archive.ts → dedicated conversion.worker.ts → convert.ts → existing browser reporter/recovery. Reuse existing bounded conversion protocol, one-worker ownership and Task 446 safe first-party projection.

**State, trust and configuration:** Archive bytes/names/content and metadata stay private. Expected integrity/limit/unsafe/unsupported input is distinct from a codec/Worker defect. Each download owns one Worker/reader/object URL; abort and account switch terminate it. Diagnostic transfer must be small and serializable.

**Applicable rule → owner → proof:** Worker error + browser trust → conversion protocol and sole browser reporter → actual Worker failure retains safe stage/cause without posting archive data or introducing duplicate reports. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Distinguish expected archive rejection from unexpected browser conversion failure across the Worker boundary. Current conversion catches replace unexpected errors with invalid_archive/unavailable, so defects are indistinguishable from rejected user archives. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, apps/control-panel/AGENTS.md where dashboard code is involved, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`control-panel-frontend.md`](../docs/control-panel-frontend.md), [`code-architecture.md`](../docs/code-architecture.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/control-panel/src/features/projects/source-download/conversion.worker.ts` — code-only result.
- `apps/control-panel/src/features/projects/source-download/convert.ts` — catch replaces unknown codec/ZIP failure.
- `apps/control-panel/src/features/projects/source-download/archive.ts` — worker/error/messageerror/cancel handling.
- `apps/control-panel/src/features/projects/source-download/errors.ts` — current typed expected rejection.
- `apps/control-panel/src/features/projects/components/source-download.tsx` — reporting/recovery consumer.

**Confirmed gap at the planning baseline:** Unexpected conversion exceptions become the same code as invalid input; Worker error/messageerror throws a new unavailable error without safe origin metadata. Current output cannot distinguish an expected limit from a first-party conversion defect. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Keep expected integrity/limit/path/unsupported archive errors as finite safe outcomes; do not report every rejected archive to Sentry.
- Carry only a strictly validated bounded first-party diagnostic projection, phase and correlation. Never serialize archive bytes, filenames/paths, entire Error objects with arbitrary fields or parser input values.
- If a codec message can contain source content, expose the safe codec/stage/code and explicitly mark omitted detail; do not infer that arbitrary text is safe because it is an Error.
- Preserve worker termination, cancellation, byte limits, checksum verification and no partial corrupt download.

**Expected to change:** conversion.worker.ts, convert.ts, archive.ts and errors.ts. **May change:** source-download.tsx to call the sole existing reporter with the validated diagnostic. **Do not change:** archive format/library upgrade, relaxed limits/path checks, persistent source storage, new analytics/reporting service. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Verify current browser structured-clone/Error behavior and installed zip.js/fzstd error surfaces; use selected serializable fields rather than custom prototype preservation. Reuse pinned bundle/source-map proof for Worker assets. No need for new cloud APIs. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Define a bounded distinction for expected and unexpected failure

1. Enumerate current finite archive rejection codes and unexpected codec/Worker failure points.
2. Extend the private protocol minimally to carry validated safe unexpected diagnostic metadata; preserve actual cause locally before projection.
3. Keep decode/messageerror/worker boot failures separate from intentional input rejection; set explicit partial/omitted evidence when unsafe text cannot cross.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Prove real Worker handoff and resource settlement

1. Exercise the dedicated Worker with an injected first-party conversion defect and a genuinely invalid/oversized/unsafe archive fixture.
2. Consume the resulting failure through the existing download component/reporter; assert useful phase/cause and one report.
3. Race abort/account switch with Worker failure; prove termination, reader release/object-URL cleanup and no stale download or private data leakage.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 466-A | Expected checksum/limit/unsafe/unsupported archive | Finite useful rejection, no false platform defect, no partial download. |
| 466-B | Unexpected codec/ZIP exception | Safe original category/phase retained through real Worker message and browser envelope. |
| 466-C | Worker boot error or messageerror/malformed diagnostic | Useful boundary category, strict bounded validation, no arbitrary field acceptance. |
| 466-D | Secret/source canary in codec error or archive path | No archive content/name/value transmitted; useful safe reason remains with explicit omitted detail. |
| 466-E | Abort/account switch racing error and ordinary success | One termination/settlement, no stale report with private state or leaked URL; successful ZIP unchanged. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/control-panel exec vitest run --config vitest.config.ts src/features/projects/source-download/archive.test.ts src/features/projects/source-download/transport.test.ts src/features/projects/components/source-download.test.tsx
corepack pnpm --filter @vibeeasy/control-panel test:source-download-ui
```

Use the existing source-download browser/Worker fixture for the real cross-thread claim; do not present a direct convert() unit call as Worker serialization proof. Confirm script prerequisites and ports in docs/local-development.md. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** Final acceptance verifies the compiled Worker diagnostic route through an owned synthetic download; first-party assets/maps match the served release. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/control-panel-frontend.md` and `docs/beta-defect-runbook.md` for the implemented expected-rejection/Worker-defect split. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [x] Expected archive rejection and unexpected conversion failure remain distinct across the actual Worker.
- [x] Safe useful origin/stage evidence reaches the sole browser reporter once.
- [x] Strict protocol bounds and redaction exclude archive source/names/credentials; omissions are explicit.
- [x] Abort/account-switch/resource cleanup and successful archive integrity remain unchanged.
- [x] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.


## Pre-implementation record — 2026-10-15

Authoritative owner: bounded transfer/Worker → convert → expected SourceDownloadError
or unexpected conversion failure → existing current-attempt consumer → sole reporter.
No durable/server mutation or retry. One dedicated Worker and reader per attempt;
abort/account guards win before reporting or saving. Existing limits/checksum/path
checks remain authoritative. Native exceptions may contain archive filenames/source;
only phase, finite native type, bounded cause topology and same-origin compiled
frames cross the private protocol. Original cause remains local until projection;
unsafe text/payload omission is explicit, never guessed safe from Error membership.

Research: HTML structured serialization specification (current 2026-10-14),
https://html.spec.whatwg.org/multipage/structured-data.html#structuredserializeinternal:
custom prototypes/fields are not a portable Error contract. Therefore send a strict
selected plain protocol and reconstruct safe evidence, not a cloned Error. Installed
fzstd 0.1.1 lib/index.js has finite numeric error codes 0–5 for invalid compressed
input; map only those at the zstd boundary to expected rejection. Installed it-tar
6.0.6 extract-headers.js has two static malformed-header messages; framing/layout
validation remains first. Installed zip.js 2.23.0 core writer may attach entry names;
unknown writer exceptions are defects but their text/fields are never transferred.
Official sources inspected: https://github.com/101arrowz/fzstd and
https://github.com/gildas-lormeau/zip.js/blob/v2.23.0/lib/core/zip-writer.js .
Pinned behavior versus proof: real compiled Worker round-trip and SDK envelope are
required; direct convert unit calls alone cannot prove cross-thread preservation.

Sizing: one private conversion lifecycle, errors/diagnostic/protocol/convert/transfer/
consumer owners, existing tests and browser fixture only. No archive format/codec
upgrade, relaxed guard, extra source cache, provider call or reporting framework.
Focused expected/defect/cleanup proof first; real local Worker/browser checks serial,
then fresh full serial gate, exact owned temp cleanup. No cloud/deployment.

Focused milestone: 33/33 passes (15 transfer/protocol, 6 transport, 12 component).
Actual component drives the sole reporter and actual SDK transport: one zip.add
TypeError→RangeError envelope, raw cause retained locally and source/secret canaries
absent; stale attempt reports nothing/saves no URL. Strict protocol rejects foreign
attempt, extra payload field, malformed and oversized nodes. Original expected
rejections/termination/abort assertions remain. TS passes. Worker entry types now
live in one private protocol module to avoid evaluating self.onmessage on main.

Next costly proof: existing compiled codec fixture serially, exact localhost/temp
ownership. Question: does real dedicated Worker conversion→structured message→SDK
preserve phase/native cause/frame and omit unsafe text, while checksum rejection,
near-ceiling successful ZIP and abort still settle exactly once? Unit Worker fakes
cannot answer cross-thread/compiled-frame behavior. Test-only Vite Worker transform
injects a zip.add error selected by owned Worker name, never production source or
a deployed fault route. Existing finally terminates browser/server, sampler and
exact artifact directory. Output /tmp/vibeeasy-task466-browser.log removed after
record. Then required existing compiled product Chromium/Firefox download UI proof;
no cloud/provider or background suite contention.

Browser preflight caught tooling fixture imports now reaching the real browser reporter without the existing browser @ alias. Matched that alias in tooling TypeScript to the explicit fixture Vite alias; used inferred/unknown envelope storage rather than an unsupported SDK type export. No browser started, no gate/provider repeat or timeout change. Sizing refreshed: production owners remain eight coherent lifecycle files; the narrow tooling path configuration is required by this existing real-reporter fixture, not a new framework.

First actual codec browser proof reached desktop success (1,250-byte ZIP), near
ceiling success (29,360,614-byte ZIP), checksum rejection and real zip.add diagnostic
with one actual SDK envelope, TypeError→RangeError and compiled Worker frame. Then
constructor-time abort hung. First failing boundary: archive.ts already-aborted
branch called detach() (now marks settled) before abort(), whose settled guard then
suppressed rejection. This is a newly introduced local race, not contention or a
provider deadline. Removed only that premature detach; added focused constructor-
abort regression requiring rejection/no post/one termination/unlocked reader.
Closed exact owned Chromium PID 87244 (parent owned Node 87209) so evaluate rejects
and existing script finally cleans server/sampler/browser/owned directory
vibeeasy-source-codec-5dWzEM. No broad kill, reset, timeout increase or retry waiver.
Preserve first failed output until correction is proven, then remove exact log.

Shutdown observation: owned Chromium and all its child PIDs exited, but the harness Node awaited closed-target teardown. Stopped exact remaining owned Node PID87209 and manually removed only recorded owned codec directory5dWzEM and Chromium profileuyHTRt after confirming browser exit. No other process/resource touched. Focused corrected regression passed 34/34. This was one failed expensive run with new exact race evidence, followed by one correction; no deadline change.

Corrected real Worker rerun passed desktop and 4x-throttled mobile: exact ordinary
1,250-byte ZIP and near-ceiling 29,360,614-byte ZIP, each one Worker/termination;
checksum rejection and constructor-abort settle, actual zip.add TypeError→RangeError
envelope/frame appears once per view with unsafe canaries absent. Sampler/server/
browser/temp finally completed. Refined source-frame selection removes the entire
possibly multiline native message before parsing frames (Firefox's message-free
stack remains supported); a canary regression prevents message-forged asset names.
Protocol also rejects impossible cause topology. Missing Worker capability is a
quiet finite unavailable rejection; actual boot failures remain diagnostic.

Remaining cross-thread case gap: genuinely unsafe/invalid/oversized-window/
unsupported archives have only unit proof so far. Added these exact small owned
fixtures to the existing browser proof, plus positive compiled Worker frame/native
cause assertions inside the actual SDK envelope itself. This is new evidence and
a final coherent candidate, not another unexplained repeat. Existing CPU/memory/
near-ceiling/abort assertions stay intact. Run serially; no cloud, new timeouts or
quota changes. All temporary fixtures remain in the exact finally-owned directory.

Focused affected codec/transfer/consumer set now passes 69/69 (34 converter, 17 transfer, 6 transport, 12 consumer). Additional browser run did not start: TypeScript rejected narrowing an unknown stack after reassignment. Used a derived typed native-frame string; same runtime selection, no cast/guard weakening. This remains a cheap preflight correction.

Final matrix first failure was a fixture assumption: concatenated Zstd frames are
already classified invalid_archive by archive-layout.ts exact-length guard, not
unsupported_archive. Runtime correctly returned finite rejection with events=[],
one Worker/termination. Preserve that policy; replace the unsupported fixture with
a genuine TAR FIFO (already proven unsupported in existing converter tests), not
a loosened runtime/assertion. Browser cleanup completed. Cheap direct exact-FIFO
conversion verifies its finite code before another compiled run. The positive
actual SDK Worker-frame/TypeError/RangeError assertions already passed before this
new expected-input fixture mismatch. No blind repeat or timeout adjustment.

Final real cross-thread matrix passed (desktop + 375px/4x CPU): expected integrity,
unsafe_archive, invalid_archive, limit and unsupported_archive each settle once
with no SDK event/no partial result; actual unexpected zip.add passes one native
TypeError→RangeError SDK event whose exception frames include the real compiled
conversion.worker asset, with all archive/credential canaries absent. Both successful
ZIP sizes unchanged. Exact FIFO cheap probe confirmed finite unsupported_archive
before the run (initial probe only needed correct owning package resolution).
No production fault hook; test-only Vite injection and every generated source/map/
archive remains inside finally-removed owned temp output.

Next required costly boundary: fresh local dashboard build then existing
corepack pnpm --filter @vibeeasy/control-panel test:source-download-ui, serial.
Question: does compiled product CSP, actual Chromium/Firefox download/save ZIP,
narrow presentation and route/account/cancel teardown still work with the changed
Worker? Codec-only test cannot prove component save/lifetime behavior. Local Firefox
is installed; no download/install or hosted endpoint needed. Target ignored local
dist output plus exact script-owned localhost/browser/download directory; existing
finally owns cleanup. Output /tmp/vibeeasy-task466-ui.log and -build.log removed after
record. No external cloud, new runtime quota, timeout or concurrency change.

Compiled product UI: fresh build passed; Chromium light/dark, desktop/375/320,
verified ZIP extraction, integrity/size/auth and cancel/route/account teardown passed.
Native macOS Firefox failed before product page with existing known profile error
(“Could not find profile folder”), exact same limitation documented in Task391/
docs/testing.md. Browser PID87870 exited and Playwright cleanup completed. Do not
repeat that method/change timeouts or host privacy. Use existing documented pinned
Linux Playwright1.63.0-noble image, pwuser/default security, read-only installed JS
mount, exact receipt-owned container and random loopback-only endpoint. Existing
UI script already validates --firefox-ws and forwards loopback; no fixture/product
code change needed. Container and Node/browser/local listener are separately owned
and must be removed/closed after the proof; immutable image cache may remain.

Final source audit also keeps body-transfer interruption operational/quiet with
original cause, consistent with462/465 (a broken network stream is not a codec
defect). Added real-stream rejection regression: no Worker, original TypeError and
released reader. This changes only pre-Worker failure classification; unexpected
Worker/codec evidence remains reportable. Refresh compiled UI candidate after the
focused proof, then use the documented Firefox endpoint. Target is only local
Docker/browser/loopback, not actual cloud or hosted acceptance.

Linux Firefox pre-launched fixture reached browser connection but first navigation
failed NS_ERROR_CONNECTION_REFUSED before product code. Exact owned container
382e8620d4b8ffc0bda3ac52ecdef9b8369f2033d38a93594293f781f736220e was removed,
absence verified. Reassessed method rather than repeat native/profile/full suites:
current official https://playwright.dev/docs/api/class-browsertype and
https://playwright.dev/docs/next/docker specify exposeNetwork and run-server.
Pinned1.63.0 coreBundle _initPreLaunchedBrowserMode needs preLaunchedSocksProxy,
but launchServer does not populate it; default run-server mode creates the proxy
from connection headers before launching Firefox. Therefore use documented CLI
run-server (same pinned installed dependency/image) and prove tiny exact loopback
HTTP first, then existing UI script. No security weakening/network-host binding,
provider effects, new dependency or deadline. Container remains pwuser/default
security, read-only installed JS, random loopback-only port and exact final cleanup.

## Completion evidence — local candidate

Implemented one expected-rejection versus unexpected-failure distinction through
convert → dedicated Worker → strict private protocol → current download consumer →
existing sole reporter/SDK. Native cause remains local until projection. Safe
projection is versioned and bounded: four cause/aggregate nodes, two coordinates
per node, finite phase/native names, UUID attempt, strict topology and exact
attempt matching. Raw text/fields/archive bytes/names never cross; omission is
explicit. Frame selection excludes the whole multiline message before recognizing
same-origin compiled assets. No custom Error prototype transport or Worker SDK.

Existing unknown/invalid expected-input paths remain finite; pinned fzstd numeric
input errors and known TAR header/UTF-8 rejection remain expected, while unknown
codec/ZIP/Worker exceptions are diagnosable. Missing Worker capability and stream
network interruption are quiet operational failures with original cause retained.
No archive/format/dependency/limit/checksum/path/CSP/storage/provider/quota change.
Caller saves only complete verified ZIP and guards report/save against stale
account/Project/route/abort. First settlement prevents late reply/error reuse; the
constructor-abort regression proves no post, one termination and reader release.
Shared protocol avoids evaluating Worker-global handlers in main-thread imports.

| Case | Actual owner / command evidence | Result |
| --- | --- | --- |
| 466-A | converter34 cases + real dedicated Worker expected checksum/unsafe/invalid/window/FIFO fixtures at desktop/4x mobile + compiled product download | finite integrity/unsafe_archive/invalid_archive/limit/unsupported_archive, zero events, no partial ZIP, existing bounds intact |
| 466-B | test-only Vite zip.add fault → actual Worker message → actual BrowserClient envelope, plus actual current component/sole report.ts | zip.add, TypeError→RangeError, attempt and compiled Worker frame survive; exactly one event |
| 466-C | actual main transfer handlers with Worker boot/message/protocol fixtures and strict schemas | distinct worker.error/message/protocol/post/start stages; reject foreign attempt, extra field, malformed/oversized graph; no arbitrary payload acceptance |
| 466-D | codec text/path/content/secret canaries + multiline fake-frame/getter/graph test + real envelope | unsafe original text omitted explicitly, finite type/stage/frames retained; no source/name/credential values |
| 466-E | constructor-time abort regression, real Worker abort, stale component rejection, actual Chromium/Linux Firefox route/account/cancel UI and extracted successful ZIP | one settlement/termination, unlocked reader, no stale report/save/URL; output bytes/modes/integrity unchanged |

Focused owner set70/70: converter34, transfer18, transport6, consumer12. Actual
component reporter uses the real SDK transport and validates positive phase/types
as well as negative secrets; stale failure cannot report or create an object URL.
Real compiled codec proof passes desktop and mobile/4x CPU, 1,250-byte normal ZIP,
29,360,614-byte near-ceiling ZIP, real expected rejections, one actual unexpected
SDK envelope per attempt with compiled conversion.worker frame and native cause.
Compiled product build and Chromium/LinuxFirefox light/dark/desktop/375/320,
keyboard/touch, extracted ZIP and cancel/route/account/error/CSP proof pass.
This is local fixture proof, not real hosted backend/cloud ingestion, physical
phone or macOS native Firefox success.470 owns served Worker release/map identity
and actual searchable ingestion/symbolication.

Synthetic before/after: unexpected zip.add previously returned invalid_archive with
no origin; it now returns the existing safe unavailable recovery while protected
actual envelope says Source conversion failed at zip.add → TypeError → RangeError,
contains the real compiled Worker coordinate and explicitly omits unsafe text.
Expected unsafe/FIFO archive remains a quiet finite rejection, never a codec defect.

Docs: frontend, runbook and supported local Firefox prerequisite reconciled. Parent449
records the independent existing hosted Firefox launcher prerequisite; its cloud
helper is untouched. Actual owned local Firefox container
5a151426d93f4224c8682eab4ce1269b054abd58ab025dcea46e08c9d4f751a0 removed,
absence verified. Earlier failed-container382e8620 removed too. No cloud resource,
provider mutation, secret environment, deployed fault or permission bypass. Test-only
Vite fault transform is intentional regression evidence, never a production hook.
All scratch browser/server/fixture/download/profile resources settled; exact owned
logs remain until final result is recorded, then are unlinked. Immutable existing
Docker/browser caches remain normal local prerequisites.

Final full-gate question: does this coherent candidate preserve the entire repo?
Focused70/70, types, architecture, actual Worker/SDK and both compiled browser proofs
are green; cheaper checks cannot replace required fresh cross-domain acceptance.
Run existing corepack pnpm check serially, no concurrency/deadline changes, target
only local repository/Docker/workerd. Owned /tmp/vibeeasy-task466-check.log removed
after evidence. No cloud or deployment work.

First full gate:30/31 executed tasks succeeded; failure at root owner: unchanged
“preserves the TypeScript loader when Doppler relaunches the CLI” exceeded its
existing5,000ms Vitest clock. Dashboard400/400, all earlier type/build/domain/
runtime/integration owners passed; final check:repo did not run. Root380 pass,
1 timeout, 36 files. Preserve exact first log. Authoritative test uses synchronous
fake-Doppler→Node/tsx→admission→infra preflight subprocesses; no changed application
source in that path. Hypothesis: transient process/import scheduling cost under
normal two-worker root file scheduling, not conversion semantics. A persistent
isolated timeout or changed CLI output would disprove it. Exact process inspection
found no owned admission/browser runners or Firefox containers left. Smallest
experiment: rerun only that unchanged named root case under same5s config, then
unchanged whole admission file/root owner if it passes; no timeout/concurrency/
coverage changes. Need fresh full gate after focused diagnosis, never waive it.

Isolated unchanged named admission case passed1/1 in1,034ms under the original5s
clock (21 nonselected cases explicitly skipped, not acceptance). No product/test
change. Next smallest comparison is the unchanged whole root owner with its normal
two-worker file scheduling; then a fresh full gate if green. The exact transient
phase is not proven, so no timeout/concurrency/coverage change is justified. Logs
remain until the final record. CLI only resolves read-only infra output/preflight;
no apply/deploy/resource action.

Unchanged normal root owner passed381/381 across36files in11.41s; admission
relaunch case1,523ms with the original5s/two-worker policy. Exact transient phase
remains unproven; no correction or deadline change was justified. New evidence
supports one required fresh full-gate retry on the same coherent candidate, after
isolated and normal-scheduling root proof. Record first failure separately; do not
claim it passed. Existing final check:repo remains mandatory. Target local only,
owned output-check.log, same serial admission and cleanup; no provider replay.

Fresh final full corepack pnpm check passed32/32, zero cached, 3m52.381s. Dashboard400/400; unchanged admission relaunch1,346ms under original5s clock. Earlier failed gate remains recorded, not reclassified green. No product/test correction for that transient; focused/normal-root/new-full evidence passed. All exact owned focused/architecture/build/browser/first-browser/UI/first-UI/admission/root/full logs removed after recording, with no live browser/container/temporary diagnostic config. Existing immutable local prerequisite caches remain. Clean-candidate focused rerun follows before delivery.

Clean-candidate regression70/70, docs15 active/466 task documents and diff whitespace pass; exact clean-rerun log removed. No debug resource remains.
