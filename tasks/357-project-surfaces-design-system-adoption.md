# Task 357 — Coherent Presentation Across Existing Project Surfaces

**Status:** Complete — 2026-10-09
**Priority:** P0
**Parent:** [352](352-vibeeasy-design-system-plan.md).
**Depends on:** 353–356 and completed 299–302 behavior.
**Successor:** [358](358-guide-and-account-design-system-adoption.md).

## Task-size gate / goal

One presentation-adoption outcome: existing Project pages use consistent content width, headings, panels, actions and state treatment without changing their business workflows. Two milestones, no feature additions or server changes. Keep the diff to a few recurring layout patterns and mechanical consumer adoption. If actual changes require separate creation logic, preview lifecycle or deployment redesign, stop and split that independent work; this task does not authorize it.

## Required context and exact starting map

Read design-system, frontend state/preview/Form rules, debugging policy and the final 302 behavior evidence. Inspect actual current route-to-feature composition:

```text
apps/control-panel/src/routes/index and _dashboard index route (use current filenames)
apps/control-panel/src/routes/_dashboard.projects.$projectId.tsx
apps/control-panel/src/routes/_dashboard.projects.$projectId.index.tsx
apps/control-panel/src/routes/_dashboard.projects.$projectId.app.tsx
apps/control-panel/src/routes/_dashboard.projects.$projectId.settings.tsx
apps/control-panel/src/routes/       # existing Deployments/detail and post-302 New Project route
apps/control-panel/src/features/projects/components/
apps/control-panel/src/features/deployments/ (or the current feature owner traced from routes)
apps/control-panel/src/components/shell/
```

Paths introduced by 299–302 must be read after they land; do not invent a new creation page because an older route is absent. Existing feature API/query/schema/state modules are inspection inputs and normally unchanged. No template/customer source work.

## Engineering-quality gate

**A/B:** routes compose existing features and semantic shared primitives. Reuse actual existing page/state components before extracting new ones. A shared PageHeader/PageContent/Section pattern is justified only by two real matching consumers; keep it dashboard-local if no Auth consumer needs it. No generic polymorphic layout or schema-driven page renderer.

**C:** Query/Router/Form own current data/search/tab/submission state. Do not copy them to component state or alter component keys for styling. Pending/unknown mutations remain inspect-first; background reads retain content/focus; iframe content identity survives shell/theme/layout changes.

**D:** headings/rows render authorized public data only; labels and badge colors do not establish readiness or permission. Preserve private preview capability lifetime, iframe attributes/CSP, no-wake policy, confirmed Live target and safe server errors. No debug props expose provider IDs or raw logs.

**E:** verify pinned React child/key/state preservation and Router composition only where an extraction changes element ownership. Use current `cva`/`cn` and static Tailwind classes. Don't install TanStack Table/Virtual to restyle a bounded semantic table.

**F:** layout tokens/variants belong to UI/shell owners, not new settings. No changed page size, polling, retry, runtime timeout or Form validation bounds. Width classes are contextual layout; don't ban them or create a wrapper solely because two divs share `max-w-*`.

**G:** consistent pattern -> actual two consumers; preserved data/flows -> existing feature tests and request assertions; live preview -> frame identity/no extra calls; form -> invalid/no request and single valid submit after visual adaptation. Mocks establish presentation/failure fixtures, not backend capability truth.

## Locked page contracts

| Surface | Presentation change allowed | Behavior that must remain |
| --- | --- | --- |
| Projects collection | One clear heading/action row, responsive toolbar, semantic table and inline state blocks | Server order, Router search/archive filters, current cursor/load count, no fake totals/sorting/row controls; true empty/no-match/error distinct |
| New Project/handoff from 302 | Apply shared headings/fields/section widths/action hierarchy | Same catalog-driven choices, capability rules, steps, schemas, Form lifetime, duplicate prevention and unknown-outcome recovery; no new wizard step or autosubmit |
| Project Overview/full-size | Wide workspace canvas with concise identity and local subsection/version navigation | Working/Private and Live/Public URL state, exact readiness, same iframe/HMR, no new ensure/capability request, current release alone provides public URL |
| Deployments/detail | Clear current-versus-next hierarchy and consistent real rows/step presentation, fewer nested panels | Exact canonical six-step/state mapping, actual timestamps/history/cursors, no new Deploy/retry/cancel or guessed progress |
| Project Database settings | Shared setting-row/panel rhythm | Current enable-only capability contract and independent authorization; no fake disable or App-user controls |

This is not permission to rebuild each page. Prefer a small common width/heading recipe plus existing tables/controls. No card grid replacing the real Projects table. No metrics or decorative cards. Preserve all content/actions introduced by 302, not the earlier AI-first-only Guide flow.

## Scope / open choices

Expected to change: existing Project-related route/presentation wrappers and a small number of repeated presentation owners. May change: one dashboard-local shared pattern and its focused tests, CSS source inclusion if a new real module needs it. Do not change API/query/policy signatures, routes/search schema, mutations, backend, customer iframe source or deployment behavior.

