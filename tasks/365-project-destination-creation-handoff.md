# Task 365 — Land Confirmed Creation in the Project, Not a Receipt Interstitial

**Status:** Complete — 2026-10-09
**Priority:** P0
**Parent:** [360](360-first-project-experience-plan.md).
**Depends on:** 363–364 and the current scoped Project routing/query contract.
**Successor:** [366](366-concise-project-agent-setup.md).

## Task-size gate / goal

One end-to-end navigation/lifetime outcome: confirmed creation opens the canonical Project with useful safe transient handoff and no extra Open Project step. Three coupled milestones across creation result, route-aware memory lifetime and Project destination. No durable onboarding record, backend idea field or replacement create API.

## Required context / starting map

Read experience section 5, frontend account/Query/Form/Router rules and debugging. Inspect:

```text
apps/control-panel/src/features/project-creation/new-project-page.tsx
apps/control-panel/src/features/project-creation/project-handoff.tsx
apps/control-panel/src/features/project-creation/new-project-page.test.tsx
apps/control-panel/src/features/getting-started/project-prompt.ts
apps/control-panel/src/routes/_dashboard.projects.new.tsx
apps/control-panel/src/routes/_dashboard.projects.$projectId.index.tsx
apps/control-panel/src/app/dashboard-layout.tsx
apps/control-panel/src/features/auth/components/session-view.tsx
apps/control-panel/src/lib/query/keys.ts and actual scope provider
```

Baseline successful creation caches the returned Project, stores local idea/starter, then replaces with `/projects/new?project_id=...`. `ProjectHandoff` is a separate receipt and `RefreshedProjectHandoff` performs an authorized read. Preserve the legitimate query/privacy/recovery semantics while removing the extra page. Current code after 364 may have extracted these owners; follow imports, not stale filename assumptions.

## Engineering-quality gate

**A/B:** the existing create mutation/server result is success authority. Router owns destination, the existing scoped Project Query owns product data. Use current account-scoped React lifetime for a small transient handoff; no new backend, persisted Zustand store or auth session field.

**C:** separate successful mutation from later navigation failure. Once creation is known committed, never return to a create-retry state because rendering/routing failed. Late old-account callbacks cannot seed destination data. Repeated renders/StrictMode/route resolution cannot destructively consume the handoff twice or repeat creation. Uncertain mutations remain inspect-first.

**D:** optional idea is private user text. It must not enter query parameters, URL hash, Router history state, Query/mutation cache/variables, browser storage, logs, telemetry or source files. Carry it only in memory bound to verified account scope plus canonical returned Project ID. Render escaped text; don't infer instructions/authority from its content. A URL's ID is not a creation receipt or authorization.

**E:** verify pinned Router navigation promise/error and state semantics plus React provider mount boundaries. Do not assume history state is memory-only: it is explicitly forbidden for idea/secret-like free text here. Use current supported route/parse APIs, not custom history manipulation.

**F:** at most one current transient handoff record, no TTL/background polling/cleanup service or new configurable limits. Reuse current idea bound and scoped lifetime. No timeout/retry/CI changes.

**G:** actual create -> one request then Project URL; navigation failure -> known-Project recovery; idea -> memory-only prompt and negative privacy inspection; refresh/old bookmark -> authorized read/no replay; account switch -> teardown. Tests must exercise behavior, not a source grep alone.

## Locked transition and lifetime

On confirmed create: verify current scope, store returned product data only in its existing Query key, invalidate Project lists, publish the small transient handoff, navigate with replacement to `/projects/<id>` using typed Router params. The Project destination owns a concise nonblocking Project created acknowledgement and safe handoff content; no duplicate metadata receipt or mandatory Open Project click.

Keep the idea available in that Project's setup/prompt during the contiguous same-Project handoff session. Do not remove it merely because a child renders, theme changes, the guide collapses or the route is revalidated. Clear on account/logout teardown, leaving the Project for another Project/nonrelated destination, explicitly ending the handoff session, or document reload. Define lifecycle in one owner; no timer needed. Existing same-Project tabs may retain it if their parent scope stays mounted. It is not necessary to persist the idea or guarantee recovery after refresh.

A small provider under verified identity and above creation/Project siblings can hold the record when no existing ephemeral owner fits. It must expose narrow typed set/read/clear operations, not a general message bus. Do not store the entire Form/mutation state or real credentials there. A setup component may read it idempotently; no destructive read in render/effects that fails under StrictMode.

Legacy `/projects/new?project_id=` entries validate the canonical ID and use an authorized read before a safe redirect/error. A bookmark does not trigger creation, restore idea or display an invented success notice. Refresh of the Project works from durable identity alone. A not-found/forbidden or malformed old ID shows current safe failure; it must not fall back into creating another Project.

