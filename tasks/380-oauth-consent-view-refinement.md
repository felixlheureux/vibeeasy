# Task 380 — Clear, Informed OAuth Consent Presentation

**Status:** Complete — 2026-10-10. **Priority:** P0
**Parent:** [369](369-dashboard-view-quality-plan.md). **Depends on:** 370, 379. **Successor:** [381](381-dashboard-recovery-state-refinement.md).

## Task-size gate / goal

One outcome: the existing native OAuth consent page clearly communicates who requests access, what is requested, and where the result goes, in the established visual language. Three coupled milestones in the existing Auth presenter and its tests. This is not a new OAuth flow, scope policy, consent service or marketing page.

## Required context and exact starting map

Read root AGENTS, frontend native Auth/privacy rules, design-system, dashboard-view-design and debugging.md. Inspect `apps/auth/src/presentation.tsx` (`authFrame`, `consentMarkup`), `apps/auth/src/pages.ts`, current consent caller/validation and presentation tests; shared `@vibeeasy/ui/auth-layout`, Card, Button, Alert and the asset generation owner. Read actual `ConsentDescription` pinned types rather than inventing verified-client fields.

At the reviewed baseline, `consentMarkup` renders `clientName`, optional `clientDomain` or a self-registration warning, `redirectHost`, an explicit loopback warning, every supplied scope, and a native POST to `/consent` with hidden `handle` and `decision=approve|deny`. These are independent retained obligations, not optional copy. The enclosing frame accepts only current server-constructed escaped/React-rendered markup; do not broaden that trust boundary.

## Engineering-quality preflight A–G

**A/B:** the current provider/consent handler owns authorization, client facts, scope selection and handle validation. Presentation only arranges supplied data using existing shared primitives. Do not fetch client metadata again, infer reputation from a logo/domain, or create another permission mapping service.

**C:** preserve native POST, hidden handle, exact decision values, Enter behavior, duplicate/expired-handle defenses and existing error path. A presentation change must not preapprove, replay or auto-submit. No new UI state mirrors or hydrated consent application are needed.

**D:** client names and hosts remain escaped text. Self-registration is not verification; a supplied publisher field is not permission to add a Verified badge. Keep destination and loopback warnings visible before the decision. No remote favicon/image/client HTML or third-party request. Never include handles, authorization queries, credentials or callback URLs in screenshots/logs.

**E:** verify pinned native form and React/static-markup behavior; use actual generated CSS under Auth's CSP. Read the existing provider contract only where formatting depends on it. No protocol upgrade or security rule change is justified by visual polish.

**F:** semantic theme/spacing tokens stay shared. No new expiry, timeout, retry, env setting, consent persistence or provider source. Routine colors are not a second Auth palette.

**G:** supplied facts -> presenter -> escaped exact-text assertions; approve/deny -> native POST -> existing handler checks; native/no-script page -> compiled browser proof; visual clarity -> inspected actual states, not only HTML snapshots.

## Locked layout and decisions

Use one clear Authorize access heading and short explanation. Group requester/publisher/destination facts into a legible description list or equivalent semantic text; keep full meaningful values accessible with wrapping. Render requested permissions as a clear list with existing descriptions, not a carousel, truncated chips or an optional closed disclosure. Use a restrained warning treatment for actual unverified/loopback cases rather than making every request look safe or dangerous.

Approve and Deny remain adjacent, plainly labelled, keyboard reachable and visible without relying on hover. Approve may use the semantic primary style; Deny must have sufficient prominence and no deceptive copy. Do not hide Deny behind a menu, preselect a decision, introduce a countdown, or make closing a modal imply approval. The page remains a page, not a new consent modal.

A long requester name, multiple permissions or long host must reflow on mobile with the decision controls still reachable. Critical facts remain ahead of the controls in document order. Avoid repeated nested Cards and marketing art. Preserve all existing permitted scopes and all warnings; nicer wording cannot imply fewer rights than the actual request.

## Implementation milestones

### 1 — Map facts and refine semantic structure

Inventory each supplied fact/warning and its current handler origin, including absent publisher and loopback. Refine only `consentMarkup` and necessary presentation slots to separate title, requester facts, permissions and decision area. Reuse the 379 frame without changing native transport. Keep escape handling and no-private-network behavior.

**Gate:** every prior security fact and decision is present in the new markup; text containing angle brackets, quotes and long Unicode remains text rather than HTML or a navigation target.

### 2 — Retain real decision and failure behavior

Run existing approved, denied, missing/expired/invalid-handle and relevant origin/session tests. Add only a focused presentation regression for a changed disclosure/structure risk; do not duplicate the OAuth protocol suite. Exercise keyboard order and native Enter through both decisions as supported by the current form; no accidental implicit approval from unrelated controls. Preserve canonical error outcomes and no credential reflection.

**Gate:** actual handler semantics and no-JS form use remain unchanged; failure feedback is safe and cannot turn into a success page.

### 3 — Compile, inspect and clean

Regenerate/check Auth assets with the existing commands and inspect actual rendered consent in light/dark where supported, desktop/375px/320px reflow, long values and keyboard focus. Include real unverified and loopback branches with synthetic data. Native pages must not need a dashboard ThemeProvider, extra script or relaxed CSP. Remove temporary logs/fixtures/captures with sensitive values, rerun focused regression on clean source and the required final gate. Update only implemented consent-presentation documentation.

## Scope and verification

Expected: Auth presentation and its focused tests; a shared frame adjustment only where truly necessary and reviewed in the 379 consumers. Excluded: changes to requested scopes, client verification policy, callback validation, OAuth cookies/PKCE, consent handles/expiry, dashboard authorization, customer applications or production deployments.

