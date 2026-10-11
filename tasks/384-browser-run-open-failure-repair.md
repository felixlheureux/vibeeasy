# Task 384 — Repair the Confirmed Browser Run Open Failure

**Status:** Queued — 2026-10-11
**Priority:** P0 — blocked interactive verification for live coding agents.
**Depends on:** [383 — hosted Browser Run positive proof](383-hosted-browser-open-positive-proof.md) establishes a runnable success case or preserved first failing boundary.
**Successor:** [385 — browser failure semantics](385-browser-open-failure-semantics.md).

## Task-size gate — before implementation

[x] One intended product outcome: a reachable, already-ready Project preview can be opened and inspected through hosted Browser Run.
[x] One provider/session lifecycle boundary, not preview-routing redesign.
[x] Up to three milestones (diagnose, narrowly correct, verify) and one browser-open failure/reconciliation model.
[ ] Re-check size **after** the first failing phase is identified. If multiple independently failing provider/route/lease mechanisms exist, split concrete fixes before coding.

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

- [ ] Real provider evidence identifies the failing acquisition/connection/navigation/observer/lifecycle boundary and falsifies rejected hypotheses.
- [ ] One measured, causal change repairs that boundary without loosening Project/host/cookie/session/lease security.
- [ ] Focused failure/cleanup regressions and unchanged positive hosted Browser Run acceptance pass for the final deployed revision.
- [ ] No leak/unknown-session overwrite, blind retry, timeout increase, provider token/HTML logging, or suppressed existing assertion.
- [ ] Cleanup, private diagnostics, actual command results and debug-residue state recorded.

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
