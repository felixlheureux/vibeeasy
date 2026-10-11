# Task 384 — Repair the Confirmed Browser Run Open Failure

**Status:** Complete — 2026-10-11. Confirmed lease-clock defect repaired; unchanged full Browser Run loop and independent readiness proof passed on development. Historical dogfood causes remain unverified.
**Priority:** P0 — blocked interactive verification for live coding agents.
**Depends on:** [383 — hosted Browser Run positive proof](383-hosted-browser-open-positive-proof.md) establishes a runnable success case or preserved first failing boundary.
**Successor:** [385 — browser failure semantics](385-browser-open-failure-semantics.md).

## Task-size gate — before implementation

[x] One intended product outcome: a reachable, already-ready Project preview can be opened and inspected through hosted Browser Run.
[x] One provider/session lifecycle boundary, not preview-routing redesign.
[x] Up to three milestones (diagnose, narrowly correct, verify) and one browser-open failure/reconciliation model.
[x] Re-check size **after** the first failing phase is identified. If multiple independently failing provider/route/lease mechanisms exist, split concrete fixes before coding.

Do not treat this as permission for an omnibus browser/session rewrite.

## Engineering-quality gate

**A — authoritative path:** MCP `browser.open` / REST browser endpoint → `BrowserService.open` → private IDE `ensureForBrowser` readiness/capability result → Project browser lease/quota → `CloudflareBrowserRuntime.acquire` → `connectProjectBrowser` → `openPreview` → Project observer → canonical error. `workspace.status` is a separate HEAD observation.

**B — reuse:** existing BrowserRuntime interface, `BrowserService`, `ProjectCoordinator` lease, quota ledger, `CloudflareBrowserRuntime`, `BrowserObserver`, `VibeEasyError`, typed telemetry `browser.open_phase_failed` and `corepack pnpm diagnose`; no parallel controller/Browser Run implementation.

**C — races / unknown outcomes:**
- A status probe succeeds at time T; process retirement may occur before browser navigation. Inspect actual status when it matters, without assuming the earlier HEAD remained true.
- A Browser Run `acquire` can succeed remotely before a caller sees its response. Retain the existing quota acquire/claim/publish/close reconciliation; don't infer no session from a transport error.
- A live old session may be reused under the **same exact origin**; dead/mismatched/stale sessions must not be reused across Projects.
- Never open an unauthorized Project or circumvent ownership to make a failed browser test pass.
- `429` is a provider limit with existing typed handling, not evidence of preview route failure. Browser Run sessions can expire/be closed by the provider; inspect concrete session state when known.
- Agent retry guidance follows the safe error contract, with no hidden replays of stateful operations.

**D — trust:** Project preview is untrusted customer code. Host-only signed capability remains in the selected preview host; no raw query/token, user session, cookie, request/response body, DOM, console text, or provider session ID in public errors/logs. Never broaden `allowedDomains` to unrelated sites or disable guardrails for success.

**E — verified upstream direction (recheck pinned installed source):**
- Cloudflare Browser binding `acquire/getSession/closeSession` supports persistent sessions and option `keepAlive` (10,000–1,200,000 ms). One failed `browser.open` does not prove the user preview was unreachable.
- Cloudflare Browser Run guardrails accept exact hostname entries; API validates policy, rejecting malformed rules. The pinned `@cloudflare/playwright@1.3.6` meets documented guardrail compatibility floor; current `connect(..., { persistent: true })` is a VibeEasy pinned-CDP behavior claim, verify its exact source and deployed target.
- Cloudflare Browser Run limits and session lifecycle can cause 429/expiration independently of the Sandbox preview.
- Sandbox SDK 1.0 preview forwards through Worker/DO to `getTcpPort().fetch`; a successful HEAD observation is not Chromium DOM evidence.

Official:
https://developers.cloudflare.com/browser-run/reference/browser-binding-api/
https://developers.cloudflare.com/browser-run/features/guardrails/
https://developers.cloudflare.com/browser-run/limits/
https://developers.cloudflare.com/browser-run/features/reuse-sessions/
https://developers.cloudflare.com/sandbox/previews/serve-previews-on-their-own-hostnames/

**F — config:** `QuotaPolicy.browser` and `RuntimeConfig.browser` own limits/clocks, typed environment owns hostname. Cause and elapsed phase are unknown until diagnostics. **No timeout/keepAlive increase or new knob** as an initial remedy; follow `docs/testing.md` before any justified clock change.

