# Task 367 — Stage-Appropriate First-Use and Returning Project Workspace

**Status:** Complete 2026-10-09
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

- [x] new Project has a polished concise actionable setup canvas; returning/sleeping and unknown Projects are not falsely treated as unused;
- [x] query errors/loading/permission and explicit route intent remain distinct and safe;
- [x] existing Working/Live/capability/no-wake and iframe identity survive guide/theme/viewport transitions;
- [x] actual history changes never claim successful edits/connection or interrupt active guide focus;
- [x] duplicate journey headings/actions are reduced with inspected desktop/mobile/light/dark evidence;
- [x] focused/integration/final proof, current docs, old-test preservation and residue cleanup complete.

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

## Implementation and validation record

Docs impact: first-project-experience.md, control-panel-frontend.md, design-system.md and testing.md; workspace composition changes only, no runtime/provider/REST contract change.

Authoritative path: ProjectSelection's authorized scoped Query supplies history and identity through a local context; WorkingApp composes setup, PreviewOpen retains runtime/readiness/capability and iframe ownership. PostgreSQL history remains truth; local disclosure and a monotonic observed-started guard are account/Project lifetime UI safety only. No mutations, provider calls, polling or timeout changes. Private idea remains in the existing handoff lifetime.

Research: React 19.3.0 pinned; current official state identity guidance reviewed at https://react.dev/learn/preserving-and-resetting-state (2026-10-09). Same viewer/key and iframe position are retained; help is a sibling. No provider instruction, SDK, Router or Query API change.

First failure: package test invocation with an extra `--` unexpectedly selected the whole package. 225/233 passed; eight failures concerned removed heading/always-visible setup assumptions in deployment/creation tests, not preview safety. Corrected fixtures to declare real not_started history; Live now hides setup while returning to Working preserves the same private idea. A focused rerun found one remaining obsolete Working heading expectation; changed it to the retained Working region. No test security/retry/privacy assertion removed.

Costly-run checkpoint: focused component regressions and affected type/build establish a credible candidate. The explicit existing Chromium suite must establish actual compiled light/dark/reflow/focus and same-frame behavior; jsdom cannot prove rendering. Full fresh deterministic acceptance must establish all repository owners and required gates, beyond the changed frontend. Targets are owned loopback Vite/browser and existing deterministic local DB/runtime suites; no deployment, hosted reset or provider resources. Browser/context/server teardown uses existing finally; temporary synthetic screenshots/logs are inspected and removed before final validation.

Focused proof: 97/97 overview/creation/deployment tests passed; full control-panel 241/241 passed. Typecheck, build, docs:check and check:architecture passed. The first Chromium start was sandbox-denied at loopback listen (EPERM); authorized unsandboxed run passed, then new explicit starting/error and loaded-frame help assertions were added and the updated suite passed. No timeout/retry/polling change. Captures inspected at desktop/mobile light/dark and 320px include fresh, used/resting, starting and application-unavailable. Unknown stays ordinary with neutral optional help. Long Unicode names and prompts wrap, sections stay reachable by document scroll; the sixfold long-name stress fixture necessarily pushes actions below the fold. Same iframe node and in-frame input survive actual help/theme/viewport interactions, with unchanged requests. HTTP runtime fixtures are presentation evidence only.

Final gate checkpoint: all affected owners and compiled-browser assertions now pass; debug capture writes removed, clean focused overview 46/46 passed, diff/format audited. Fresh `corepack pnpm check --force` is required repository acceptance; cheaper selected runs cannot cover DB/runtime/starter/static owners. Existing deterministic local resources only; no cloud/reset/deployment. Exact owned browser/server finally teardown finished; remaining temporary captures/logs will be removed after bounded results are recorded.

Final proof: fresh `corepack pnpm check --force` passed 32/32 tasks, zero cached, 1,901 Vitest tests, 3m11.377s. Includes required package test/type/build, local PostgreSQL, real Worker/D1 and all deterministic static gates; explicit earlier docs:check/check:architecture also passed. Updated compiled Chromium matrix passed with actual asset CSP; existing preview host/capability/security/unknown-outcome and account/navigation tests remain intact. Normal informational bundler notices remain unchanged. No hosted cloud/provider installation, reset or deployment was executed or claimed; composition does not require them and combined acceptance belongs to 368.

History/runtime/route mapping: only validated not_started opens setup by default; started/unknown stays ordinary, runtime ready takes precedence, and explicit Live/settings/deployment/full-size destinations remain intact. A monotonic observed-started guard prevents a contradictory old response demoting the current Working view. Non-interacted help yields to observed started; focus within the guide holds local disclosure until dismissal, without changing Project history. Route/account/Project teardown resets the existing local lifetime.

Actual composition/review: ProjectSelection shares its existing Query result via feature context, receipt feedback appears only for real transient creation, and Working composes the existing panel as the main fresh canvas or optional returning help. Your app and duplicate Overview Working headings/copy removed; the full-size Working heading remains. Compared with 361's resting fresh canvas/repeated-heading inventory, inspected desktop/mobile light/dark captures show the actionable three-group setup, distinct ordinary recovery, readable wrapping and existing startup/error surfaces. No palette/global shell/customer application change. Synthetic long-name stress uses six repeated Unicode phrases; safe wrapping/reachable document scroll is established, not a usability or provider reliability measurement.

Docs impact: updated first-project-experience.md, control-panel-frontend.md, design-system.md and testing.md to describe actual stage composition and its proof boundaries. Queue/parent advance to 368; parent 360 remains open. React state identity research is linked above; no external behavior/dependency upgrade.

Debug residues: temporary capture writes and images removed; clean focused overview 46/46 passed after capture-code removal, followed by fresh full acceptance. Owned browser/context/Vite listeners closed through finally; temporary logs/context copies removed after recording these bounded results. Final tracked/untracked audit contains only intentional product/test/docs/task changes. Normal repository-owned build outputs/caches remain; no custom instrumentation, bypasses, provider resources or unresolved owned cleanup. Next executable: **368**.