If confirmed creation's navigation fails, show a direct typed link to that known Project and a recoverable route error; never retry create. If create outcome is unknown, retain the existing inspection-only flow. An inspected matching name may be opened with honest existing-Project wording, not labelled newly created or automatically populated with another operation's idea.

## Scope / choices

Expected: creation success/legacy handoff route, small scoped transient owner, Project overview handoff host and focused tests. Reuse actual existing ephemeral infrastructure if it meets all privacy/lifetime rules. No new external state library. Keep full agent instructions in the existing handoff presentation until 366 supplies the compact replacement, so this task can remain a coherent independently usable change. Do not wait for 366 to make the destination understandable.

No feature eligibility, provider connection, MCP mutation, automatic ensure, session-cookie or backend/DB changes. Any need for durable idea storage is a new product requirement, not an implementation shortcut.

## Milestone 1 — Scope handoff across one navigation

Map current provider/route lifetimes and identify the nearest verified-account owner spanning source and destination. Implement the smallest memory-only record with exact account/Project binding and explicit cleanup. Reuse canonical types; store no duplicate Project object when the Query cache already owns it.

**Validate:** same-Project rerender/theme/StrictMode reads preserve it; unrelated Project/account/exit clears it; no Query, history, URL, browser storage or mutation payload contains synthetic private idea text.

## Milestone 2 — Navigate on known success and retain safe recovery

Replace success navigation with canonical Project destination and compose brief acknowledgement/current handoff there. Keep existing cache/invalidation/cancellation checks. Separate post-commit navigation errors from mutation errors. Retain unknown/inspection behavior and migrate old handoff URL handling through authorized read.

**Validate:** exactly one create request, immediate Project URL/no Open Project interstitial; Back/refresh/legacy URL never repeats creation; a fabricated ID never yields creation success; navigation failure recovers to the actual returned ID.

## Milestone 3 — Browser/privacy and transition proof

Run real local creation-to-Project, refresh/deep link and back/forward proof through existing backend-backed fixtures. Exercise delayed old-account success and cancelled navigation using narrow owned seams. Verify keyboard focus reaches the meaningful Project heading/confirmation without modal traps, screen readers receive a concise success announcement, and no auto-copy/open-provider or compute request appears.

Remove the obsolete standalone receipt rendering and unused state/imports only after equivalent destination behavior exists. Retain compatibility for old URLs without a second long-lived product route implementation. Update current frontend/experience docs and cleanup scratch traces/temporary storage before final focused and complete checks.

## Failures / verification

Mutation succeeded, route failed -> link to known Project; no duplicate create. Mutation unknown -> inspect only, no fabricated destination. Account changed -> discard handoff/cache write and let current guard own navigation. Refresh -> identity-only prompt, optional idea absent and not treated as error. Clipboard failure is not creation failure and remains handled in existing CopyBlock/366.

Use actual selected creation, route and scope tests first. Completion scopes:

```bash
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm docs:check
corepack pnpm check:architecture
corepack pnpm check
```

Real local browser/BFF creation is required; it is PostgreSQL-only creation and must not provision a Sandbox. No full cloud recovery, deployment or account reset. Preserve debug-residue and final-candidate freshness rules.

## Acceptance criteria

- [x] confirmed creation lands directly in its canonical Project with concise confirmation/current useful handoff;
- [x] navigation failure, back/refresh and legacy bookmarks never repeat create or manufacture success;
- [x] optional idea crosses only the scoped memory boundary, survives legitimate same-session interaction and clears safely;
- [x] unknown outcome and account/cancellation fencing retain their actual existing semantics;
- [x] real local journey, privacy/StrictMode/lifecycle and no-extra-effect tests pass;
- [x] obsolete interstitial code, documentation, focused/final validation and residues are reconciled.

## Stop / completion report

Stop at destination/lifetime correctness. Do not implement a connection detector or new agent guide here.

```text
Success and legacy-route mapping:
Transient owner / lifetime / privacy boundaries:
Unknown and post-commit navigation failure behavior:
Actual browser/backend and negative scope tests:
No duplicate create / provider effects / storage leakage:
Docs and final gates:
Debug residues removed / retained with owner / unresolved:
```

## Implementation notes — 2026-10-09

Authoritative path: existing dashboard create mutation → scoped Project Query →
typed Project route. PostgreSQL remains product truth; no provider/backend change.
The SessionView account boundary spans sibling routes; an account-keyed provider
holds one Project ID/idea record only in React memory. Account teardown, unrelated
navigation and explicit clear end it; same-Project tabs and rerenders preserve it.
Docs impact: control-panel-frontend.md + first-project-experience.md + design-system.md + testing.md.

Research: current official TanStack navigation docs and React state identity docs
checked against installed Router 1.170.41 source/types. `state` is history API state,
so private text cannot use it. Navigation returns a commit Promise; a resolved
Promise alone is insufficient to establish destination when blocked. Mutation
success is recorded first, and routing failure has a known-Project link.
https://tanstack.com/router/latest/docs/framework/react/guide/navigation/
https://react.dev/learn/preserving-and-resetting-state

