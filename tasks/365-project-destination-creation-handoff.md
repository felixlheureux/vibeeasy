# Task 365 — Land Confirmed Creation in the Project, Not a Receipt Interstitial

**Status:** Queued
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

- [ ] confirmed creation lands directly in its canonical Project with concise confirmation/current useful handoff;
- [ ] navigation failure, back/refresh and legacy bookmarks never repeat create or manufacture success;
- [ ] optional idea crosses only the scoped memory boundary, survives legitimate same-session interaction and clears safely;
- [ ] unknown outcome and account/cancellation fencing retain their actual existing semantics;
- [ ] real local journey, privacy/StrictMode/lifecycle and no-extra-effect tests pass;
- [ ] obsolete interstitial code, documentation, focused/final validation and residues are reconciled.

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