List exact expected files after inspection. If more than about 8–10 core files need substantive independent redesign rather than mechanical adoption, split into a small collection/creation or workspace follow-up before implementation. No acceptance checklist may be satisfied by deleting its original behavior test.

## Milestone 1 — Inventory current states and adopt minimal shared layout

Capture actual route/state matrix from 302 and current feature tests. Identify duplicate substantial heading/panel/empty-state recipes and choose nearest owners. Establish one intentional width/padding owner per page role: wide collection/workspace, bounded creation/settings. Use semantic h1/h2 order, stable action alignment and responsive wrapping; don't put headings inside a generic div solely for styling.

Apply only recurring presentation changes through existing components/static variants. Keep explicit JSX where structures differ. Use named slots/children rather than a large object describing the whole product page. Preserve native Link/Button semantics and forward relevant DOM/ARIA props.

**Validate:** selected collection/creation tests still see the same requests and states; layout changes don't reset an in-progress form or its safe errors. Empty/filtered/failed reads cannot become one generic empty screen.

## Milestone 2 — Adopt workspace states and review real interactions

Apply the same hierarchy/surface language to overview, full-size and deployment views without changing their observers/lifecycle. Show unknown, updating, failed and empty states truthfully with retained inline recovery and status labels. Avoid both nested Cards and excessive global whitespace. Long Project names/IDs and release rows wrap or use the existing labelled keyboard-scrollable fallback rather than clipping.

Review actual pages light/dark at desktop/mobile and relevant zoom; extend local reference only with presentation components now genuinely shared. Verify no iframe remount or extra query/capability call from appearance/width changes, no scope leakage on account/Project transitions, and no wrong live URL replacing an active app while a next release is pending. Update implementation docs and remove dead recipes/temporary CSS. Run focused regression after cleanup, then final affected/full validation.

## Failure / recovery cases

Presentation abstraction collapses empty/error/unknown -> restore explicit feature meaning. Width double-padding constrains preview -> fix single layout owner. Mobile toolbar hides field/errors/actions -> reflow, not unsupported shortcut buttons. Pending Form or iframe remount -> fix key/element ownership, no persisted private state workaround. Reused status visual infers data -> keep mapping in feature. No additional API call is justified by rendering a placeholder or selected nav state.

## Verification ladder

Run named existing Project/creation/deployment tests for affected states before broad commands. Completion scopes:

```bash
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm docs:check
corepack pnpm check:architecture
corepack pnpm check
```

Use actual local compiled-browser fixture for form/navigation/iframe presentation, preserving backend-backed proof from 302 where effective inputs are unchanged. No hosted provisioning, physical resets or complete cloud loop for layout edits; record any genuinely uncovered boundary for359 rather than invent a pass.

## Documentation impact

Update frontend current UI/width sections and design-system pattern inventory with real component names/consumers. Do not duplicate API/Query/Form contracts in a design document or rewrite completed302 evidence. Record the actual selection/behaviors preserved, screenshots using synthetic data only, and local reference additions.

## Acceptance criteria

- [x] current Project/creation/workspace surfaces share coherent semantic width/hierarchy/state patterns with genuine reuse;
- [x] all 302 choices/actions/Form semantics and existing collection/deployment contracts remain;
- [x] error/unknown/loading/refresh/empty states stay distinct and accessible;
- [x] preview/capability/confirmed-Live and account/Project isolation remain with no styling-induced requests/remounts;
- [x] mobile/long-content/zoom and real representative flows are reviewed without introducing product features;
- [x] focused/build/fresh gates, current documentation and debug-residue cleanup are complete.

## Stop / non-goals

Stop at presentation adoption. No new table engine, page schema, business view-model framework, creation redesign, auth/preview API change or customer-template theming.

## Completion report

```text
Implemented patterns and real consumers:
Engineering evidence (ownership, state identity, static variants, retained boundaries):
Research/pins:
Old/new presentation versus unchanged behavior map:
Tests and actual screen/state review:
Failure/cleanup evidence:
Docs impact:
Deviations / split follow-ups:
Debug residues removed / retained with owner / unresolved:
```


## Execution notes — 2026-10-09

Authoritative path: existing Router routes → feature presenters → unchanged
Query/Form/API owners. State authority: Router search/tab, Query server results,
Form editable values and current mutation admission remain intact. No new
mutation/atomic operation, retry rule, unknown-outcome model, data bound, provider
behavior or cleanup resource is introduced. All public DTOs remain untrusted;
heading text is React-rendered. No source/customer application edits.

Inventory before adoption: `/` distinguishes initial loading, retained rows while
refreshing, true account emptiness, search-empty, active-only empty and error;
`/projects/new` retains catalog loading/error/empty, three steps, safe field/server
errors, inspect-only uncertain creation and identity-only refreshed handoff;
selected Project owns identity/access/refresh and contextual navigation;
Overview/full-size Working retain readiness/private capability/frame identity;
Live retains confirmed current URL versus desired/latest; deployment views retain
current/desired/history/unknown/failure and six ordered steps; Database remains
enable-only with independent admission/inspection.

