# Task 367 — Stage-Appropriate First-Use and Returning Project Workspace

**Status:** Queued
**Priority:** P0
**Parent:** [360](360-first-project-experience-plan.md).
**Depends on:** 362's truthful first-development contract, 365's destination and 366's setup panel.
**Successor:** [368](368-first-project-experience-acceptance.md).

## Task-size gate / goal

One workspace-composition outcome: a not-started Project has an inviting actionable setup canvas, while used/sleeping/unknown Projects keep appropriate workspace/recovery behavior. Three coupled milestones around Overview/Working presentation and current query/iframe ownership. No new runtime state machine, provider connection model or general dashboard redesign.

## Required context and starting map

Read experience sections 6–8, current frontend preview/Query/Router/account rules, design-system and debugging. Inspect post-359:

```text
apps/control-panel/src/routes/_dashboard.projects.$projectId.index.tsx
apps/control-panel/src/routes/_dashboard.projects.$projectId.tsx
apps/control-panel/src/routes/_dashboard.projects.$projectId.app.tsx
apps/control-panel/src/features/projects/components/project-selection.tsx
apps/control-panel/src/features/projects/components/working-app.tsx
apps/control-panel/src/features/projects/components/preview-open.tsx
apps/control-panel/src/features/projects/readiness.ts; queries.ts
apps/control-panel/src/features/projects/overview.test.tsx; readiness.ts (current pure readiness owner)
apps/control-panel/src/features/deployments/components/live-app.tsx
366's real setup panel and 365's transient handoff host
```

Trace actual scoped Project data used by the parent route. The new `development_state` or proven equivalent from 362 is history; the existing workspace status/preview availability remains runtime truth. Do not merge them into a new invented server status. Existing frame lifetime and no-wake logic must survive presentation changes.

361 confirmed `ProjectSelection` owns the authorized Project query above `Outlet`; no first-development field currently exists. Reuse/expose that observation for overview composition. Rendered fresh/cold currently repeats Your app, Working/Private tabs and Working/Private heading before a 320px-minimum resting canvas. The ready synthetic iframe retained input through resize; preserve its existing owner and key rather than moving it under conditional help markup. Long names wrap safely but amplify vertical repetition at 320px. A hypothetical used-cold fixture is unclassifiable today, not evidence that cold means never used.

## Engineering-quality gate

**A/B:** compose the existing Project query, history projection, setup and Working/Live components. The feature owns stage decisions, not a shared primitive or new global store. Preserve current Route search for Working/Live and all descendant authorization.

**C:** history is monotonic, runtime readiness transient, disclosure local. Never infer not_started from resting/no preview/old timestamp. Query focus/reconnect/manual refresh uses current policy; no background polling solely to detect an agent. Late old-scope data cannot change another Project. Theme/resize/guide expansion cannot remount an existing iframe or reset private forms.

**D:** the dashboard must not ensure/start compute or acquire capability just to show setup. Only current authorized ready preview rules may admit a frame. No generated-app theme injection, token exposure or provider ID in tutorial text. A user dismissing help does not write history or verify a connection.

**E:** verify React key/element identity and Router render behavior at the actual post-359 boundaries. Use current Query options/cancellation rather than mirrored local server state. No runtime/SDK upgrade or timeout/polling change.

**F:** use shared theme/surface/spacing and existing query lifetimes. No new onboarding TTL, feature flag, persistent dismissal or checkpoint count. Temporary transition wording is presentation, not a progress-percentage model.

**G:** state matrix -> actual overview render; history/runtime independence -> used-cold and unknown cases; loaded frame -> identity/no extra requests; active guide -> focus retained during a history change; safe query -> account and navigation race tests.

## Locked state matrix

| Authorized Project observation | Overview behavior |
| --- | --- |
| Project/history still loading | Stable purposeful loading; no misleading first-use claim or empty-frame error |
| Project read/contract/permission failure | Current safe error/denial with recovery; never assume fresh |
| `not_started`, no ready frame | Setup canvas is primary: Start building with your agent, concise real panel, Project exists acknowledgement only when 365 has a real transient receipt |
| `started`, resting/stopped | Ordinary Working resting/recovery experience with Continue in your agent/reconnect help; never repeat Create your first Project |
| `started`, starting/connecting | Existing canonical status/startup presentation and query cadence; no fabricated percentage or confirmed success |
| `started`, ready | Existing Working app/iframe primary; compact optional setup/reconnect access |
| `unknown` or supported older response missing history | Ordinary workspace plus neutral optional Set up your agent help; no assertion that the Project was never used |
| Explicit Live/deployment/settings/full-size route | Preserve requested destination; no onboarding redirect or mandatory modal |

A contradictory or delayed history value must not suppress a genuinely available existing app: if a valid ready frame is already mounted, keep it. Unknown/old observations never demote started. Represent transient contradictions conservatively and inspect through existing read controls, not a new polling loop.