**G — rule → owner → proof:**
- Public/browser paths → existing `BrowserService` + `BrowserRuntime` → same MCP/REST authorization and output.
- Error boundary → `@vibeeasy/contracts` + `VibeEasyError`/typed telemetry → safe correlation; Task 385 owns any general public error taxonomy refinement.
- Provider isolation → `CloudflareBrowserRuntime` and signed preview issuer → same-origin guardrail, isolated Project session and real hosted navigation.
- Testing → `docs/debugging.md`/`docs/testing.md` → focused first-failure repro, provider-backed result and exact cleanup.
- No dashboard redesign, form/state changes, production publication or project-source mutation.

## Goal

Eliminate the **demonstrated** Browser Run `browser.open` failure on a reachable development Project preview, with a stage-specific causal fix verified in the actual Cloudflare development environment.

## Evidence / why now

October 10–11 Pew Pew `prj_01m4k9d1phf02vft2xkwad6hjz` reported ten `preview.unavailable` failures. Representative error ID `6c00b0ef-43f8-4dcd-b406-b6146c28e846` followed `workspace.status` showing ready/running/available. The agent could not obtain screenshots/DOM/console despite a successful Vite build. This does not yet prove whether failure was Browser Run acquisition, CDP connection, navigation, token/cookie path, watcher attachment, or an intervening workspace transition. Task 258 explicitly did not establish that root cause.

## Required context / starting map

Read `AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/agent-interface.md`, `docs/debugging.md`, `docs/testing.md`, `docs/configuration.md`, `docs/external-dependency-research.md`.
Inspect:
- `apps/platform/src/browser/service.ts` and `service.test.ts` — authorization, IDE ensure, lease/quota/session lifetime.
- `apps/platform/src/browser/cloudflare-runtime.ts`, `cloudflare-runtime.test.ts` and `connection.ts` — pinned CDP/connect, guarded navigation, phase telemetry.
- `apps/platform/src/browser/observer.ts` and `coordinator-client.ts` — attach/lifetime/lease after navigation.
- `apps/platform/src/sandbox/preview-readiness.ts` and `preview-app.ts` — read-only route/HEAD truth; do not change unless actual evidence implicates it.
- `tests/cloud/workspace-readiness.cloud.test.ts` / `browser-loop.cloud.test.ts` — real regression from 383.
- `scripts/diagnose.ts` and `docs/debugging.md` — existing correlation path.

## Scope / non-goals

**Expected only after evidence:** the exact implicated Browser Run adapter/connection/session/service file plus narrow tests. Optional diagnostic event at the existing typed telemetry owner **only if** current events cannot distinguish a verified failing boundary. Task 385 owns generalized public error classification; 383 owns cloud test intent. Do not alter `apps/preview` DNS, TLS, host grammar, Sandbox source hydration, preview cookie scope, starter game or deployed production app to mask an unrelated Browser Run failure.

## Implementation playbook

### Milestone 1 — classify first failure before code change

Read historical **private** Platform diagnostics for the ten safe error IDs within retention, especially `6c00b0ef-43f8-4dcd-b406-b6146c28e846`:

~~~bash
corepack pnpm diagnose 6c00b0ef-43f8-4dcd-b406-b6146c28e846 --env development --kind error_id --since 7d --json
~~~

`browser.open_phase_failed` has `connect/context/page/navigate/response`; acquisition and observer attach failures need their existing captured cause/ledger evidence. Correlate deployed release, Project, request, session ownership/health, selected preview host and exact elapsed phase, **not** raw preview capability. Logs may be missing/sampled; absence is not a negative proof. If historical evidence is unavailable, use Task 383's fresh disposable real-cloud repro. State one falsifiable hypothesis plus disconfirming observation before edits.

**Gate:** named last-good/first-bad boundary, owning adapter, actual cause classification (or explicit still-unknown); no arbitrary patch.

### Milestone 2 — smallest causal correction

Change only the confirmed owning mechanism while retaining Project authorization, guardrail, quota acquire/publish/close, persistent observer, lost-response and safe-cause contracts. Add focused deterministic fault case(s) for the diagnosed phase, including cleanup/no-session-leak and negative host/session mismatch. If fix requires separate routing/CDP/provider track, **split new narrow task**, do not overgrow this one.

**Gate:** focused browser service/runtime and architecture checks pass without weakening existing cases.

### Milestone 3 — hosted confirmation