Focused diagnosis: first typecheck found DTO ID is an unbranded string; publish now
uses canonical asProjectId. First unchanged component run correctly exposed old
interstitial assertions and missing destination workspace observation fixtures.
Update those to prove the new URL/announcement and honest read-only cold state.
No timeout/runner changes or provider effects.

Before acceptance builds/browser/full gate: focused lifecycle and negative tests
now cover committed/cancelled/rejected navigation, StrictMode, refresh, authorized
legacy selectors, malformed/forbidden bookmarks and delayed account replacement.
Question: do compiled UI focus/privacy and actual BFF/PostgreSQL creation retain
these invariants, and do all deterministic owners still pass? Component tests
cannot establish browser history/clipboard or real DB admission. Scope: existing
local smoke `--creation-destination`, normal dashboard build and one fresh full
gate after clean candidate. No cloud/provider journey or deploy; local owned
admitted identities/Workspace/Project cleanup uses the fixture's exact IDs.
Local dev processes are owned by this run and stopped afterwards; scratch logs
and synthetic screenshots are reviewed then removed. PostgreSQL is pre-existing
and remains running. No reset or external resource is needed.

Focused results: all 28 destination tests passed after replacing early-history
cleanup with committed route matches. Pinned Router source showed its default
matchRoute can observe the prior resolved location while history already changes;
that mismatch cleared the record and focused main too early. Both lifetime and
navigation focus now observe committed matches. Real-local creation/browser proof
passed and exact fixture teardown completed. Reviewed the synthetic 320px capture:
one Project identity, concise acknowledgement, escaped private prompt and reachable
copy/Guide, no overflow. Full prompt/resting workspace remain deliberately present
until 366–367 own concise setup/stage-specific composition.

The first full UI owner run found three stale broad preview assertions: a page-wide
Copy/Share prohibition now included the legitimate assistant prompt, and Guide
selection became ambiguous. The security invariant belongs to Working/preview;
assertions now scope to that real region and the global navigation respectively.
Raw signed capability exclusion, automatic capability counts and cancellation
assertions are retained. No preview code, timeout or provider behavior changed.

Clean-candidate focused acceptance: control-panel owner passed 230/230 tests,
typecheck/build and dedicated docs/architecture/Biome checks passed. Final real
local BFF/PostgreSQL creation journey passed again with exact fixture teardown;
retained HTTP-fixture Chromium UI matrix passed all four starters × desktop/375px/
320px × light/dark. Both browser processes closed normally. Query/mutation cache,
Router history, request payload and browser storage exclude synthetic private text;
no create replay or compute mutation occurred. Account/other-Project replacement
regressions also passed. Unchanged bundler chunk-size/binding warnings remain.

Before fresh full gate: all changed behavioral owners are green, browser fixtures
have settled and local services will be stopped. The question is repository-wide
regression on this final candidate; cheaper focused checks cannot establish all
required deterministic owners. Execute `corepack pnpm check --force --summarize`
once, no provider/cloud acceptance or deployment. Debug probes/bypasses were never
added; owned scratch captures/logs are removed after preserving the above bounded
first-failure record. Normal ignored build/Turbo/Wrangler outputs are workflow-owned.

Final acceptance: fresh `corepack pnpm check --force --summarize` passed 32/32
tasks, zero cached, in 3m5.713s (1,890 tests including control-panel 230/230).
The post-cleanup focused pair passed 68/68. All task-required local test, type,
build, docs and architecture scopes passed; no failed/skipped required gate remains.
No cloud suite/deployment/reset was required or run.

Success/legacy mapping: committed create → canonical typed Project replacement;
legacy canonical selector → authorized Query → replacement or safe error, without
receipt/idea/create replay. Unknown create remains inspection-only. Rejected or
cancelled navigation after known commit offers the actual Project link.
Transient ownership: one account-keyed React record, canonical Project ID plus
private idea only; committed match lifetime, idempotent reads, no duplicate product
metadata. Same-Project interaction survives; unrelated/account/logout/reload ends
it. Existing Query, Form, clipboard and preview semantics are preserved.
Docs impact: updated frontend, first-Project experience, design-system and testing
for direct destination, private lifetime, committed focus and local proof.
Research: official Router navigation/React state identity and pinned Router
1.170.41 source/types verified; history state never carries private text.
Debug residues: removed all owned scratch logs/captures and the exact local launcher
log directory after redacted findings above. Owned browsers/fixtures/dev services
settled and closed; pre-existing PostgreSQL remains running. Normal ignored build
outputs, Turbo run summaries and default Wrangler logs are intentionally retained
as workflow-owned outputs. No probes, bypasses, configuration overrides or
unresolved owned resources remain. Worktree/diff audit contains only intentional
product/test/docs changes.

Next executable: **366**.
