# Task 370 — Remaining-View Review and Composition Map

**Type:** Bounded review; no product implementation.
**Status:** Complete 2026-10-10 — bounded local rendered review; implementation remains in 371–381. **Priority:** P0
**Parent:** [369](369-dashboard-view-quality-plan.md). **Successor:** [371](371-project-library-view-refinement.md).

## Task-size gate / goal

Produce one complete route/state disposition and reusable composition map anchored to the approved creation screen. Two review milestones only. Reuse existing 361/368 evidence where its effective inputs are unchanged; do not restart the whole UX research process. No new app, UI framework, backend fixture platform or implementation disguised as audit.

## Context and starting map

Read current root/dashboard AGENTS, task-authoring/TEMPLATE, design-system and [dashboard-view-design](../docs/dashboard-view-design.md). Inspect current `apps/control-panel/src/routes/`, `app/dashboard-layout.tsx`, `components/shell/content.tsx`, `features/project-creation/`, `features/projects/`, `features/deployments/`, `features/account/`, `features/getting-started/`, public/session fallbacks, `apps/auth/src/presentation.tsx` and their tests. Read 361/368 completion records before launching anything. No provider internals are needed for a visual inventory.

## Engineering-quality gate

A/B: actual routes and composed feature screens, not a parallel mock dashboard, own inventory. Reuse the local reference and existing controlled browser fixtures. C: record state owners and what must survive refresh/resize; no runtime mutations. D: synthetic identity/content only, no signed preview URLs/passwords in captures. E: distinguish rendered observation, source-only risk and design judgment; current docs do not prove current pixels. F: change no operational configuration. G: route -> composition owner -> behavior test -> view states -> child disposition.

The Open full size action is explicitly unwanted. Classify it and its dedicated presentation as retired by 372, with retained behavior migrated to canonical overview and a minimal private old-URL alias. Do not spend this review researching how to implement fullscreen or require the human to reconfirm removal. A reported useless action is not proof of a specific click-handler root cause.

## Milestone 1 — Delta inventory and real reference

Open the actual completed creation steps and note reusable heading/surface/action/spacing decisions, not every utility class. Enumerate all current human routes including dynamic detail, legacy full-size route and public consent/failure screens; include menus and existing dialog/empty/error states. Mark each as covered by 371–381, preserve with evidence, retired by 372 with compatibility proof, or genuine unscoped feature requiring separate approval. No route silently disappears under all other views.

Reuse prior screenshots only with recorded same effective source/style inputs. Inspect missing/changed representative states locally on desktop/mobile/light/dark. Record revision, fixture versus real backend, command and capture location. No browser available -> rendered work is pending, not passed. No cloud Projects/deployment just to take screenshots.

**Validate:** each issue has an exact owner and evidence; a compact Account page is not defective merely because it has little data. Current no-op controls receive explicit disposition, not ornamental replacements.

## Milestone 2 — Freeze composition decisions and proof mapping

Record one per-view table: observation -> proposed hierarchy -> existing primitives -> retained controls/data -> focused test/visual proof. Use the target doc; do not substitute a new brand. Collections, workspaces and settings/help differ while sharing quality. Specify longest-content, pending and unknown treatments, not only ideal data.

Identify genuinely shared patterns already in `content.tsx` and shared UI. Propose only a minimal static variant or composed component needed by two real callers; implementation belongs to the first relevant child. Refresh stale paths in queued children without changing scope or another agent's active work. Satisfactory surfaces may be preserved with documented evidence rather than forced churn. Confirm 372 preserves useful privacy/frame/route assertions formerly attached to the removed view.

## Scope / failure / verification

Expected changes: this review record, narrowly corrected queued starting paths, target documentation where evidence clarifies a non-product choice. No product source, tests or completed acceptance changes. Reuse approved primary research; add official evidence only for an unresolved decision. No conversion claims or fabricated user testing.

Run applicable documentation/link validation and diff review. View inspection is separate evidence, not a full-test request. Clean owned listeners/captures and retain only bounded synthetic or private references.