Use actual current selected Auth presentation/consent tests and native browser fixture. Existing compilation commands are `corepack pnpm --filter @vibeeasy/auth ui:build` and `ui:check`; inspect package scripts for the correct focused runtime selector. Complete affected types/architecture/docs and fresh `corepack pnpm check` once the candidate is ready. Do not run a whole hosted Project/reset journey to review this page. A genuinely deployed-only gap needs a separately recorded narrow authorized check, not a fabricated pass.

## Acceptance criteria

- [x] requester, publisher/unverified status, destination, loopback warning and every permission remain clear and accurate;
- [x] Approve/Deny are equally reachable and preserve exact native decisions/handle validation;
- [x] untrusted text is escaped, critical information is not hidden and no extra network/credential exposure exists;
- [x] compiled native/mobile/keyboard/long-content states were inspected under unchanged CSP;
- [x] existing protocol/security evidence remains with focused new presentation coverage only;
- [x] docs, fresh validation and debugging-residue inventory are accurate.

## Stop and completion report

Stop at informed-consent presentation. No broader authorization or client-management feature.

```text
Implemented presentation owner and retained fact/action map:
Engineering evidence (authority, native lifecycle, trust, token ownership):
Research/pinned behavior checked:
Focused/native/compiled/final checks and unexecuted boundaries:
Actual screen/state review:
Failure/recovery evidence:
Docs impact:
Deviations and independently scoped follow-ups:
Debug residues: removed / intentionally retained with owner / unresolved:
```

## Implementation and acceptance record — 2026-10-10

- Authority/fact map: `pages.ts` validates authorization and selects the existing scope descriptions; pinned provider `describeConsent` supplies requester, optional CIMD hostname, destination and independent loopback fact. `consentMarkup` arranges these as escaped text only. `beginConsent` owns the hidden browser-bound handle; unchanged POST handler owns origin/session/decision/one-use validation. No state, persistence, retry or provider change.
- Presenter: existing bounded frame, labelled description-list facts, visible named permissions section, semantic warning surface only for actual unverified/loopback cases, adjacent 44px native decisions. No second palette or shared-frame change.
- Research: pinned workers-oauth-provider 1.2.1 `ConsentDescription`, packaged consent guidance and current [official consent documentation](https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/consent-page.md) / [changelog](https://github.com/cloudflare/workers-oauth-provider/blob/main/CHANGELOG.md) checked. React 19 static markup and pinned Base UI Button preserve native submitters, demonstrated locally. Supplied domain indicates publisher control, not a new reputation badge.
- Focused proof: presenter/escaping plus existing origin/bounds routing 11/11; real disposable PostgreSQL/workerd consent file 6/6 (public/confidential/CIMD approval, denial, replay, wrong handle/browser, origin, missing transaction, missing identity, invalid redirect/scope and metadata outage). Real native no-JS Auth/PostgreSQL browser file 2/2; existing Deny branch now uses Enter, Approve uses click.
- Initial diagnostic failures: restricted sandbox prevented loopback listeners/Docker access; same commands passed with authorized local runtime access. First presenter test assumed JSX attribute order; actual React/Base UI serialization disproved it, and assertions now check semantic attributes independently. No production correction or clock change.
- Compiled review: native no-script states at 1440/375/320/640px, light and class-driven dark, publisher/unverified/loopback and long escaped Unicode/name/host values, all seven supplied permissions. Real generated CSS and unchanged CSP; no external/private request. DOM facts, Tab order and both click/Enter decisions checked. Initial screenshot captured an in-flight theme transition; settled-token observation now precedes capture. Representative actual screens inspected for hierarchy, warning visibility, wrapping and reachable adjacent controls.
- Final gate checkpoint: question is whether the cleaned presentation/test/docs candidate passes all required deterministic owners freshly. Focused protocol and browser evidence is green; those cannot establish unrelated owner/type/build/static compatibility. Target local checkout; `corepack pnpm check --force`, ordinary deterministic lanes only, no deployment/cloud/reset. Own disposable local containers/listeners/browsers through existing teardown; capture only bounded safe logs in `/tmp` and remove task-owned synthetic captures after review.
- Docs impact: design-system, dashboard-view-design, README implementation status and testing browser-proof description. Frontend transport/state, architecture and operational configuration contracts are unchanged.
- First full gate preserved: 15 successful / 22 admitted, zero cached, stopped at dashboard tooling TS2379. The new unverified fixture explicitly supplied `clientDomain: undefined`, contrary to repository `exactOptionalPropertyTypes` and pinned optional-string type. Omit that field and type the fixture facts from the actual presenter input; likewise omit the unit fixture field. Rendering inputs/branches are equivalent. Focused Auth/tooling type checks and presenter regressions precede a new fresh full gate; no timeout/provider/product change.
- Final fresh `corepack pnpm check --force`: 32/32 successful, zero cached, 3m16s; Auth generated-assets check, all types/builds, deterministic tests and static architecture/docs/format/config gates passed. Clean focused 11/11 passed after scratch cleanup and fixture correction. Final record-only docs checks passed separately. No hosted rollout/provider installation claim; no cloud Project journey required for this presenter-only task.
- Debug residues: removed task-owned synthetic captures and temporary presenter bundles; existing `finally` teardown closed browser contexts/listeners and disposable PostgreSQL/workerd fixtures. Removed temporary gate logs after preserving bounded failure/correction/pass evidence here. No debug overrides, probes, clock changes, provider resources or unresolved cleanup. No independent follow-up or scope deviation. Next executable: 381.
