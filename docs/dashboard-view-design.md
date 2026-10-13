# Dashboard view design and experience quality

**Approved direction after completed Task 368. Projects library, canonical Working/Live, deployment overview/history/detail, Database, Account/Appearance, Security and Guide refinements are implemented through Tasks 371–380; recovery refinement is implemented in Task 381; integrated acceptance completed in Task 382.** [Parent 369](../tasks/369-dashboard-view-quality-plan.md) owns execution. [design-system.md](design-system.md) owns tokens, primitives and rail; [control-panel-frontend.md](control-panel-frontend.md) owns implemented behavior and state. This is a page-composition contract, not a second design system.

## Reference and scope

The human likes the implemented Project-creation flow and requests the same care across remaining views. Use its purposeful title, restrained surfaces, differentiated content, readable hierarchy, clear main action and contextual explanation. Do not turn every page into a wizard, add ornamental side columns to simple pages, or redesign that approved flow again. Retain the 5rem rail, Inter/Lucide, semantic theme and owned shadcn/Base UI components. Customer applications and generated templates remain independent.

Cover populated Projects, canonical Working/Live workspace, deployment overview/history/detail, Database, Account/Appearance/Security, Guide, platform human credentials/consent, recovery/session states and existing menus/dialogues. Every route/state must be changed, preserved with evidence, or explicitly retired. No new billing/domains/teams, profile editor, generated-app account administration, connection detector or provider installation feature is authorized.

**Open full size is explicitly unwanted.** Task 372 removed the action and dead full-size-only presentation. Do not fix, rename or replace it with Expand, Fullscreen, an icon, popup or raw Working URL. The ordinary overview uses available workspace space directly. Existing `/projects/:projectId/app` bookmarks become a minimal authorized history-replacing alias to canonical Working; they do not mount a second viewer. Normal Live public open/copy remains. The alias is implemented; historical completed evidence remains unchanged.

## Review baseline and limits

