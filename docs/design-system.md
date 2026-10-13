# VibeEasy design-system contract

**Status: semantic theme, shared controls, offline reference and compact rail, Project and Guide/Account surface adoption implemented; integrated acceptance checks both compiled consumers and retained workflows (see Task 359).** `packages/ui/theme.css` owns editable light/dark values; `style.css` owns Tailwind aliases and base rules. The dashboard uses the 5rem desktop rail and compact mobile header/Sheet; shared primary actions now use solid semantic pairs. [Task 352](../tasks/352-vibeeasy-design-system-plan.md) owns sequencing.

This document owns visual intent, token/component reuse and acceptance expectations for **VibeEasy's dashboard and shared human-authentication presentation**. [Frontend architecture](control-panel-frontend.md) owns application state, Form/Query/Router, BFF and security behavior; [configuration](configuration.md) owns operational settings. Neither is replaced by a styling system. The human explicitly approved replacing the existing desktop top-navigation layout after 302; the rail now replaces the prior top bar while preserving its session, focus and account contracts.

## 1. Direction and exclusions

Use the clarity, compact navigation and subtle interactive depth illustrated by Sentry, **not its palette, brand assets, product feature inventory or implementation stack**. Retain VibeEasy's V mark, Inter, Lucide, owned shadcn/Base UI source, Tailwind and current React stack. Build a calm working interface with legible hierarchy, restrained borders and purposeful surfaces. It is not a marketing landing page or a dense observability console.

The reference image describes arrangement only. Do not import it as an asset or copy any account information, recovery codes or other private content into fixtures, screenshots or documentation.

Generated App/Basic/Website/Game source, retained artifacts and customer applications are out of scope. They remain independently styled. Do not make them import the private platform UI package, propagate dashboard theme into their iframe, or regenerate their source when changing platform colors. Shared visual presentation does not merge the dashboard's SPA and Auth's native form transports.

Dashboard and human Auth headers use the same shared wordmark-only Brand variant,
96px wide, with the canonical light/dark assets. Auth credentials and consent
reuse that treatment through AuthLayout; the separate session loading mark keeps
its existing purpose and shares the dashboard’s square icon, geometry and animation. The compiled human-auth browser matrix verifies matching
assets and geometry alongside native/SPA behavior.

No new CSS-in-JS system, component library, generic Box/Text/form renderer, theme service, published UI SDK, mandatory Storybook, persistent sidebar state, analytics or Sentry integration is required. Sentry Tasks 111–113 remain an independent later observability workstream.

## 2. Small ownership model

| Decision | Owner | Not its responsibility |
| --- | --- | --- |
| Human-editable colors and common visual values | `packages/ui/theme.css` | Runtime/provider configuration or customer theme |
| Tailwind imports, semantic utility mapping, base rules | Existing `packages/ui/style.css` | A second palette |
| Genuinely shared primitives and auth presentation | `packages/ui/src`, explicit package exports | Router, Query, auth identity, service calls |
| Dashboard shell presenters | `apps/control-panel/src/components/shell` | Fetching Projects or importing feature internals |
| Route-aware composition | `apps/control-panel/src/app/dashboard-layout.tsx` | Reimplementing session/auth checks |
| Repeated product presentation | Nearest existing feature/component owner | A global framework for every similar div |
| Domain states, copy, actions and queries | Existing feature/application owners | Hardcoded alternative palette/primitive |

Before extracting a component, identify actual consumers and the shared semantic responsibility. Repeated substantial structure or a recurring interaction is a useful abstraction; sharing `flex gap-2` alone is not. Keep a one-use composition local. Extract cross-feature patterns only when two real consumers need the same contract; a local gallery alone is not a second product consumer.

## 3. Color editing: one values file, semantic roles

Task 353 established `packages/ui/theme.css` as the single editable values file for this platform theme. Keep the established semantic names so existing shadcn utilities remain meaningful:

```text
background / foreground
card / card-foreground
popover / popover-foreground
primary / primary-foreground
secondary / secondary-foreground
muted / muted-foreground
accent / accent-foreground
destructive and its necessary foreground/state pairing
border / input / ring
sidebar surface/text/selected/hover/border roles
status-success, status-warning, status-danger, status-information, status-neutral
  with their own foreground and border pairs
```