## Acceptance criteria

- [x] every platform-facing route and important state has an explicit disposition, including retired full-size navigation;
- [x] the actual creation reference was opened and valid prior evidence reused;
- [x] rendered defects, source risks and design judgments are labelled accurately;
- [x] every later child has concrete layout/reuse and retained-behavior proof requirements;
- [x] no new feature, fullscreen replacement or architecture is smuggled into the map;
- [x] documentation checks and residue status are reported honestly.

## Stop / completion report

Stop at the map. Report revision/captures, route table, preserved/retired screens, specific improvements, reusable owners, focused prerequisites/blockers, checks and `Debug residues: removed / retained (owner/reason) / unresolved`. No redesign implementation is claimed here.

## Completed review and composition map — 2026-10-10

### Effective inputs, authority and evidence

Started from clean `44d7892ef60bc6d97f902e5b180ea723d8a04db6`.
Docs impact: review evidence/queue, a review-status link in dashboard-view-design,
and narrow queued-child path/proof corrections; no implemented product contract
changes. Actual routes, feature components and public native Auth markup own this
inventory. Query owns observations, Router owns location, Form owns editable
values, and existing account/Project/frame boundaries own lifetime. No business
mutation, coordination, retry, trust or operational configuration changes.

Read 361/368 before opening the browser. `git diff eea191e HEAD --
apps/control-panel/src packages/ui apps/auth/src pnpm-lock.yaml` is empty; these
source/style/dependency inputs are unchanged from 368. Fresh dashboard build
passed; emitted `index-D9pT_1s3.css` SHA-256 is
`b69dd21882ecc8cfdb15a266b19f577b8913982c0f12f68b982915ff49086e21`, matching
368's recorded compilation. Its backend/privacy/Form/frame and first-use evidence
is reused as historical unchanged-input proof, not described as a new test run.
361's older composition remains comparison history, not current pixels. Prior
raw captures were removed by their owners, so no claim to reopen them is made.

Question before browser work: which remaining compositions need refinement beside
the actual creation reference? JSX cannot establish pixels/wrapping; hosted
Projects, releases and resets add no necessary evidence. Target: existing compiled
SPA assets on owned loopback Vite preview, actual dashboard asset CSP, synthetic
canonical DTOs/current catalog presentation, separately fulfilled synthetic iframe.
No database, credentials, cloud binding or actual provider capability. Installed
Node 24.19.0, Playwright 1.63.0, esbuild 0.28.2 and repository Vite are used.

Temporary command: `node --import tsx
apps/control-panel/scripts/task370-review.tmp.ts`. It reused the preview/HTTP
fixture pattern in `scripts/design-reference-browser.ts`,
`dashboard-shell-browser.ts`, `project-surfaces-browser.ts` and the creation
fixture's real server-owned presentation copy. This scratch command is removed,
not a new supported runner. Native review bundled the **actual**
`apps/auth/src/presentation.tsx` with automatic JSX, rendered its credential,
consent and authFrame functions, and served checked generated `uiAssets` under
Auth's current no-script CSP. Synthetic `/native/*` capture addresses are not
product routes. Native document wrapper/failure body follow `pages.ts`; no Auth
handler/session/OAuth execution is certified by these presentation fixtures.

Main inventory: 69 captures; missing-state follow-up: 7; two corrected captures
replace early Account-popup and native-continuation frames, giving **76 distinct
screen/viewport/state captures**. Location was `/tmp/task370-review/`, named
`<state>-<width>-<media>.png`, with bounded manifests. Principal pages were opened
at 1440px/light, 375px/dark and 320px/light; additional states use representative
intersections. Actual native pages remain light under dark media in this current
no-script graph; the filename records media, not a claim of native dark theme.
Every page family and important additional failure category below had a
representative original capture visually opened. Duplicate captures are not
claimed as independent manual reviews. All completed manifests report zero page
errors and zero horizontal **document** overflow; Projects' inner table still
scrolls. Reduced motion and screenshot animation settlement were used. This is
not whole-site WCAG, forced-color, browser-menu zoom or provider acceptance.