Run the unchanged positive `browser.open → inspect → screenshot` test from 383 against the *matching deployed development revision*. Confirm first-try behavior after fresh `workspace.ensure`, no checkpoint requirement, exact-host isolation and independent ordinary preview availability. Run fresh `corepack pnpm check` only on a credible candidate, collect cleanup receipt and remove temporary diagnostics.

## Tests / failure cases

- Reachable 200/HEAD and correct browser path → actual loaded DOM and screenshot.
- Browser acquisition/429/unknown result → existing ownership and typed rate-limit/unknown reconciliation, no duplicate session leaks.
- Connection/observer/navigation fail → private safe phase, public error, cleanup of only owned resources.
- Project archived/unauthorized or wrong origin → fail closed, no provider access/guardrail widening.
- Runtime retires between probe and open → classify race via actual state rather than inventing a permanent route outage.

Focused commands (use exact file selectors and currently supported npm scripts):
~~~bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm check:architecture
corepack pnpm check
~~~
Hosted: `corepack pnpm test:cloud tests/cloud/workspace-readiness.cloud.test.ts` or Task-383 selected path with explicit preflight, verified development rollout and owned cleanup. An unavailable hosted target is **pending**, not green.

## Acceptance / stop condition

- [x] Real provider evidence identifies the failing acquisition/connection/navigation/observer/lifecycle boundary and falsifies rejected hypotheses.
- [x] One measured, causal change repairs that boundary without loosening Project/host/cookie/session/lease security.
- [x] Focused failure/cleanup regressions and unchanged positive hosted Browser Run acceptance pass for the final deployed revision.
- [x] No leak/unknown-session overwrite, blind retry, timeout increase, provider token/HTML logging, or suppressed existing assertion.
- [x] Cleanup, private diagnostics, actual command results and debug-residue state recorded.

**If neither historical evidence nor a fresh provider repro can identify a failing mechanism, stop with the exact blocker and preserved evidence. Do not mark "fixed" or ship a speculative diff.**

## Completion report

~~~text
Cause and last-good/first-bad evidence:
Cloudflare pinned SDK/source + official docs checked:
Change retained / rejected alternatives:
Races, quota, auth and unknown outcomes:
Focused checks / fresh deterministic gate:
Deployed revision and actual hosted Browser Run:
Cleanup, secrets and debug residues:
Outstanding provider uncertainty:
~~~

## Fresh Task 393 handoff — 2026-10-11

Matched complete development deployment/actual Auth+Platform release:
`cc71e2b8d23b034aff02a5bd2f4cb6176b146ec3`, contract 1. Browser-loop passed real
private `browser.open`, scoped OAuth/mixed mint denial and discovery nondisclosure,
then subsequent `workspace.ensure` failed at Project lease admission (not a
confirmed navigation failure). Error `064e0b96-c11d-40bd-81c1-b5cb5900ee2e`,
operation `acdb7397-a71c-4278-ab8a-dcf916a9ce83`, 16:10:35.154Z. Existing telemetry
cause: `TypeError: Invalid admission deadline`; stack `acquireProjectLease →
cancelOnce`. Inspect `ide/lease-admission.ts` and
`sandbox/coordinator.ts:validateAdmissionDeadline` plus actual caller/coordinator
clock/configuration before correction. Timing skew/configuration mismatch is an
unproven hypothesis. Do not raise deadlines, remove validation, add retries or
infer Browser Run acquisition/CDP/guardrail failure from this result.

Reproducer: `corepack pnpm test:cloud tests/cloud/browser-loop.cloud.test.ts
--silent=false --reporter=verbose`. Test-only Task-393 diff uses safe public
results/private browser tools; no product changes. Exact owned Project/provider
cleanup succeeded (`prj_01m4nvm70wes6b4g6n0qt44208`, 16:10:42.887Z), followed by
row/identity teardown. Separate hosted dashboard iframe/HMR/security proof passed
without Browser Run. Task 393 retains failed full machine acceptance and does not
claim Task 383's positive-before-checkpoint gap complete. No repair attempted here.

## Fresh Task-383 handoff — 2026-10-11

The independently selectable workspace-readiness cloud regression passes on
Auth/Platform release `cc71e2b8d23b034aff02a5bd2f4cb6176b146ec3`: restored
ready/running/HEAD available → private open → React-rendered Basic heading inspect
→ bounded JPEG, before checkpoint/deployment. Exact owned cleanup completed.
Therefore current evidence does not support a universal Browser Run open failure.