The start workspace should communicate one next action, not show a large resting preview warning competing with a tutorial. Keep Project identity and existing contextual navigation but remove redundant repeated Your app/Working headings within the changed composition. Use a main setup panel with concise optional context such as Private Working versus public Live; do not stack multiple metadata summaries or a permanent welcome hero. Ordinary returning views remain functional and visually aligned with 359.

Setup expansion/dismissal remains local and reversible. No persistent completion flag. When fresh read evidence becomes started while the user is typing/selecting/copying in the guide, retain that current interaction long enough to finish and announce progress politely; do not steal focus or remove the focused control. Use a small local interaction/disclosure rule rather than another mirrored lifecycle. On later entry the ordinary workspace is primary and help remains reachable.

## Scope / choices

Expected: Overview composition, a small stage/presentation helper if needed, Working wrapper/help trigger and tests. Do not reimplement PreviewOpen's capability/readiness state machine. Use existing typed Project query at the parent rather than fetching the same resource from every nested section. A pure presentation decision function can clarify the state matrix, but it must consume validated data and not query providers.

Preserve route search, current/desired Live distinction, verified link gating, full-size navigation, iframe attributes/CSP and no-wake behavior. Global navigation, Guide standalone structure and creation policy are not redesigned here. Independently meaningful unrelated findings from 361 receive separate tasks rather than being hidden in this change.

## Milestone 1 — Compose stage-aware overview

Implement the explicit history/error matrix using the existing authorized Project query and 366 panel. Place 365's confirmed-created feedback on the real Project and avoid duplicate receipt metadata. Ensure an untouched Project opens into useful setup immediately, not a resting-preview/error façade. Keep known returning/unknown Projects' existing workspace and explicit route intent.

**Validate:** not_started versus started/resting versus unknown versus query error all render distinct truthful states; guide mount produces no ensure/capability/provider call and does not repeat creation.

## Milestone 2 — Preserve runtime and interaction lifetime

Integrate optional compact setup/reconnect access into the existing workspace without changing frame identity or query ownership. Handle a history update while guide controls are focused, external-app return, account switch and cross-Project navigation. Retain current startup polling only where already required for runtime states; use focus/reconnect/manual Project refresh for newly observed development history.

**Validate:** loaded iframe node remains identical across theme/resize/help interactions; no extra capability/ensure request; used cold Project is never reclassified new; focused guide is not destroyed by background results; old-account callbacks cannot update current view.

## Milestone 3 — Before/after workspace review and cleanup

Review actual new, unknown, used/resting, starting/error and ready states at desktop/mobile/light/dark against 361. Verify action hierarchy, heading repetition, concise copy, useful canvas space and clear return/reconnect path. Use the actual existing local fixture; controlled runtime responses are labelled presentation evidence, not cloud reliability proof.

Preserve all existing meaningful preview/security tests and adapt only intentionally changed heading/presentation expectations. Remove obsolete duplicate welcome/resting descriptions and dead imports, not generic preview logic. Update current experience/frontend descriptions and local-reference samples with synthetic safe state. Remove debugging overrides/artifacts before focused and full verification.

## Failures / verification

History missing/old -> unknown, not forced guide. Read fails -> explicit retry/error; no onboarding fallback. User skips guide -> no history write. History changes during focus -> preserve interaction; next entry can be ordinary. Session/Project transition -> discard local help/idea/frame through existing lifetime. Ready frame plus stale not_started -> retain app, never unmount to show tutorial. Runtime unavailability stays a runtime observation, not proof of nonexistent work.

Selected overview/readiness/preview tests and the actual local browser are the inner loop. Completion scopes:

```bash
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm docs:check
corepack pnpm check:architecture
corepack pnpm check
```

No complete physical-reset/cloud release matrix for composition alone. 368 validates combined local/backend behavior and identifies any truly deployment-only gap without inventing a pass. Preserve current test coverage and debug-residue policy.

## Acceptance criteria

- [ ] new Project has a polished concise actionable setup canvas; returning/sleeping and unknown Projects are not falsely treated as unused;
- [ ] query errors/loading/permission and explicit route intent remain distinct and safe;
- [ ] existing Working/Live/capability/no-wake and iframe identity survive guide/theme/viewport transitions;
- [ ] actual history changes never claim successful edits/connection or interrupt active guide focus;
- [ ] duplicate journey headings/actions are reduced with inspected desktop/mobile/light/dark evidence;
- [ ] focused/integration/final proof, current docs, old-test preservation and residue cleanup complete.

## Stop / completion report

Stop at workspace composition. No provider onboarding verification, new runtime state, cloud reset, connection monitor or deployment.

```text
History/runtime/route state mapping:
Actual setup versus returning workspace composition:
Preserved iframe/query/account/focus ownership:
Before/after screen/state review:
Tests / no-extra-call / local evidence versus unverified cloud:
Docs and final gates:
Debug residues removed / retained with owner / unresolved:
```