### Route/state disposition

Paths below are human URLs; `$projectId`/`$deploymentId` denote canonical selectors.
Route files are under `apps/control-panel/src/routes`; feature paths below are
relative to `apps/control-panel/src`. **R** = newly rendered/inspected fixture;
**H** = unchanged historical 368 evidence; **S** = source-only branch/risk whose
focused proof belongs to its child. Important branch states are inventoried even
where a new independent visual pass was unnecessary.

| Human route / surface | Composition and state owner | Reviewed states / evidence | Disposition and retained proof owner |
| --- | --- | --- | --- |
| `/` | ProjectsPage/Toolbar/Table/Footer; scoped infinite Query + Router filters | R populated active/archived, search-empty, read error, mobile table; H true-zero redirect, filtered/active-only/archived/history/account races; S continuation/retained-refresh shapes | Refine 371; `projects.test.tsx`, `queries.test.tsx`, `first-project-routing.test.tsx`, `project-surfaces-browser.ts` |
| `/projects/new` | NewProjectPage + creation-presentation; one Form, catalog Query, scoped handoff | R starter/name/review and current App policy; H pending/conflict/quota/unknown, dirty Form, memory privacy, destination and account teardown | Preserve completed 364–368; `new-project-page.test.tsx`, `project-creation-browser.ts`, real-local creation/destination owners |
| `/projects/new?project_id=…` | NewProjectPage authorized legacy handoff | H authorized replace and malformed/forbidden identity handling | Preserve; same creation/destination tests; no receipt reconstruction |
| `/projects/$projectId`, default/`?app=working` | ProjectSelection -> WorkingApp -> PreviewOpen; Query/history/help/frame owners | R started/resting, starting, loaded ready; H fresh/unknown/started setup, HMR, refresh/help/theme/frame privacy; S failed access/unknown capability | Refine canonical presentation 372; `overview.test.tsx`, shell/surface browser, `tests/local/working-app-embedding.ts`, `working-app-hmr.ts` |
| Same route `?app=live` | LiveApp + productionQuery, local copy state | R current plus distinct running next, unpublished; H failed next/current preserved and clipboard fallback; S observation failure/stale data | Refine 372; `deployments.test.tsx`, `overview.test.tsx`; preserve current-only public open/copy |
| `/projects/$projectId/app` | Dedicated route -> WorkingApp fullSize -> same PreviewOpen | R desktop/320px resting, repeated Your app/Working header and Back link; S separate viewer/capability lifecycle | **Retire presentation/action in 372**, no replacement. Keep authorized history-replacing canonical Working alias and migrate useful assertions below |
| `/projects/$projectId/deployments` | ProductionSummary + DeploymentsPage; independent scoped queries | R current/distinct desired/history and unpublished/empty; H dedup/current versus failed next; S refresh/continuation/failed observation | Refine 373; `deployments.test.tsx`, deployment `queries.test.tsx`, real-local deployment-read owner |
| `/projects/$projectId/deployments/$deploymentId` | DeploymentDetail, canonical step keys and decoder | R active six-step detail, full ID/date; S failed/skipped/reconciling/terminal/cancel-requested release and read/decoder errors | Refine 374; same deployment tests/query tests; cancelled is a release state, not an invented step enum |
| `/projects/$projectId/settings` | ProjectSelection gate + ProjectDatabaseSettings shared Project Query/mutation | R confirmed Off/On/archived; H one-way enable and inspect-first outcomes; S parent pending/background read failure and standalone missing-data risk | Refine 375; `settings.test.tsx`, queries and local Database helpers; see gate finding below |
| `/account` | AccountSettings -> AccountPage scoped accountQuery | R read-only long email, 320px wrap; H load/error/401/account replacement | Preserve compact fact treatment within 376; `app/app.test.tsx`, local account/security helpers |
| `/account/appearance` | AccountSettings -> ThemeChoice; next-themes single owner | R native Light/Dark/System radios; H preference/persistence/CSP and stable Security Form | Refine preview tiles in 376; app tests and shell browser; no second theme owner |
| `/account/security` | AccountSettings -> SecurityPage, one Form/direct credential API | R empty fields/Password/Sessions groups, mobile; H validation/pending/success/rejected/unknown/account-teardown proof | Refine 377; `security-page.test.tsx`, `tests/local/account-security.ts`; no captured passwords or mutation replay |
| `/guide` and `#start/#build/#live/#help` | Guide, existing guides data, AssistantConnection/CopyBlock | R initial and expanded connection disclosure, phone/desktop; H copy fallback/selection/exact-versus-generic prompt | Refine 378; `guide.test.tsx`, `project-agent-setup.test.tsx`, shell/setup browser and local UX helper |
| `/getting-started` | Typed `beforeLoad` replacement to Guide | S alias; H existing navigation proof | Preserve in 378; keep replacement/anchors, no second help page |
| Private deep link with no human session; `/signup` | SessionView -> CredentialsForm; shared AuthCredentials presentation | R SPA sign-in/signup; H deep-link/unknown login/invalid/no-request/mode switch | Refine 379; `app/app.test.tsx`, Worker credential tests and native browser owner |
| Auth `/sign-in`, `/sign-up` GET/POST | credentialMarkup/Layout/Fields; pages.ts owns native request/continuation | R native sign-in/signup, safe error and authenticated Continue; S provider-unavailable/signed-in completion | Refine 379; native OAuth pages/integration/runtime and browser proofs. Current native forms have no enhancement entry |
| Auth `/authorize` consent, POST `/consent` result | consentMarkup within authFrame; actual handler supplies client/scope/handle facts | R synthetic unverified name, loopback destination, full permission list and both decisions; S publisher/nonloopback/denied/expired/context failure | Refine 380; `apps/auth/tests/oauth-pages.integration.test.ts`, runtime OAuth and existing browser consent owner; no protocol rewrite |
| Auth failure and return/loading documents | pages.ts `page`, authFrame, shared loadingDocument | R safe authentication failure body; S signed-in completion/meta-refresh/denied continuation | Preserve semantics, refine existing fallback presentation under 381; native handler tests retain escaping/no-script/continuation proof |
| Session pending/unavailable/denied/expired and background verification | SessionView, public ShellPage/LogoLoader | R outage, unauthenticated; H expiry/background/account transitions; S pending/403 rendering | 381 plus retained 379 credentials; app/isolation tests and shell browser; no private menu on public failure |
| Malformed child search, invalid IDs, missing route, unexpected render/chunk failure | DashboardPageError, root RouteError/notFound, App ErrorBoundary | R invalid search child fallback (shell retained), not-found, Project 403; S outer render/chunk and root reset | Refine existing presentation 381; `app/app.test.tsx`, client/report/isolation tests. Preserve safe exits/reset, no new chunk-reload feature |
| Desktop Account popup / mobile Navigation Sheet / sign-out outcomes | site-header and DashboardLayout slots, retained SignOutButton | R opened popup and mobile dialog; H Escape/route focus/resize/pending and unknown sign-out retention | Preserve shell from 356/368; 381 only if actual remaining presentation gap; shell browser/app tests |