The retained browser-loop fails **after** canonical human BFF hostname verification,
bearer/mixed denial, discovery nondisclosure and private open succeed, at its next
`workspace.ensure` (line 114): `workspace.unavailable`, error
`b2bf4847-bdc7-429a-b377-3f304d75d365`, 2026-10-11 16:37:19Z diagnostics window.
Running Sandbox observed; exact owned Project cleanup
`prj_01m4nx4tvmfnptm9xjeepjp2j2` at 16:37:27.160Z, no remaining teardown error.
No fresh cause correlation yet; compare the prior confirmed Invalid admission
deadline cause before assuming this new error has the same cause. Same unchanged
regression remains available for repair verification. Complete machine-loop
acceptance and historical dogfood failures remain unresolved. See Task 383 for
separate test scope/results and exact deployed/image evidence.

## Task-384 investigation — 2026-10-11

Docs impact before edits: task evidence only until a causal product change is
demonstrated. Initial worktree clean; repository HEAD
`dc4b1923d87232754b331ccf251ffcf085d46428`.

Read-only remote diagnostics for `b2bf4847-bdc7-429a-b377-3f304d75d365`,
`064e0b96-c11d-40bd-81c1-b5cb5900ee2e` and historical
`6c00b0ef-43f8-4dcd-b406-b6146c28e846` returned `found: false` over seven
days. This is not proof that the operations or errors did not occur. Sandbox
keyring access initially failed; the allowed external invocation then exposed
the diagnostic wrapper losing its TypeScript loader on Doppler re-execution.
Workaround: `doppler run -p platform -c dev_ops -- node --import tsx
scripts/diagnose.ts <id> --env development --kind error_id --since 7d --json`.
No tooling or product patch retained.

Last-good/first-bad remains Task 383's successful private browser open followed
by workspace ensure admission failure. Hypothesis: the caller's absolute
deadline can exceed the coordinator's independently observed time plus budget;
`validateAdmissionDeadline` rejects before durable admission. Configuration or
clock differences are unproven. A fresh failure in another phase or a successful
full loop disconfirms an unconditional admission defect. Current official
Workers timer documentation says deployed clocks advance after I/O, but does
not guarantee cross-isolate clock equality; that alone is not causal proof.

Expensive-run checkpoint: run unchanged `browser-loop.cloud.test.ts` once against
normal test-config development preflight, with verbose bounded harness output.
Question: reproduce and correlate the first failing boundary on the actual
matched serving release. New evidence: existing historical queries returned no
events; code inspection identifies the strict deadline comparison. Local tests
cannot prove deployed clocks/session behavior. Scope retains every original
HMR/interaction/failure/recovery/screenshot assertion; no checkpoint/release.
Budget: one disposable synthetic identity/Basic Project/Sandbox/browser session;
normal exact-owned World teardown. Preserve error/time/cleanup before any further
provider run. No patch, retry, widened guardrail or timeout change authorized by
the hypothesis.

Fresh unchanged loop failed 1/1 in 61.412s on the same serving release,
2026-10-11 16:49:19–16:50:21Z. Last good: private open. First bad: subsequent
ensure, line 114, error `3d2ab167-a132-4f73-9290-967b5305a541`, operation
`df2c428e-2a05-4950-8944-0451523961ff`, 16:50:10.746Z. Private telemetry
confirms `TypeError: Invalid admission deadline`, `acquireProjectLease →
cancelOnce`; request duration 146ms rules out the 60-second admission expiry.
Cloudflare nests dotted exception attributes under `source.exception`; the CLI
model omits that shape. A bounded read-only query through the existing adapter
read only redacted exception fields and field names, without a scratch file.
Exact owned cleanup: `prj_01m4nxx3p0fkxrxdt0p2r6tf5t`, 16:50:21.800Z;
remaining World teardown settled.

Size recheck: one confirmed lease-admission validation boundary; no independently
failing CDP/navigation/route mechanism demonstrated. Diagnostic-only change in
the existing coordinator exception: safe-integer rejection stays fixed; budget
rejection includes only numeric remaining/budget milliseconds. No validation,
policy, mutation or public error change. Retain only if useful permanent bounded
diagnostics; otherwise remove after preserving evidence. Focused workerd 19/19,
browser/runtime/admission unit 39/39 and architecture passed. First workerd run
reported caught RPC rejections as unhandled; assertions now execute inside the
actual DO using `runInDurableObject`, with no runner suppression; clean rerun passed.