Expected files after inspection: one dashboard-local presentation module;
collection and selected route gutters; creation/handoff width; Database,
Working/Live and production/history/detail mechanical header/panel adoption.
No independent redesign: ten consumers retain their explicit compositions.
Existing shared primitives, semantic tokens, cva and cn are reused. Local
reference grows only with the genuinely shared header and empty-panel pattern.
Docs impact: design-system.md + control-panel-frontend.md + testing.md.

Research: lockfile React 19.3.0, Tailwind 4.3.3, CVA 0.7.1 and existing narrow CSS
source registration inspected. Official React state-position/key guidance
(https://react.dev/learn/preserving-and-resetting-state) and Tailwind literal
source detection (https://tailwindcss.com/docs/detecting-classes-in-source-files)
reviewed. Header extraction encloses only presentation; Form/preview owners and
keys stay in their original feature positions. No dependency upgrade or material
Router/provider behavior change.

Focused pre-gate proof: five existing Project/Overview/Database/creation/deployment
files, 101 tests passed. Existing Base UI nativeButton-on-Link development warnings
remain outside this mechanical adoption; no assertions or semantics were removed.
Typecheck and normal dashboard build passed. Initial browser startup failed
before listening with sandbox EPERM on 127.0.0.1:5174; rerun uses approved loopback
execution, no timeout or product change. Owned listeners/browser close in finally.

Costly acceptance question: does the clean candidate preserve all deterministic
owners and actual compiled presentation after shared adoption? Focused UI proof
cannot establish emitted CSS, browser lifecycle/reflow, or repository-wide
contracts. Target: existing loopback compiled-browser fixture, then required fresh
root `corepack pnpm check --force`; no hosted provider work, DB reset or deployment.
Cleanup: existing finally/fixture teardown; remove owned synthetic screenshots
and /tmp task logs after bounded failure/evidence notes are recorded.


## Completion report

Implemented patterns and real consumers: dashboard-local `SectionHeader`,
`contentVariants` and `panelVariants`, mechanically adopted by ten Project
presentation owners. Collection creation action moves alongside its heading;
creation/catalog/handoff use one form width; database/production/detail share
restrained panel padding; Working/Live and full-size stay wide and flat. Existing
shared Button/Field/StatusBadge/Table/Alert and shell canvas remain authoritative.
No new palette, setting, service or generic renderer.

Engineering evidence: original Query/Form/Router state modules, API signatures,
preview owners/keys/attributes and production mappings are unchanged. Static cva
variants compile through existing narrow CSS sources. Heading slots preserve
native levels and focus refs. Native header props/ref forward to the header;
responsive action wrapping uses a useful heading basis instead of squeezing
mobile titles beside refresh controls.

Old/new versus unchanged behavior: repeated one-off gutters and heading/action
rows now reuse the named presentation owner; enabled-only database controls,
three-step catalog choices and transient idea, inspect-first creation/database
outcomes, server-ordered cursor tables, six-step detail, private readiness and
confirmed current Live URL all retain the original business branches. No added
ensure, polling, retry, capability admission, mutation or URL-state change.

Tests and screen/state review:
- Five named focused files passed again after screenshot-probe cleanup: 101/101.
- Full control-panel suite: 14 files, 201/201 tests.
- Control-panel typecheck and normal build passed, including fresh full-gate reruns.
- `docs:check`, `check:architecture` and diff whitespace audit passed.
- Clean `test:design-system` passed: compiled dashboard/reference/Auth exclusion,
  shell keyboard/iframe/Form/account lifetime under actual asset CSP, and Project
  collection/settings/history/detail/Live/creation/handoff at 1440/375/320/640px
  light/dark. Keyboard table focus, all six steps, invalid/no-write and one valid
  Enter write, Form values across resize/theme, failed versus filtered/active-only
  empty reads and current Live through running/failed updates passed.
- Inspected four synthetic screenshots: desktop Database/Live, mobile dark detail
  and creation. Detail title/action squeezing prompted the shared header basis
  correction; clean browser proof verified resulting reflow. No real user data.
- Required fresh `corepack pnpm check --force`: 32/32 successful, zero cached,
  1,850 tests passed, 3m11.743s. No hosted/provider acceptance was needed for this
  presentation-only scope; unchanged Task-302 proof is preserved, not claimed fresh.

Failure/cleanup evidence: first loopback attempt failed before startup with sandbox
EPERM, approved local execution passed without product/timeouts changes. No
meaningful test failures or speculative product corrections. Existing Base UI
Link/nativeButton warnings and bundle-size warnings were retained rather than
suppressed. No acceptance was removed or weakened.

Docs impact: updated design-system.md pattern inventory, control-panel-frontend.md
current width/presentation ownership and testing.md explicit browser evidence.
Queue advances to Task 358. No independent follow-up/scope split was needed;
Guide/Account and integrated acceptance remain 358/359.

Debug residues: removed screenshot probes, four owned screenshots and task scratch
logs after recording bounded evidence. Browser/listeners close through existing
finally teardown; no listener remained on owned port 5174. Test fixtures use their
existing teardown. Normal generated build/cache outputs remain. No unresolved
owned resources. Concurrent `tasks/_notes.md` human notes preserved unchanged and
excluded from this task's implementation.