The pathless `_dashboard`, `$projectId`, and `account` routes are composition
boundaries, not extra destinations. No billing/domain/team/profile/editor/customer
account routes exist to invent. API/protocol/health/assets endpoints are not human
screens; their handler behavior remains covered by their existing owners. There
is no database confirmation modal or credential session/device-list dialog to
redesign: enablement is inline, Security is inline, and the actual Sheet is the
current modal. Creation technical disclosures, Guide recipes/provider details,
manual copy fallback, Live link-copy feedback and retained sign-out feedback are
included with their parent owner.

### Creation reference and per-view composition decisions

The actual three creation steps were opened. Preserve one purposeful content h1,
short intent sentence, subordinate context, differentiated decision surface,
associated field help and one clear next action. Its progress indicator and
context column belong to creation; collections/settings do not acquire them.
Existing semantic primary, neutral borders, whitespace and wrapping links supply
the shared language. **O** below is rendered observation; **J** is a design
judgment, not a measured usability/conversion result; **S** is source risk.

| Child / observation | Proposed hierarchy / existing primitives | Retained controls and data / focused visual proof |
| --- | --- | --- |
| 371 — O toolbar, bordered table and disconnected footer; phone truncates name and scrolls activity out of view; source has no visible slug despite older frontend wording | J keep one heading/New Project; compose toolbar/records/continuation as one collection. Existing Table, Field/Input/Button, StatusBadge, SectionHeader/contentVariants; no table engine | Preserve real name link, lifecycle, server order/cursor/dedup/loaded count. Add secondary slug as already approved. One semantic tree; inspect long name/slug, many loaded, archive/search empty, retained refresh and cursor failure at 320/375/1440, both themes |
| 372 — O stacked Project context/nav/help/status pushes phone canvas down; resting reserves a 320px frame; full-size repeats titles without adding a different workspace | J one compact identity/version/status flow; actual app fills ordinary workspace, resting uses concise explanation/existing action. Existing ProjectSelection/WorkingApp/PreviewOpen/LiveApp, SectionHeader and tokens | Preserve first-use handoff/help, warm-only frame, request counts, account/route teardown, Live URL/copy/current-next semantics. Inspect ready/resting/unavailable, short height, long name, unpublished/failed-next; remove control and dedicated viewer, prove private alias |
| 373 — O current has stronger title and dedup already works; empty page repeats assistant release guidance; 375px history IDs wrap into several fragments | J emphasize confirmed Live/result, subordinate distinct attempt, one bounded aligned history; preserve dedup. Existing ProductionSummary/ReleaseLink/DeploymentDate/Table/StatusBadge | Preserve separate production/history read state, role versus outcome, dates/IDs/cursors and no mutations. Inspect absent/current+running/current+failed/current=desired=latest, retained read failure and continuation |
| 374 — O labels and badges stretch to opposite ends of a wide list; metadata has status but no concise outcome sentence | J bounded labelled facts plus quietly connected canonical ordered steps; shared headers/badges, local ordered-list composition, description list for metadata | Keep all six validated keys, known timestamps, text status, selected-ID/back/refresh. Inspect mixed real statuses/long ID/read failure; no percentage or ticking duration, no invented cancelled step |
| 375 — O known On is compact; Off explains permanence and archived disables action honestly; S standalone missing Query data derives Off | J focused setting facts and consequence/action, explicit pending/unknown/error treatment at existing boundary; SectionHeader/panelVariants/StatusBadge/Alert/Button | Keep one-way enable, request admission and inspect-first. Test parent plus standalone path, retained read failure and lost acknowledgement; absence cannot become confirmed Off or provisioning success |
| 376 — O compact Account email is already useful and wraps; theme radios currently have labels without previews | Preserve email/fact/loading/error composition. J add small decorative radio preview tiles to Appearance using existing token roles/native input; AccountSettings owns route links and stable outlet | Retain email-only query, one next-themes preference/System behavior, cross-tab/refresh and Security dirty Form. Inspect longest email/error, keyboard all preferences and 320px; no fake Save/profile fields |
| 377 — O existing Password/Sessions division and mobile inputs are coherent; J clearer group introduction/action/outcome rhythm can match creation care | Two explicit Password/Other sessions groups, concise consequences and bounded fields; same SectionHeader/panelVariants/Field/Input/Button/Alert, local layout | Preserve direct transient credential request, Enter/one submission/overlap/unknown fences, autocomplete and teardown. Inspect safe validation/pending/rejected/unknown/success with no passwords in evidence |
| 378 — O readable column and anchors already work; many collapsed generic titles conceal recipe purpose | J short goal-led headings/descriptions and compact jumps, preserve Start/Build/Live/Help anchor IDs; existing native SetupDetails, CopyBlock and shared AssistantConnection | Retain every recipe/help/source, generic placeholders versus exact Project prompt, fallback/selectable copy and no connection proof. Inspect expanded selected provider/help/long prompt/copy failure, keyboard/hash history |
| 379 — O SPA/native match each other but social choices dominate above real credentials; recovery/legal links are fragments; native error remains safe | J truthful credential-first title/context/action/mode switch in current shared AuthLayout/Fields. Explicitly suppress unsupported affordances per existing target; do not implement social/reset/legal services | Preserve native hidden submit/query/Enter and SPA Form/unknown inspection. Retain unsupported-provider server rejection even if presentation-only placeholder tests migrate to absence tests. Inspect both actual consumers/error/continuation/signup admission copy under current CSP |
| 380 — O both decisions/full scopes/unverified+loopback facts fit at 320px; requester/destination/permissions are consecutive prose rather than labelled facts | J description-list-style facts, readable permissions and restrained actual warnings, adjacent Approve/Deny; current authFrame/Card/Button/Alert only | Preserve escaped full supplied values, all scopes, warning branches, native handle/decision and handler validation. Inspect longest names/hosts and multiple scopes, publisher absent/present, loopback/nonloopback, keyboard/no-JS |
| 381 — O child fallback retains navigation but Control panel and Try again touch with no action gap; safe native failure h1 is visually plain; public outage/not-found already bounded | J intentional heading/body/action groups using current public/child boundaries and safe presenters; avoid a new generic error engine | Preserve read-versus-write unknown, no replay/wake, private cache fences, child shell versus public frame. Inspect initial/retained loading, denied/missing/session/render/read faults and long text; root/child reset/report failure tests |