Task [370](../tasks/370-remaining-view-review-and-composition-map.md#completed-review-and-composition-map--2026-10-10) records the completed local compiled route/state review, creation comparison and retained/retired proof map. Projects library refinement is implemented in 371; deployment overview/history refinement is implemented in 373; release detail refinement is implemented in 374; Database refinement is implemented in 375; Account/Appearance refinement is implemented in 376; Security refinement is implemented in 377; Guide refinement is implemented in 378; shared human credential refinement is implemented in 379; native consent refinement is implemented in 380; recovery refinement is implemented in 381; the review does not certify a rollout or backend acceptance.

Source review began at `cf6549700ec0a27e86971f54225e5ee3a75eb5f3` and was refreshed through `eea191ef6167aea4d20a04aa8488978c52b2b98a` to retain 367/368's completed changes. These are structural observations, not a new rendered audit:

| Owner | Current composition / opportunity | Retained authority |
| --- | --- | --- |
| ProjectsPage/Table/Toolbar | Shared header, toolbar, tabular records and continuation can form one collection surface | Scoped server order/search/cursors and true-empty redirect |
| WorkingApp/LiveApp/PreviewOpen | Stage-aware setup and compact canonical status/help/canvas implemented; redundant full-size branch retired | Warm-only private frame, development history, verified current Live |
| ProductionSummary/DeploymentsPage | Primary confirmed Live, subordinate deduplicated attempts and unified responsive history | Current versus next attempt, independent read states |
| DeploymentDetail | Safe outcome/role, labelled facts and six static timeline steps | Canonical order/status, not synthetic progress |
| ProjectDatabaseSettings | Explanation and permanent enable action; no observation must not mean Off | Project capability, not proof of Live DB existence |
| AccountPage/ThemeChoice | Read-only email and three native radio choices | Private account query and next-themes preference |
| SecurityPage | Password form plus other-session action | Transient credentials, overlap guard, unknown outcomes |
| Guide | Start/Build/Live/Help and reusable provider/recipe content | Canonical prompt/setup/copy owners |
| Auth presentation | Shared credentials and native consent facts/actions | Native POST/hidden fields, admission and consent validation |

Task 375 traced the existing parent gate: initial loading/no-data failures and lost access hide the setting; ordinary background failures retain it. The setting now labels retained observations explicitly and blocks Enable until a fresh successful read. Missing observations and unknown enable outcomes never appear as confirmed Off. Database lifecycle remains unchanged. A simple compact Account view is not defective merely because it contains little data.

## Composition and reuse

Use three page families, not a universal renderer:

**Collection:** heading/action, one coherent toolbar/table/continuation surface. Real records dominate; no marketing hero, unsupported metrics or local sorting across a partial server page.

**Workspace/inspection:** identity/context/navigation, primary app or result canvas, subordinate facts and existing actions. Canonical overview is spacious without a second full-size feature. Do not add an empty detail column just to match creation.

**Settings/help:** short introduction and explicit setting groups or user goals. An explanatory column is useful only when it helps real controls; on mobile it precedes those controls. Read-only pages may stay compact.

Reuse `components/shell/content.tsx` (`contentVariants`, `panelVariants`, `SectionHeader`) and shared primitives. Extend static variants for a real recurring treatment; cross-feature extraction requires two real production consumers, not a gallery plus a hypothetical page. Features own headings, safe content, status and actions. Shared presentation does not subscribe to Query/Router, create Form or own provider/auth state. One-use composition stays local. No PageBuilder, generic setting/form registry, new icon set, palette duplication or incidental upgrades.

Count shell and feature headings together: one primary content heading and logical sections, not a Your app/Working/Private headline stack. Use established scalable typography, shared gutters once, and separators instead of nested cards. Preserve important full names/identities without hover-only disclosure. Main actions use semantic styling; consequential actions explain their effects next to controls. A read-only page needs no invented main button.

Labels may become plainer while canonical API values, IDs, routes, scopes and state distinctions stay unchanged. Record intentional old-to-new copy mappings. Do not silently redefine succeeded as current/live or started as successful work.

## Per-view targets

### Projects library

Your Projects and New Project lead a useful work collection. Unify search/archive/refresh with the real table and continuation. Name is the obvious link, slug secondary, Active/Archived explicit and independent of runtime readiness, dates legible. Hover/focus-within help scanning without a whole-row click handler. Retain loaded-count wording and bounded Load more. No invented totals, per-row workspace queries, screenshots, favorites, bulk actions or card conversion merely for decoration.

Filtered empty offers clear search or include-archived through the existing Router callbacks. True empty still enters creation. Mobile prioritizes name/lifecycle/activity while retaining other information access; prefer wrapping/reflowing one semantic table rather than mounting a duplicate interactive tree. Refresh/continuation failures retain useful records with honest feedback.

### Canonical Working/Live workspace

One identity/context header, clear URL-owned Working · Private / Live · Public links and a slim status/action bar precede the app canvas. Task 372 removed the full-size control and its special return/header/prop branches, with no substitute. Preserve 367's new-versus-returning setup and memory handoff.

Resting/starting/unavailable states get one honest explanation and existing recovery/help—not a fake screenshot or empty giant frame. Loaded content remains during HMR/updating/reconnect. Theme, resize, help and background observation preserve actual iframe state. Genuine account/Project/view transitions still discard capabilities. Live emphasizes confirmed public URL/open/copy, with the next attempt subordinate. No current release means an intentional unpublished state, not a guessed link. Do not add device emulation, editor/chat/log panes, deployment controls or automatic wake.

Legacy full-size URLs remain under current session/Project authorization and replace to Working before mounting an obsolete viewer. No arbitrary return URL, duplicate capability, raw preview address or back-loop. Retain and migrate useful security/identity/HMR assertions from former full-size tests rather than dropping preview coverage.

### Deployment overview and history

The first question answered is What is live now. Show the confirmed current release most prominently and only distinct desired/latest attempts beside or below it. Do not render the same release repeatedly. A new attempt failing must not make the still-serving current release look failed. Read freshness is separate from release status; stale retained data needs accurate inspection/error feedback.

Task 373 implements this hierarchy with a two-to-one desktop split only when a distinct attempt exists, stacking on phones. The existing public address and open action belong to the confirmed release. Production and history read failures separately disclose retained stale data.

Below, one bounded aligned history makes identity, role, status and date scannable. Keep canonical public release IDs accessible; no fabricated release numbers/titles or totals. The single native table retains three desktop columns and moves the labelled date below status on phones, leaving more room for full IDs. Header, records and loaded-count continuation share one surface. Preserve server cursors, duplicate reconciliation and one appropriate continuation retry. This is read-only: no deploy/retry/cancel/rollback controls without a separate authorized feature.

### Deployment detail

Task 374 implements outcome/status first, separate Live/desired roles and labelled
public identity/known creation, start, finish and cancellation-request timestamps.
The six real ordered steps use a quiet static vertical timeline, with decorative
state icons and adjacent visible labels/status independent of color. Known step
timestamps remain visible; absent values are omitted. No percentage, estimated
duration, ETA or animation is added. Waiting/running/skipped/failed/reconciling
remain distinct; cancelled is a release state, with actual step states preserved.
Safe failure/reconciliation guidance stays visible near the outcome. Failed
refresh labels retained observations as stale, and background updates retain
keyboard focus. The existing history return/refresh actions remain; no extra
fact column or release control is added.

### Database

Task 375 implements a bounded capability panel with distinct Loading/Unavailable, On/Off, last-observed, Enabling/Checking, Unconfirmed and archived presentation. Capability is not provisioning truth. Before enabling, explain permanence, no immediate Live database creation and the need for application code. Keep the real one-way action and inspect-first unknown outcomes. A false observation is not Off; no reversible switch, SQL browser, usage chart, provider identifier or generated-app user administration.

### Account and Appearance

Task 376 implements a bounded settings surface with wrapping Account/Security/Appearance links, a quiet separator and selected underline. Account groups sign-in context above a labelled Email fact using a description list; long text wraps. Loading, unavailable/malformed data, read retry and session expiry retain the existing private query/identity boundary. No editable profile or additional identity fetch is introduced.

Appearance uses three compact native radio tiles for Light, Dark and System, with decorative Sun/Moon/Monitor icons and separate accessible explanations. The tiles use the current canonical surface/text/focus tokens, stack on phones and show checked radios and selected borders independently of color. No separate palette, screenshot service or nested ThemeProvider is introduced. System remains a preference following the device, not a fixed third theme. next-themes owns the immediate effect and existing non-sensitive persistence. Selected/focus states are distinguishable without color.

### Security

Task 377 implements separate Password and Other sessions groups, with visible consequences, normal-width fields, password-manager autocomplete and a secondary session action. Pending explanations make unavailable actions understandable; labelled inline results distinguish success, rejection and unconfirmed outcomes independently of color. Preserve password-manager autocomplete, TanStack Form, native Enter, current validation and request lifetimes. Unknown is neither success nor known-safe failure; it must not acquire a blind retry button. Keep credentials out of Query/mutation history, storage and evidence. No new 2FA/device list/account deletion/forgot-password feature to fill space.

### Guide

Organize help by existing goals: connect, continue, review/share and troubleshoot. Preserve Start/Build/Live/Help anchors, recipes and 366's shared connection/prompt components. Use compact jump links and clear readable sections, not a permanent second sidebar or full paragraphs repeated in large card grids. Common prompts are easy to discover and copy; provider detail expands in one place. Generic placeholders remain distinct from exact-Project handoffs. Retain official sources, availability limits and manual clipboard fallback. Changing a provider claim requires current official verification; styling does not authorize a new integration or support guarantee.

### Human credentials and OAuth consent

Authenticated native continuation and consent display the verified account email
and a Use another account action. Switching signs out the Auth session, preserves
the validated connection request and requires fresh consent for the new account.

Sign-in/signup use one clear title, short context, bounded shared fields, useful safe error and unobtrusive mode switch. Preserve actual configured providers only; no placeholders/testimonials/recovery backend. Reuse shared presentation across SPA/native without merging transport or state lifetimes. Public pages do not fetch private Projects or render an authenticated rail.

Task 380 implements labelled requester/publisher/destination facts, a named fully visible permissions list and a semantic warning surface for independent self-registration/loopback cases before adjacent 44px Approve/Deny controls. Both decisions stay equally reachable. No self-registration Verified badge, hidden scope text, arbitrary client HTML, remote logo/favicons, new script or relaxed CSP. Preserve native handles/decision values, validation and escaping. Long names/hosts/scopes wrap while the controls remain reachable.

### Recovery and shell states

Route, session and outer render fallbacks now share bounded heading/explanation/action
composition, with explicit 44px recovery targets and contained reporting failures.
Feature read alerts remain local. Initial session loading, credential reauthentication,
background lifetime and feature-owned unknown writes retain their existing owners.

Distinguish first load, expired session, permission denial, missing resource, render fault, read failure and unknown write. Use safe explanations and existing next actions. Child failures retain navigation; public fallbacks cannot load private menus/data. Background refresh does not replace usable content or steal focus. Never turn failure into reassuring empty data. Review existing menus/dialogues for alignment, long text, dismissal and focus without adding actions or redesigning the rail.

## React, Tailwind and accessibility

Use the semantic values in `packages/ui/theme.css`, existing `@theme inline` aliases and complete static utility classes. No class fragments, duplicate color objects, broad safelists or raw feature palettes. Shared changes require actual dashboard/native Auth compiled proof. Preserve Base UI's props/ref/events and native semantics; styled navigation uses real anchors/Router links with `buttonVariants`, not forced buttons or nested interactive elements.

Keep component identities stable. CSS handles ordinary responsive presentation; do not swap mounted Form/iframe trees or key them by theme, viewport, status or refresh time. Query owns server state, Router location, Form editable values/submission, React local disclosure/copy. Do not mirror them in effects/stores or add speculative memoization, preloads or new global context for visuals.

Use existing WCAG 2.2 AA/touch-target requirements. Links styled like tabs are not ARIA tab widgets unless their actual interaction follows that pattern. Use native tables/description lists/radios/fields, visible focus and non-color status/selection. Check 320px reflow, phone/desktop, zoom, reduced motion, forced colors and long values. Announce meaningful status changes, not the whole page on every refresh. Keep essential actions usable without hover.

## Proof, documentation and cleanup

Reuse current local reference/browser fixtures and valid 361/368 evidence. Every changed view is opened, inspected and compared with the creation reference in representative light/dark/mobile/desktop states. Source review, uninspected screenshots and automated accessibility alone do not establish visual quality. Mark design judgment versus observed behavior honestly; do not claim conversion improvements without measurement.

Test links/keyboard, identity races, form submit/unknown outcomes, real no-effect boundaries and frame lifetime—not giant DOM snapshots or exact class strings. Preserve coverage for retained features. Retire only obsolete full-size-feature expectations while moving useful proof to canonical overview and testing old-URL compatibility/no replacement.

Follow [debugging.md](debugging.md): focused local experiment, affected checks, final clean-candidate validation. No cloud/reset loop after each styling edit; a changed hosted-only boundary needs its explicit smallest authorized proof. No deployment/customer-data write is authorized by task authoring. Remove temporary CSS/routes/probes, private traces, scratch fixtures and owned listeners. Keep the intentional local reference excluded from production.

Update implemented descriptions in frontend/design-system/first-project docs when each child lands. The new target overrides earlier full-size preservation only for the approved retirement; do not rewrite historical completed tests. The current README places 370–382 after 368 before API audit 37. It supersedes older next-37 scheduling in completed records without altering their evidence.

## Primary research and limits

Reviewed 2026-10-09. Verify installed APIs during implementation; these sources guide decisions, not dependency installation or palette copying.

- [Carbon data tables](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines): coherent title/toolbar/records/continuation and space for data. Do not copy optional product controls absent from VibeEasy.
- [Carbon empty states](https://www.carbondesignsystem.com/building-blocks/core/patterns/empty-states): concise context and useful action, distinguishing first use, filtering and errors.
- [GOV.UK summary lists](https://design-system.service.gov.uk/components/summary-list/): key/value facts use description lists; comparable tabular records remain tables.
- [GOV.UK error summaries](https://design-system.service.gov.uk/components/error-summary/): actionable field-associated feedback. Preserve current VibeEasy focus/inline semantics; no mandatory summary on every read error.
- [React state identity](https://react.dev/learn/preserving-and-resetting-state): stable positions/types preserve state; intentional identity boundaries reset it.
- [Tailwind theme variables](https://tailwindcss.com/docs/theme), [source detection](https://tailwindcss.com/docs/detecting-classes-in-source-files), [shadcn theming](https://ui.shadcn.com/docs/theming): one semantic theme and literal source discovery.
- [WAI tabs](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/): a visual treatment does not confer tab-widget semantics.

The creation reference and full-size retirement come directly from the human. Research supports implementation principles, not a claim that proposed VibeEasy screens were already user-tested.

## Integrated acceptance — 2026-10-10

[Task 382](../tasks/382-dashboard-view-quality-acceptance.md) records the inspected
compiled route/state inventory, creation comparison, representative mobile/theme/
long-content/accessibility review, native credentials/consent and retained real-local
security/preview/deployment-read proof. Auth headers use the same shared wordmark
treatment as the dashboard. Responsive table guidance describes wrapping and
conditional overflow. The final fresh deterministic gate passed; this evidence
does not certify exhaustive accessibility or a new hosted source-recovery/release
journey. Parent 369 is complete; late Task 37 follows.


The Project Code section sits beside Settings in the existing URL-owned section
navigation. A compact Source code panel uses the shared section-header/surface
recipes, explains finalized-checkpoint ZIP scope, and contains the existing
cancellable download action. Source download is absent from the shared identity
header and other sections; Code is a read-only checkpoint action, not an editor
or source browser.