Define complete light and dark values in `:root` and the existing `.dark` mechanism, including every consumed surface. Audit assembled CSS before treating a seemingly missing variable as a defect. Reuse the initial neutral VibeEasy palette and brand; only make small justified contrast corrections. A Sentry-purple theme is not requested.

Keep role values and their state colors together. Do not derive semantic success/error from the brand hue. Transparent shadows and hover overlays still affect contrast; their meaningful color values have the same owner. Brand illustration/SVG asset colors remain explicitly owned by the brand assets, not a reason to recolor logos automatically.

`style.css` imports values and maps them once using supported Tailwind v4 directives. Where utilities alias regular CSS custom properties, retain `@theme inline` semantics. Do not put `@theme` inside `.dark`, broadly reset all Tailwind namespaces, maintain matching color objects in TypeScript, or create an additional tailwind.config palette. Verify the installed version rather than copy an example from a different major.

The normal Button treatment uses `bg-primary text-primary-foreground`, not `text-white` plus an implicit image overriding the token. No current action warrants a gradient variant; unused button-gradient values were removed while brand assets remain independent. Add an explicit brand treatment only for a justified actual usage. Do not scatter raw HEX/RGB/OKLCH values or `bg-blue-*` brand decisions through feature components.

### Human editing workflow

1. Edit the relevant **background/foreground and interaction-state pairs** in `packages/ui/theme.css`, in both light/dark sections. Ordinary primary actions use `primary`, `primary-foreground` and `primary-hover` without a React edit. Navigation may have an independent selected role.
2. Run `corepack pnpm --filter @vibeeasy/control-panel dev:design-system` and open `http://127.0.0.1:5174`. Inspect primary/secondary controls, focus, popovers, statuses and composed samples; use Dark preview to check both appearances. See [the local workflow](local-development.md#offline-design-reference) for shutdown and port conflicts.
3. Verify contrast and keyboard states, then run `corepack pnpm --filter @vibeeasy/auth ui:build`, `corepack pnpm --filter @vibeeasy/auth ui:check` and `corepack pnpm --filter @vibeeasy/control-panel build`. Auth generation also embeds the shared theme in script-free loading documents. A palette edit does not itself justify cloud provisioning or recovery tests.

The shipped palette must be accessible. Arbitrary later human edits are not automatically guaranteed accessible; document exactly which pairs need rechecking. Do not build a runtime color picker or persist arbitrary color input in product storage for beta.

## 4. Tailwind and React component rules

Use utilities for contextual layout, static `cva` variants for recurring primitive treatments, and semantic tokens for global visual decisions. Local `className` and computed layout styles remain allowed; do not create wrappers solely to forbid them. Repeated full style recipes belong in one existing owner, not copied long strings across screens.

Tailwind scans literal classes. Write complete class names in variant maps, not `bg-${tone}` or interpolated size utilities. With the existing `source(none)` entry, each actual consumer's build must register the correct narrow `@source` paths, including shared package source. Do not solve missing classes with an unbounded safelist or scanning every monorepo fixture/customer artifact. Verify generated Auth CSS as well as the dashboard bundle.

Prefer existing primitive APIs and composition over new parallel Button/Input/Dialog wrappers. Preserve accurate native props, accessible names, refs, event handlers and Base UI's installed `render` composition contract. Avoid nested links/buttons. Style semantic links directly with the shared
`buttonVariants` recipe; Base UI Button enforces button semantics even when
rendering another tag. Use explicit variants and `children` or small named slots; no boolean-prop explosion or generic `as` framework built for hypothetical callers. Keep static definitions outside render where natural, but add memoization only for measured need.

Components remain pure renderers of supplied state unless they own an actual local interaction. Never mirror Router location, Query results or Form state into new effects/stores for styling. Theme changes and viewport changes must not reset forms, replace QueryClient, remount the working iframe or mint another preview capability. Portal content must inherit the same theme without a second ThemeProvider.

The existing `next-themes` owner remains responsible for the non-sensitive Light/Dark/System preference. Native Auth pages follow system light/dark appearance through compiled CSS media queries, including script-free transitions; the Auth build resolves the canonical dark palette and shared Brand utilities without copying color values. Do not add credential/appearance synchronization cookies or scripts that loosen CSP merely to match the SPA.

## 5. Visual scale and surfaces

These are approved VibeEasy starting values, not Sentry measurements or WCAG mandates. Express text/layout in scalable units where practical and preserve readable zoom/reflow:

| Role | Target |
| --- | --- |
| Page title | 24/32 px equivalent, semibold |
| Section title | 16/24 px equivalent, semibold |
| Body and ordinary desktop controls | 14/20 px equivalent |
| Metadata and rail label | 12/16 px equivalent, never essential low-contrast text |
| Spacing | Existing 4px-based scale: 4, 8, 12, 16, 24, 32 |
| Controls / panels | Approximately 6px / 10px radius, one shared owner |
| Main rail icon / utility icon | 20–22px / 18–20px visual size |
| Utility/touch target | At least 44px in the new shell, regardless of smaller icon |

Do not enforce desktop 14px on mobile text-entry fields when it causes browser zoom/readability defects; use the existing accessible input behavior and verify mobile. Focus rings need a tested opaque visible treatment, not merely an unverified translucent token.

Use canvas, bounded panel, floating surface and inset/control surface roles. Prefer separators/spacing to nested Cards. Reserve stronger elevation for overlays; subtle control relief may use a border/inset shadow and a small pressed treatment without layout shift. Transition only intended properties, keep motion short and honor reduced-motion/forced-color preferences. No animated sidebar width, gratuitous skeleton shimmer or `transition-all` added indiscriminately.

A wide workspace should use available space. Long reading content and forms remain bounded. Choose one layout owner for each width/padding; avoid shell max-width plus conflicting nested max-width/padding at every route. Do not stretch prose across a large monitor or constrain the live preview to an arbitrary reading column.

## 6. Navigation rail contract

Desktop uses a fixed **5rem (~80px) rail** in the shell's layout, not a hover-expanded 250px sidebar. The logo mark links to Projects at the top. Main destinations show an icon **above a visible label** in a roughly 4rem target. Bottom utilities use small visual icons with >=44px hit areas; the existing account menu retains Account, Security, Appearance and Sign out.

Use only real destinations available after 302. Projects and Guide are the current main entries; New Project stays an action in its established workflow, not a fabricated global product section. Do not add search/notifications/billing/team features or placeholder buttons to imitate the reference. Account/profile uses the existing icon or existing supplied avatar; no new profile fetch/service.

Maintain one typed route/label/icon/order definition at the route-aware owner for desktop and mobile. Presenters receive slots/data without importing features or doing network work. Use ordinary links in a labelled `nav`, not ARIA menu semantics for site navigation. Selection has text/shape/border as well as color; focus and hover are distinct. Decorative icons are hidden from the accessibility tree; icon-only utilities have a real accessible name.

Keep contextual breadcrumbs and feature sub-navigation in content. Do not add a permanent second sidebar. On narrow screens, use the existing Sheet pattern and a compact top header, rendered from the same destinations; no separate menu source, new navigation store or persisted collapse preference. At small viewport heights, both destinations and bottom controls remain reachable through an appropriate local overflow treatment.

Preserve current route-driven close/focus behavior, Escape return, account-scope reset and pending/unknown SignOutButton lifetime. Do not focus content on background refresh, appearance changes or every search update. Do not duplicate mounted private interactive trees just to hide one with CSS. Hidden mobile/desktop controls must not remain tabbable or create duplicate IDs. Keep one main landmark/skip target and route headings in logical order.

## 7. Page and state coherence

Retain every function delivered by Tasks 299–302. Record a route/state inventory before presentation changes; do not reuse earlier AI-first creation copy or reinstate removed account administration.

Projects: real table order/search/archive/cursor behavior, true-empty versus no-match versus error, preserved rows during refresh, real links and a single clear creation action. No invented totals, metrics, sorting, row actions or card conversion just for appearance.

Project workspace: shared Project identity and local Overview/Deployments/Settings links; Working/Private versus Live/Public remains Router-owned. Preserve canonical readiness, same-frame HMR, canonical canvas and authorized bookmark alias, link/copy gating and current-versus-pending release distinction. No style change may initiate compute, alter polling or replace a confirmed Live URL with a pending one.

Creation: reuse the completed Form/schema/state machine, selectable catalog and immutable capability rules. Do not insert another step, role or auto-submission. Pending, field/server errors and unknown outcomes retain their existing behavior.

Account/Security/Appearance and Guide: bounded readable sections, consistent headings/fields/messages/actions. Do not move private state to shared UI, revive social placeholders or invent recovery/settings controls. Essential errors remain inline, not toast-only.

Use canonical existing `StatusBadge`; features own domain-state-to-label/tone mapping and shared UI owns visual treatment. Decorative selected-nav styling does not infer business readiness. Initial loading, background refresh, empty, filtered-empty, error, permission failure and unknown mutation outcome remain distinguishable.

### Implemented dashboard content patterns

`apps/control-panel/src/components/shell/content.tsx` owns dashboard-only
presentation. `contentVariants` supplies wide page padding for the Projects
collection and selected-Project route, and a centered bounded form width for
creation and Account settings. The Project overview owns the post-creation
assistant handoff inside its existing wide content gutter. Its reading width supplies Guide’s single
page gutter and bounded column. The shell retains the single wide canvas limit; workspace
and canonical Working canvas remain wide. Database settings select a local bounded
panel within the selected-Project canvas rather than adding another page gutter.
Its existing SectionHeader/StatusBadge introduce the observed capability; a
separator and labelled facts distinguish permanent enablement, application code
and lazy Live storage before the primary action. Unknown and stale labels retain
visible meaning without color. No reversible switch or second settings layout
owner is added.

`SectionHeader` aligns caller-owned semantic headings with wrapping actions in
Projects, Working/Live, production summary, deployment history/detail and
Database settings. It accepts native header props and heading/children/action
slots; heading levels, focus refs and domain badges stay with the feature.
`panelVariants` supplies a restrained surface for production summary, deployment
detail and Database settings, and a dashed empty treatment for the two filtered
collection states and empty deployment history. The Projects collection composes its toolbar, table and continuation inside one local bordered surface; empty treatments lose their nested border, and full Project names/slugs wrap. This one-use composition adds no shared variant. Deployment history now uses the same collection anatomy in its own feature: header, records, inline read feedback and continuation share one surface. The production summary emphasizes confirmed Live and adds a quieter attempt column only when distinct data exists; phones stack it. History rows and six-step detail
stay explicit; detail groups labelled metadata below safe outcome/role feedback
and keeps step headings/statuses together in a static vertical ordered timeline
with decorative Lucide icons. It reuses semantic borders, surfaces and badges
without new tokens, motion or a shared timeline abstraction. No nested card
hierarchy or state renderer is needed. Loading,
refresh, errors and unknown mutation outcomes retain their existing feature
components and meaning. Account/Appearance and the flat Security composition use the same surface/header
recipes; Security retains a light divider between its explicit password and session
sections. Guide uses goal-oriented section headings and native progressive disclosure. Recipe summaries show their existing descriptions before expansion; the shared SetupDetails provides an opaque semantic focus outline and reduced-motion chevron for Guide and Project setup.
Copy/disclosure controls have 44px minimum height; long email/help text wraps.
The local reference uses actual header, setting-surface and empty-panel recipes
with synthetic content.

### Shared human credential pages

The native Auth and dashboard SPA use one bounded credential panel from
`AuthCredentialsLayout` and the same labelled fields. The shared frame uses
responsive gutters, a focusable brand link and a 28rem maximum width; credential
inputs, provider controls and the main action have 44px targets. A left-aligned
title and short purpose introduce email/password login or closed-beta signup.
Errors stay above the form, and the mode switch remains an ordinary visible,
keyboard-focusable link. Unsupported password-recovery and legal fragment links
are absent. Existing Apple/Google controls retain their order and selection path
but explicitly disclose that login is unavailable; this does not configure a
social provider. Customer application authentication is independent.

Auth's pure native document/credential rendering and unchanged document headers
live in `apps/auth/src/presentation.tsx`; routes import that owner. No client
entry, theme-sync script or new asset destination is introduced. Native pages
use their existing light default; the dark class is reviewed as a compiled theme
fixture, not a new preference mechanism.

### Native OAuth consent

The consent presenter uses the same bounded Auth frame. Labelled requester,
publisher (when supplied) and destination facts wrap in a description list; every
requested permission stays visible in a named section. A restrained semantic
warning surface retains self-registration and loopback warnings independently,
before adjacent 44px Approve/Deny buttons. Client facts remain escaped text,
without client links, logos, verification badges or extra scripts. The native
POST, hidden handle, exact decisions and server validation remain unchanged.

## 8. Local reference and validation

`apps/control-panel/design-reference/` supplies a small local-only reference using actual shared exports, dashboard shell/Table/Menu/Sheet/Skeleton presenters, synthetic text and a local TanStack Form. Its separate Vite config has no Cloudflare/Router plugin, public asset directory or environment-file loading. Theme preview toggles the existing root `.dark` class without persisting a preference. It is not a deployed `/design-system` route, an authentication bypass or another dashboard implementation. The production entry graph/assets must exclude its code, fixture data and debug controls. Do not merely hide its link. No external calls, DB, customer Project, real credentials or cloud startup should be needed to review a button palette.

The normal dashboard build rejects modules from the reference directory. Its own CSS registers only shared UI, dashboard primitives/shell and its entry; the product scanner is unchanged. The explicit `test:design-system` command reviews emitted dashboard/Auth assets and actual product SPA fallback paths after normal builds, then checks the compiled shell with owned HTTP fixtures, retained iframe/Form/account state and responsive keyboard navigation.

The reference covers changed variants/states and representative compositions; it grows with real shared additions, not every upstream library prop. Product data/behavior stays in feature code, and reference components are not imported by production. Use existing Vite/React/Playwright tooling, with a separate owned local entry/config only if needed; no new test framework or provider service.

Validate actual rendered light/dark themes, focus/keyboard, labels, long text, 320/375px mobile, desktop, 200% zoom and relevant reflow. WCAG 2.2 AA remains the target: normal text contrast generally 4.5:1, relevant non-text controls/focus 3:1, and non-color cues. Our 44px shell target is a usability policy, stricter than the 24px AA minimum with its exceptions. Automated checks supplement manual keyboard/visual review and do not certify every state alone.

Test changed public behavior and a few objective theme/build constraints, not thousands of primitive snapshots or exact Tailwind strings. No blanket ban on styling props. A focused negative fixture may prove a missing token/source export is detected; do not add a custom general CSS-lint platform. Existing structure/test discovery should include new focused checks without broad exclusions.

Use [debugging.md](debugging.md): selected local regression first, affected build/type/architecture proof next, required fresh full gate on the final candidate. Shared Auth presentation needs actual native/SPA form and generated CSS/CSP confirmation; a standalone gallery cannot establish auth correctness. No routine full cloud suite, physical reset or new provider fixture for palette edits. Task 359 records any narrowly justified hosted gap separately; no deployment is authorized by design planning.

## 9. Review and maintenance contract

A design change records: exact owner/consumers, existing component reused, tokens/variants added or removed, behavior preserved, viewed screen/state matrix, compiled-style evidence, focused tests and debug-residue cleanup. Update documentation in the same implementation when the current shell/token/build path actually changes. Keep completed historical task evidence intact.

Before adding an exception, try existing semantics/composition; if materially new, name it and give it a real owner. Do not copy a substantial recipe, select a different preset, add a speculative component catalogue, or weaken contrast/security to make an image resemble the reference. A shorter component count is not worth combining unrelated behavior.

## 10. Primary implementation references

Reviewed 2026-10-09; verify installed pins/source before relying on a current-site API. The local package declares Tailwind ^4.3.3, Base UI ^1.8.0, React ^19, CVA ^0.7.1 and shadcn ^4.21.0 at the baseline; the lockfile supplies exact versions. No upgrade is implied.

- [Tailwind theme variables](https://tailwindcss.com/docs/theme): CSS token/utility ownership, aliases and shared CSS.
- [Tailwind source detection](https://tailwindcss.com/docs/detecting-classes-in-source-files): complete static class names and bounded source registration.
- [shadcn theming](https://ui.shadcn.com/docs/theming): semantic foreground/background roles.
- [React props/composition](https://react.dev/learn/passing-props-to-a-component) and [state ownership](https://react.dev/learn/sharing-state-between-components): composition without copied state.
- [Base UI composition](https://base-ui.com/react/handbook/composition): render/ref/DOM-prop interoperability, not nested interactive wrappers.
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html), [navigation pattern](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-navigation/): observable accessibility, distinct from proposed pixel choices.
- [Sentry visual direction](https://blog.sentry.io/sentry-has-a-bold-new-look/): inspiration for hierarchy/affordance only, not a dependency or palette specification.

## Integrated presentation checks

The explicit `test:design-system` browser command compares resolved theme roles
with the canonical values file, checks selected text/essential focus contrast in
sRGB, reads real primary/hover, rail and portal colors, and exercises forced-colors
and reduced-motion focus. It also tests immediate Escape after reopening Account
through Appearance navigation/back; the retained popup restores trigger focus only
for same-route Escape when focus is still on the body/old popup. Another control's
focus and route-to-content focus remain respected. These selected measurements
supplement rendered/keyboard review; they are not a whole-page WCAG certificate.

Light muted text and the rail focus outline use stronger neutral values to meet
contrast against their actual backgrounds. Recheck these roles when editing the
palette, alongside primary/hover pairs, input/focus and each status pair.

Project creation uses feature-local controlled starter/context presenters and a
single 72rem/19rem responsive layout owner, with the existing SectionHeader and
panel recipes. Its content h1 replaces the small shell h1 with a breadcrumb.
Input and native Textarea share one field/focus/invalid/forced-colors style recipe;
Textarea keeps native line breaks and vertical resizing. The offline Fields
reference exposes the same Textarea, without importing product behavior.

The offline reference includes the actual feature-local Project agent setup with
synthetic public identity and multiline context. It uses shared copy/guide controls
and the local profile's canonical public MCP URL; it never connects or sends data.
Compact native radio choices are shared with Guide; provider eligibility and copy
failure text remain visible. These are platform setup controls, not generated-app
presentation or connection-status indicators.

Stage-aware Working composition uses the shared card/border/spacing roles for
the bounded setup panel, with Project identity and version links above it. Used
and unknown Projects retain the wide application canvas and compact optional
agent help; Overview removes redundant Your app and Working headings. Full-size
Working keeps its own heading. Setup remains a feature-local sibling of the
viewer and never changes generated-application styling or runtime state.

Canonical Working uses one wrapping status/inspection/help strip and a full-width,
viewport-responsive canvas; empty/starting/error explanations remain bounded.
Full-size navigation and its redundant headers are retired. The old URL is an
unadvertised, authorized history-replacing alias only. Live groups the confirmed
Public address and existing open/copy controls using panelVariants; current-versus-next
and failed-inspection truth remain owned by the feature. No shared token or theme
change is required for this composition.


Account/Appearance use the shared form width and surface/header recipes with a
single stable route outlet below wrapping settings links. Account is a compact
labelled email fact. Native Light/Dark/System tiles use decorative Lucide icons,
visible radio/selected-border cues and an offset focus outline; explanation text
belongs to each control's accessible description. The tiles stack at phone widths.
All surfaces and icons consume existing semantic roles from theme.css; no miniature
palette, nested theme provider, new token or customer-application styling is added.

Task 382 completes the post-368 remaining-view integration audit: actual compiled
consumer/native review, retained real-local security/navigation/frame/read behavior
and a fresh deterministic gate. Its task record labels synthetic/local/hosted proof
and representative accessibility limits; no theme, library, customer-template or
coverage change is implied.