### State truth, minimal reuse and full-size proof migration

Database trace: selected-Project `ProjectSelection` withholds its outlet during
initial pending or initial read error; 401/403/404 also remove previously loaded
content. Database and parent subscribe to the **same** scoped Query. A permitted
background 5xx retains last known data plus parent ReadError, so the current
inline expression is not proof that the normal route renders missing data as
Off. It remains a standalone S risk, and stale retained values must not be
presented as freshly confirmed. 375 must exercise that real parent path before
choosing a minimal presentation correction. No source/provider lifecycle rewrite.

Existing reuse is sufficient: contentVariants for one gutter/bounded reading or
form width; panelVariants for restrained surfaces; SectionHeader for wrapping
headings/actions; native Table/Field/radio/list/description-list semantics and
shared StatusBadge. Settings-layout already has Account/Security/Appearance real
callers. Keep collection structure local to Projects, step timeline local to
Deployments, theme miniature local to ThemeChoice. **No new shared component is
justified by this review.** If later collection/history implementations demonstrate
the same substantial surface contract, the first needing child may add one static
variant to the existing owner with both real callers identified. Matching spacing
alone is insufficient. Do not extract a page, form, query or fallback registry.

Longest-content and state rules: wrap names/email/hosts/IDs with full accessible
text, keep canonical order/cursors, retain permitted known observations during
refresh with honest freshness feedback, and reserve initial loading shape without
fake records/Off/Live. Consequential/unknown actions keep explanation beside the
current feature control. Background observation cannot steal focus. CSS resize,
theme/help and same-Project refresh preserve Form/iframe identity; actual account,
Project or view transitions retain intentional teardown. No new polling, provider
queries, preloading, mutable preferences or request clocks.