Next expensive checkpoint: diagnostic development-only Platform rollout through
existing `deploy:development --platform-only`, then one unchanged browser-loop.
Question: does rejection show a correct 60-second budget with a deadline ahead
of the owning clock, or a real policy mismatch? New evidence: confirmed validation
error in 146ms; original event lacks numeric cause. Cheaper local tests cannot
measure hosted cross-isolate timing. Deployment includes existing unchanged
Dispatch/preview and cached container build paths; no Auth/dashboard changes,
schema reset, source mutation or production publication. Record actual version
and diagnostic diff on base HEAD; do not call this a final repair or acceptance.
One disposable loop fixture, exact-owned cleanup; inspect uncertain deploy before
repetition. Full gate remains final-candidate acceptance after causal repair.

Diagnostic rollout completed: Platform version
`aab02153-485c-4b60-a64f-3a869fa6386d`, release label base HEAD
`dc4b1923d87232754b331ccf251ffcf085d46428` plus the uncommitted numeric
validation diagnostic above. Dispatch `3f56c67d-7b6e-4472-92b7-fa307f874168`,
preview `12e6aa7f-4599-4d22-b122-354756f8e319`; Auth unchanged at
`cc71e2b8d23b034aff02a5bd2f4cb6176b146ec3`. All three container digests
reused; no image/source/runtime dependency change. Docs check and Platform
TypeScript passed. No final repair is claimed.

Diagnostic loop failed at the same subsequent ensure, 67.672s, 16:54:43–
16:55:52Z, error `26ccd3eb-d42a-492d-8e2e-3b37c2d979f2`. Exact cleanup
`prj_01m4ny70w7e5rtsdxjkcxxabew`, 16:55:52.012Z, all teardown settled.
Initial immediate lookup returned no event; allow ingestion and use bounded
read-only observation rather than another costly loop. No third hosted attempt
without new causal evidence. The owning error remains the evidence target.

Additional exact-ID/message-index queries, including a unique query ID and exact
one-minute window without service restriction, still found no diagnostic event.
No raw telemetry export, capture file or additional cloud loop retained. Magnitude
of clock disagreement remains unmeasured; historical dogfood causes stay unknown.

Causal classification for the confirmed first run: the caller constructs a safe
integer from its current epoch milliseconds plus `admissionWaitMs`; the verified
deployed Worker projects no runtime override and both owners consume the same
60,000ms default. Therefore the confirmed validation rejection establishes that
the caller clock was ahead of the coordinator clock, rather than budget expiry
(146ms request duration). No contractual cross-isolate clock-equality guarantee
exists. Exact skew/frozen-clock implementation cause is not claimed.

Retained correction: existing epoch lookup returns its owning coordinator clock;
the shared workspace/browser client translates only its remaining original local
budget onto that clock once. Poll/cancel carry that one durable deadline, while
local cancellation/poll clocks remain unchanged. No extra RPC, durable state,
retry, validation removal, timeout increase, guardrail or provider/session change.
Temporary numeric exception diagnostic removed from candidate. Focused 68/68
unit and 19/19 real-workerd tests passed, including positive/negative clock
offsets, delayed lookup, independent expiry, cancellation/lost replies and
unchanged invalid-deadline rejection before storage mutation. Existing narrow
integration coordinator seams migrated to the same private return shape.
Docs impact: architecture.md + configuration.md + testing.md for clock ownership
and proof; no public REST/MCP shape or retry taxonomy change.

Final-candidate expensive checkpoint: fresh full `corepack pnpm check` verifies
all deterministic owners after the cleaned causal correction and focused proofs.
No provider credentials/resources; existing local Testcontainers/runtime teardown.
Then existing development Platform-only rollout replaces diagnostic version with
the cleaned candidate, recording exact version/diff; cached image inputs unchanged.
Finally unchanged browser-loop and independently selectable workspace-readiness
prove hosted HMR/session/DOM/JPEG and positive-before-checkpoint behavior. Local
clock-offset tests cannot certify Cloudflare behavior. Each hosted fixture owns
one exact synthetic Project/user/Sandbox/session and normal teardown; no further
run until prior cleanup settles. A new failure returns to focused diagnosis.