| Full-size-associated proof | 372 disposition |
| --- | --- |
| `overview.test.tsx` test “opens full size within the private shell and discards the old frame” | Retire action/return/dedicated-frame expectations. Replace with absent-control/equivalent proof and authorized old-bookmark replacement without obsolete viewer; keep ordinary route/account/Project teardown tests |
| `tests/local/working-app-embedding.ts` click `/app`, reload, resize, Private status, no Copy/Share/raw capability | Migrate reload/mobile/iframe/synthetic app visibility/privacy assertions to canonical `?app=working`. Keep parent auth, ingress CSP/attacker denial, host isolation and capability containment. Add alias/no-duplicate-issuance/Back proof |
| `dashboard-shell-browser.ts` direct full-size path inventory | Replace direct-view destination expectation with authorized canonical alias; retain Account/Navigation/route focus and frame/Form sentinel proofs |
| `project-surfaces-browser.ts`, overview bridge tests and `tests/local/working-app-hmr.ts` | Retain existing canonical setup/history/ready/cold, exact origin/window/version hint rejection, same-frame HMR/reconnect and no-extra-effect assertions; removal does not authorize weaker preview proof |
| Current active docs prescribing full-size preservation | Reconcile frontend/design-system/first-project and applicable local browser guidance when 372 lands; leave historical completed captures/results intact |

Unavailable social buttons, `#forgot-password`, `#terms-of-service`,
`#privacy-policy` get an explicit **379 unsupported-affordance disposition** under
its existing “no fake social choices/unsupported recovery” target. The review
observes source-backed no-op/availability presentation, not provider login bugs.
Keep underlying safe unsupported-provider rejection/native submit behavior and
migrate obsolete decorative expectations deliberately; no replacement provider,
reset backend, fabricated legal page or feature approval is inferred. The rejected
full-size control has its separate locked 372 retirement. No other actual product
capability is classified for removal.

### Verification, failures, limitations and residue

Fresh dashboard build passed (existing informational chunk-size warnings).
Native generated-asset `corepack pnpm --filter @vibeeasy/auth ui:check` passed.
`corepack pnpm docs:check` passed (13 active docs, 359 task docs).
Final `git -c core.fsmonitor=false diff --check` passed. No product tests changed. Full `pnpm check`, real local
PostgreSQL/session/browser journey and hosted/provider tests are **not newly run**:
this selected bounded review explicitly requires documentation/diff validation,
not full acceptance. Existing 368 evidence remains historical; 371–382 own fresh
focused/final checks for their changed inputs. No provider research or current
installation claim changed; approved primary research in dashboard-view-design
was reused, installed source/markup inspected, no new external guarantee assumed.

First capture failures were harness-only: sandbox denied loopback bind; approved
local execution resolved it. Direct tsx import compiled native JSX in classic
mode; tsconfig environment did not correct the imported graph, so inspected
Auth's automatic JSX configuration and used a bounded esbuild presentation bundle.
Its first bundle included React DOM dependencies causing a dynamic-require error;
externalizing those installed runtime modules corrected the harness. No product
patch, timeout, retry, CSP or configuration changes. Early captures of the Account
popup before mounting and continuation without UTF-8 declaration were rejected;
explicit popup visibility and the real document charset supplied the corrected
captures. These were targeted capture corrections, not repeated full gates.

Main fixture recorded zero mutations. Follow-up recorded exactly two synthetic
preview-URL responses for the two ready frames; all other write attempts were
blocked. These were fulfilled local HTTP fixtures, not issued provider credentials
or runtime effects. No real account, Project, deployment, database row, password,
consent handle or signed URL was used. The application iframe deliberately stayed
independent/light while the dashboard was dark. No screenshot is evidence of a
successful release or OAuth decision.

Debug residues: removed owned scratch runners/bundle, raw synthetic captures and
manifests, temporary context/log copies after preserving this bounded record.
Completed browser contexts and loopback listeners closed in finally teardown;
failed processes exited, leaving no owned listener. Normal ignored dashboard build
and repository-tool diagnostics remain tooling-owned; no custom probes, overrides,
bypasses or unresolved owned resources. Supported design reference stays intact.

Stop at this map. Next executable: **371**. Precise composition and retained tests
are handed off above; 369 remains a parent, 382 remains integrated acceptance,
and no refinement or rollout is claimed complete by this review.