Fresh deterministic gate passed: **32/32 tasks, zero cached**, 5m25.351s,
2026-10-11 17:01–17:07Z. Product diff SHA-256 on the recorded base HEAD:
`b1706c5634e142f75630b80738257f12e5ca8ba215cf80b05ed5e61f84ca5a98`
(`git diff -- apps/platform/src/ide/lease-admission.ts
apps/platform/src/sandbox/coordinator.ts | shasum -a 256`). This identifies the
cleaned uncommitted code beyond the shared base release label; capture actual
Cloudflare version for hosted proof. Normal generated/build outputs only;
temporary deterministic/deploy logs under `/private/tmp` are owned by this task
and will be removed after bounded evidence is retained here.

Cleaned candidate development rollout succeeded: Platform version
`4859f7de-f506-4820-9393-19ca9cb76644`, Dispatch
`9cf60a1d-716c-464f-8d7b-bdcc17f31900`, preview
`87b871ef-e831-499c-81ab-9a068ac84a01`. Platform release label remains the
recorded base HEAD plus the exact product diff above; Auth remains unchanged.
All existing container digests reused. Diagnostic exception strings no longer
exist in the serving candidate. Next selected run is unchanged full browser-loop,
not a provider/session replacement implementation.

Unchanged full hosted browser-loop **passed 1/1**, 97.671s (98.84s file),
2026-10-11 17:08:38–17:10:17Z. Preflight confirms actual Platform base release
label and unchanged Auth release; corrected Platform version above. Former first
failure (`workspace.ensure` after private open), REST ensure, canonical human
hostname, bearer/mixed denial and discovery/result nondisclosure passed, followed
by HMR, application interaction, deliberately induced page failure, recovery,
same observer epoch, bounded JPEG and event-ring gap/truncation assertions.
No original assertion, timeout or provider/session policy changed. Exact owned
cleanup: `prj_01m4nz0h55f67sjatmtjzz8d7w`, 17:10:17.351Z; all World teardown
settled without aggregate errors. This is causal hosted confirmation of the
deadline-clock correction, not proof of the ten historical dogfood causes.

Now select workspace-readiness unchanged against the same serving candidate;
last fixture cleanup is settled. This retained independent real-cloud proof
covers ready HEAD rejection, positive rendered DOM/JPEG before checkpoint and
cleanup, without a production release. All prior acceptance evidence is retained.

Independent unchanged hosted workspace-readiness **passed 1/1**, 74.601s
(75.77s file), 17:10:57–17:12:12Z. Same serving candidate; cold observation,
HEAD-503 rejection/negative open, restored ready/running/available, first private
open, React-rendered Basic heading and bounded JPEG passed before any checkpoint
or deployment. Exact cleanup: `prj_01m4nz4s4sez5rjk1yd9g7ts80`,
17:12:12.964Z; all remaining fixture teardown settled. This also closes Task 383's
post-repair rerun condition. Task 393 remains queued for integrated closure after
385–386; its failure history is preserved.

Research: installed `@cloudflare/playwright` 1.3.6 persistent-CDP forwarding,
Wrangler 4.147.0 and existing compatibility date 2026-09-21 inspected. Current
[Workers timers](https://developers.cloudflare.com/workers/runtime-apis/performance/),
[Browser binding](https://developers.cloudflare.com/browser-run/reference/browser-binding-api/),
[guardrails](https://developers.cloudflare.com/browser-run/features/guardrails/) and
[changelog](https://developers.cloudflare.com/browser-run/changelog/) checked.
Deployed clocks advance after I/O; no cross-isolate equality guarantee was found.
No SDK upgrade, keepAlive/timeout increase, new knob or guardrail change.
Private Observability query shape verified against current official API docs;
CLI loader/nested-exception issues are preserved as outside-scope tooling findings.

Debug residues: temporary numeric exception diagnostic removed and its serving
version replaced. No probe, trace, screenshot, bypass, scratch script, credential,
source export or runtime override retained. Exact-owned cloud resources settled;
normal local test/container teardown completed. Only intentional product/tests,
clock-ownership docs and queue/evidence updates remain. Task-owned temporary logs
removed after these bounded first-failure/results/cleanup records were preserved.
Magnitude and runtime origin of clock disagreement, and the ten historical Pew
Pew errors, remain unverified; do not equate this repair with their diagnosis.
**Next executable: 385.**

After residue removal, focused browser/admission unit regression reran **68/68**;
docs check, changed-file Biome (11 files) and diff whitespace checks passed.
Final status review found only the intentional product/test/documentation changes,
no untracked task residue. Product diff digest remains unchanged from hosted proof.
Docs impact also includes agent-interface.md and docs/README.md to remove the
resolved blocker from current descriptions, plus 383/393 handoff and queue records.
