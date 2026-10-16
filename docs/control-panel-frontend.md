# Control Panel Frontend Architecture

## Planned backend simplification

515/516 remove Project archival controls, filters and lifecycle presentation while preserving access to existing Projects. The dashboard must keep account-scoped caches and truthful empty/error/loading states. 485/486 distinguish saved bytes, verification evidence and Live releases; no deletion control is added. See [514](../tasks/514-backend-simplification-plan.md) and [the queue](../tasks/README.md). These are planned supersessions: each owning task updates code and the current descriptions below together; existing human holds remain in force.


This document owns the control panel's required frontend conventions. Read it with [testing.md](testing.md), [configuration.md](configuration.md), and [code-architecture.md](code-architecture.md). Implementation runbooks belong in tasks, not duplicated here.

**Adoption status:** Tasks 99, 159, 161, 162 and 160 are completed. Task 159 established the CLI-generated UI, file routes, isolated TypeScript configs, shell fallbacks, and structural/UI tests. The UI now uses the `bIkeymG`/Vega preset. [Task 161](../tasks/161-control-panel-local-and-cloud-development.md) added local/cloud-backed startup and the sign-in Form correction; [local development](local-development.md#control-panel) owns the commands and data targets. Task 162 aligned sign-in validation: the dashboard form and Worker use `ControlPanelSignInSchema`, while the independently reachable Platform facade uses `SessionSignInSchema`, which shares credential rules and retains `rememberMe` and `callbackURL`. [Task 160](../tasks/160-control-panel-data-boundary-and-cache-isolation.md) established canonical HTTP errors, browser-safe shared configuration, query keys, and authenticated cache lifetime before Task 100.

Task 100 adds read-only Project discovery on `/` and a minimal selected-Project destination at `/projects/<public Project ID>`. Search lives in validated URL state; load-more uses server cursors and a separately keyed infinite query. Search changes reset pagination; reload rebuilds pages from the first cursor, while back navigation can reuse the current account's cached pages. Manual refresh, focus and reconnect reveal assistant changes. A successful fresh unfiltered first-page read with no Projects or continuation replaces the default landing with `/projects/new`. The mounted Projects view owns this decision inside SessionView; pending/error/cached observations, unused preload and unrelated routes cannot redirect. Creation observes the existing scoped query without another fetch and offers Guide as the empty-account exit. Search-empty remains separate from account emptiness; failures never become onboarding.

The separate canonical `ControlPanelAccount` resource exposes email only through Platform `GET /v1/control-panel/account` and the exact dashboard `GET /api/account` mapping. The existing Auth session capability supplies the email; the dashboard does not read auth tables. Identity stays PII-minimal. Both responses use no-store; the BFF forwards only the session cookie and discards internal fields, cookies and provider headers. Email lives only in the scoped private TanStack Query cache and visible Account setting, never storage, telemetry or reporting context. Logout/account replacement cancels and removes that query with all private state. Loading uses a compact skeleton, failures offer inline retry, and a 401 rechecks identity through the existing expired-session flow. Email is read-only; there is no profile editor.

## Authenticated dashboard layout

The pathless `_dashboard` route mounts the private layout across `/`, `/guide`, `/account`, `/account/appearance`, `/account/security` and `/projects/<public Project ID>`. SessionView retains identity verification, cross-tab refresh, cancellation, generation fencing and AccountScopeProvider; resolved identity replacement suspends old private rendering before paint. Navigation/account menus and private feature state live inside that guard and reset on account verification/replacement.

`app/dashboard-layout.tsx` supplies one typed Router-aware Projects / Guide definition, home link, contextual breadcrumb/title and account actions to the slot-based presenters in `components/shell/`. Desktop uses a fixed 5rem rail with the supplied gradient V mark, icons above always-visible labels and one bottom Account control. Narrow screens use a compact header with the text-only VibeEasy wordmark and the existing Sheet with the same links. Dashboard brand presentations select the shared Brand's text-only variant; standalone icons and the favicon use square, tightly padded assets that preserve the supplied V's proportions. The same Account trigger/popup moves through CSS; its retained SignOutButton keeps pending/unknown state across closing and resizing. Account, Security and Appearance remain real menu destinations. Project sections remain feature-owned; no sidebar preference or second sidebar exists. Links do not preload feature requests.

The content region supplies one main landmark and skip target on a centered card canvas capped at 80rem, beside the rail with one context strip above content. The shell owns the 5rem dimension once; the fixed rail has bounded vertical overflow at short heights while the document retains page scrolling. Project/app views and lists use the wide canvas, while Guide and Account settings retain narrower centered reading/form regions. The navigation uses semantic sidebar roles, a selected border/font cue and separate focus outline. Ordinary responsive changes use CSS without remounting feature content. An already-open mobile Sheet remains one modal across resize until dismissed; Escape returns to its visible trigger or the home link when that trigger is hidden. Successful pathname changes close menus and focus content; Escape returns focus to the invoking trigger. The retained Account menu explicitly targets its current trigger for focus return. Data refresh does not steal focus. Child route failures recover inside content without resetting every query or removing navigation. Public/session/root fallbacks continue using the independent public frame.

Project surfaces reuse the dashboard-local `components/shell/content.tsx` static
content/panel variants and `SectionHeader`. The collection has one heading/action
row above one bounded toolbar/table/continuation surface. Creation uses
one centered form width for both choices and initial catalog states. The selected
Project route owns its wide page gutter once; database settings use a bounded
panel inside it. Working/Live stay flat and wide; production summary and release
detail use the same panel rhythm, with explicit history rows and canonical steps.
Features still own heading levels, focus refs, safe errors and all domain states.

Guide selects the shared reading width with one gutter and consistent section
headings. Account settings select the shared form width with wrapping route links;
read-only email, Appearance and the flat Security form reuse surface/header recipes. Account presents sign-in context and a labelled Email description-list fact. Appearance uses three native radio tiles with decorative icons and accessible explanatory text, stacking on phones; changes apply immediately through the existing theme owner. Wrapping settings links remain above one stable Router outlet, separated by a quiet border.
Security separates Password and Other sessions with visible consequences, bounded password-manager fields and a secondary session action. Pending actions explain the overlap guard; labelled inline results distinguish confirmed success, rejection and unconfirmed outcomes while retaining Field/Input/Button and existing request owners. Guide
copy and disclosure controls provide larger targets and wrap long help content.
These presentation patterns own no Query, Form, Router or theme state.

Selected Account settings use an underline as well as `aria-current` and the selected surface, so selection does not depend on color. Closing popup transitions preserve focus that has already moved into a control on the new route. Working inspections retain the current canvas/state and announce Refreshing inline; a pending inspection never establishes Ready. Normal dashboard release guidance uses saved work and release language rather than checkpoint/runtime terminology.

`/account` presents a compact read-only email setting; `/account/appearance` provides Light / Dark / System choices, defaulting to System. `next-themes` owns persistence and system/cross-tab changes; localStorage contains only the non-sensitive `vibeeasy-appearance` preference, never private product/auth state. The app provider applies the class theme across routes and session changes. This client-rendered SPA makes the library's SSR bootstrap script inert through its supported script props; its effects apply the theme without loosening the dashboard's self-only CSP. Dashboard CSS owns browser color-scheme.

Projects use one feature-local read-only Table with fully wrapping Project links, secondary slugs, Active status, last activity and creation dates. The toolbar, records, inline failures and loaded-count continuation share a single restrained surface. Visible search/refresh controls have 44px targets; filtered-empty recovery uses the existing Router callbacks. The controlled toolbar navigates validated Router search state; `projectsQuery` and the common client retain scoped cancellable server reads. The footer reports only loaded unique Projects and continues the server cursor. Duplicate IDs retain first-seen order with later authoritative metadata; failed continuation retains rows and offers one cursor retry. The generated Table container owns labelled, keyboard-focusable horizontal scrolling on narrow screens; desktop keeps four columns; phones show lifecycle beside the full name/slug and labelled activity/creation dates within the identity cell. CSS hides the desktop date cells on phones; there is still one table and one link per Project, with no duplicate interactive tree. No local sorting, totals, row actions or per-row workspace/preview requests are implied.

`/account/security` provides password change and sign-out-other-sessions only. TanStack Form owns transient current/new/confirmation values and canonical security validation; confirmation remains UI-only. Password requests bypass Query mutations so credentials never enter mutation history. One submission blocks duplicate and overlapping security actions. Success clears fields and inspects identity/account; failure clears fields with safe inline feedback. Unknown password outcomes stay explicitly unknown and block blind resubmission; identity inspection cannot establish password truth. Other-session revocation inspects identity after an unknown result and permits a later explicit attempt. Route/logout/account teardown aborts requests and discards values/feedback; late results cannot update a departed account. The BFF maps exact security operations, forwards necessary cookies and safe operation correlation, preserves canonical upstream problems/references and otherwise returns safe responses. No session inventory, 2FA, email change or reset flow exists.

## Project workspace and deployment observation

The selected Project route owns the shared identity/lifecycle shell and
Overview / Deployments / Settings / Code navigation. Overview's validated Router
search selects Working · Private (`?app=working`, default) or Live · Public
(`?app=live`), preserved through refresh/history. Working summarizes existing
workspace state, source navigation and optional agent setup; it contains no app
iframe, preview startup/capability request or message protocol. The existing
account/Project query key and manual refresh render `unknown` as Unknown with
an explicit unconfirmed-state explanation, never Asleep. Optional role
uncertainty leaves a verified active source summary intact. The old
`/projects/:projectId/app` alias is deleted. See the
[workspace presentation contract](#ui-accessibility-and-project-workspace).
Live uses only the production query's confirmed current release for public open/
copy actions; queued or failed attempts cannot replace it. No current release
means Not published yet. Clipboard feedback remains local and resets when the
confirmed public address changes; failures link to Deployments.

`/projects/:projectId/deployments` owns the production summary and bounded history;
`/projects/:projectId/deployments/:deploymentId` independently inspects a release
and renders the canonical six steps in fixed order. Deep links and browser history
retain Project context. The existing shell breadcrumb returns to Projects; there
is no redundant feature-level All Projects link or placeholder Settings tab.

Deployment API modules validate shared public schemas plus requested resource
identity and complete step keys. Query options use account/Project/deployment
keys and propagate cancellation through the same-origin transport. Infinite
history uses server cursor page parameters, preserves first-seen order with later
metadata for duplicates, and never fetches all pages or invents totals. A failed
continuation preserves rows and offers one cursor retry. Manual refresh and the
existing focus/reconnect policy observe assistant changes. Production summaries,
loaded history pages and release detail refresh every five seconds only while
an observed release is queued, running, reconciling or awaiting cancellation.
TanStack Query owns the adaptive timers, disables background polling and cancels
reads on route/account teardown. Terminal state or a failed read stops its timer
after bounded read retries; stable or empty views retain normal focus/reconnect/manual refresh. The browser-safe query policy
owns the interval. There is no Deploy action, retry/cancel control, raw log or
provider identifier presentation; controls are deferred pending public
server-owned eligibility.
Status labels/tones remain owned by the deployment feature and shared StatusBadge.
On Deployments, “Live now” leads with the confirmed release, visible Live label,
selectable public address and existing open action. Distinct desired/latest
releases appear in a quieter adjacent area on wide screens and stack below on
phones; their headings are “Next attempt” / “Latest attempt”. Deduplication omits
repeated releases and an empty attempt column. A successful latest attempt alone
never establishes Live. Failed or reconciling attempts retain the current release;
failed background reads explicitly label the retained observation as stale.
Active subsection links have a visible underline and `aria-current`, with the
same Project identity/header across routes. History groups its heading, refresh,
records and loaded-count continuation inside one feature-local collection surface.
One native table keeps full public IDs and roles together, status and creation
date on desktop. Phones put the labelled creation date below status so IDs have
more space, hiding the desktop date column through CSS without another interactive
tree. Full IDs remain selectable links and dates wrap; the labelled
keyboard-scrollable container remains a fallback. Refresh/continuation failures
keep useful rows with explicit freshness/page-failure feedback and the existing
appropriate read retry. Release detail leads with the observed outcome and separate
Live/desired roles, safe failure or reconciliation guidance, full public identity
and labelled known timestamps. A static vertical ordered timeline keeps each
canonical step's label, decorative state icon and visible status together;
skipped, pending and unconfirmed states remain distinct. Missing timestamps are
omitted. Background read failure labels retained details as stale; refresh keeps
focus, and only the compact outcome badges announce status changes. There is no
progress estimate, animation, new timer or nested card. Long Project names/slugs wrap within the workspace. Presentation does
not infer state, introduce controls, or change refresh/focus semantics.

The dashboard Worker explicitly maps only production/history/detail GETs to
Platform REST. It forwards session cookies and cancellation, streams bounded
public results with no-store, and exposes no deployment mutation through this
read-only surface. PostgreSQL and DeploymentService retain business authority.

## Project creation backend

The Worker exposes exact `POST /api/projects` to Platform's cookie-session-only
`POST /v1/control-panel/projects`. It requires dashboard Origin and compatible
same-origin fetch metadata, parses `ControlPanelCreateProjectInputSchema` within
the shared byte ceiling and forwards only the session cookie and bounded JSON.
Authorization and caller identity/idempotency headers are discarded. Response
headers are limited to content type and BFF no-store/security headers; Platform
independently verifies the session and owns atomic initial capability admission.
A lost response is `inspect_first`: discover the existing Project by list/search/name
before retrying. Optional description text is validated by the shared contract and
persisted atomically with Project admission. `GET /api/project-creation` maps exactly to the session-only catalog, forwarding
only Accept and the human session cookie with no-store responses. Its shared
catalog includes explicit starter availability and capability support/inclusion.
The Query selection omits explicitly unavailable rows; older servers lacking those
additive fields retain their already-filtered catalog behavior. No client-side
choice grants authorization; Platform rechecks rights at admission.

`/projects/new` first offers two semantic navigation cards: **Let my AI set it
up** and **Choose the setup myself**. Both paths use AI for application development.
Router validates optional `method=ai|manual`; unknown methods fail safely. A
canonical legacy `project_id` takes precedence and is authorized before redirect.
The chooser and AI branch mount no starter catalog or creation mutation. AI reuses
the copy-only new-Project handoff, with no required name/idea/capability selection
or inferred connection/creation. Authenticated Projects reads remain result truth.
Only `method=manual` mounts the existing three-step Starter → Name/idea → Review
Form and authorized catalog. Each branch offers Back to setup choice; method
navigation focuses its heading. Draft abandonment uses Router navigation blocking
and native confirmation, including browser unload; cancellation retains fields
and step. Pending/unconfirmed creation cannot navigate back to another setup at
this route until the existing inspection flow resolves it. Leaving for another
page warns to inspect Projects; committed creation bypasses the draft blocker.
No method/provider/draft state is stored in browser storage; session teardown
fences late results and drops transient state.
One content heading and informational progress sit above a bounded decision panel
and quiet responsive context column. Pure feature presenters receive catalog and
Form values; they own no mirrored selection/policy state. Native radio-card labels
exclude the separate Technical details disclosure. The optional idea uses native
multiline Enter behavior and the shared Input/Textarea semantic recipe. Review Edit
actions return to the same Form; included Database is explanatory text and only
optional Database is actionable. Catalog refresh preserves dirty inputs and blocks
removed choices/newly required Database until corrected. Explicit Continue from
Starter accepts its displayed required Database policy; a refetch alone does not
reset choices. Loading/error/empty
catalog states keep the heading and safe exit.
TanStack Query owns the scoped server catalog and creation mutation; TanStack Form
owns editable choices and shared name validation. Only catalog-selectable starters
render. Database defaults/required locking come from the selected catalog entry;
Accounts and Coming later entries are read-only copy, never request fields. App
signup is application-owned and starts open. The optional idea is bounded Form state mapped to the canonical Project description
in the creation command. PostgreSQL owns the saved text; authorized Project Query
data exposes it. Browser storage, URLs and reporting never contain it.
Pending creation blocks duplicate submission; safe errors preserve choices. Unknown
acknowledgements lock creation until explicit authoritative name search. A complete
empty search permits an explicit retry; a match offers inspection of the existing
Project without claiming creation success, and incomplete/failed searches remain
unknown. Route/account teardown discards the form and fences late results. Confirmed
server success seeds the existing account-scoped Project Query and replaces creation
with `/projects/<canonical id>`. The Project overview carries a concise announced
confirmation and the existing assistant prompt/Guide action without a receipt or
extra Open Project click. Post-commit routing failures offer a typed link to the
known Project and never unlock another create request.
One typed builder owns destination and compatible Guide/start copy. A small React
provider beneath verified, account-keyed SessionView and above sibling routes holds
only the canonical Project ID for a temporary creation acknowledgement. Query owns
all product data, including the saved description. Committed Router matches own
the acknowledgement's contiguous same-Project lifetime; unrelated navigation,
account/logout teardown, explicit clear or document reload discard it. Reads are
idempotent under StrictMode. Refresh/deep links use authorized identity and saved
description, or a generic prompt when absent, without an invented success announcement.
Legacy `/projects/new?project_id=…` validates the canonical ID, reads the authorized
Project and redirects with replacement; malformed/forbidden selectors remain safe
errors and never reopen creation.

## Guide and assistant setup

The authenticated shell keeps Guide discoverable on every Project page. New Project links to dashboard creation from populated Projects views. A verified empty default landing enters creation directly, with Guide/account utilities still available. `/guide` is the ongoing Start / Build / Live / Help destination; `/getting-started` redirects there. The dedicated Guide owns ongoing assistant setup and distinct new-Project and existing-Project recipes; creation leads directly to the Project with its current assistant handoff. Section anchors belong to the Router; assistant selection and copy feedback are local React state. Setup is disclosed on demand so recurring start/continue/change/review/live-check prompts stay discoverable. Choosing an assistant is transient React state, discarded with private rendering on session/account changes; it never records connection or completion truth.

Guide uses goal headings Create and connect / Continue and review / Release and
share / Troubleshoot under the retained Start / Build / Live / Help jump links.
The creation action and generic-versus-exact prompt explanation remain visible.
Recipe descriptions are readable in the closed native summary; only the selected
prompt expands into the existing CopyBlock. SetupDetails owns the shared opaque
focus outline and reduced-motion chevron for Guide and Project setup. Guide
honors a Router-selected section after session-gated mounting, without changing
the URL, moving focus or introducing stored scroll state. Hash changes, reload
and browser history retain the same canonical section destinations.

Guide and both Project handoffs show the same support note immediately above
assistant selection: VibeEasy officially supports ChatGPT and Claude. Other AI
assistants are not officially supported and may not work correctly. The choices
are ChatGPT, Claude and Other (unsupported); Gemini is absent from this shared
catalog. Other retains generic connection instructions. This is a UI support
policy, not a backend client restriction, account-availability guarantee or proof
of connection or authorization.

`features/getting-started/guides.ts` owns client-specific steps, documented availability, official source links and review dates. Verify official sources when updating this content; documented client capability is distinct from observed VibeEasy interoperability. Explain unavailable account/surface choices and offer another guide. Show the connection URL only after selecting a client; technical explanation and conceptual help use native disclosures. Copy actions handle failure inline and copy plain text only. Goal-oriented prompt recipes follow the shared [conversational playbook](agent-interface.md#conversational-start-save-and-handoff); connection is not creation intent, dashboard login is not assistant authorization, and runtime activity, saved development and publication remain distinct.

Project appearance comes only from the existing scoped, cancellable query with normal focus/reconnect/manual refresh. There is no onboarding polling, optimistic Project, localStorage completion flag or client authorization inference.

For manual setup, creation comes first. The authorized Project destination reuses a feature-local
`ProjectAgentSetup`: compact native single-selection radios, only the selected
provider's connection instructions, and an always-available exact Project prompt.
The same choices/instructions power Guide. Already connected hides explanations
and focuses the prompt; Show connection steps reopens them. Neither records
connection or development truth. Public Project ID and JSON-escaped name identify
the existing Project; optional JSON-escaped description is explicitly user context, never
authorization. Generic Guide recipes remain name-based. PostgreSQL and the authorized
Project Query own the description. Account/Project keys reset local selection and pending
copy feedback; prompt changes reset prompt feedback. Copy failure leaves readable,
selectable text and an announced manual fallback. No provider probe or runtime
mutation runs from setup. Official external links are fixed URLs with safe new-tab
attributes; opening one never transfers the idea or prompt.

The reusable `NewProjectAgentSetup` is a copy-only pre-Project handoff, separate
from exact-ID continuation. Both compose `AssistantHandoff` with the same provider
choices, instructions and CopyBlock; `project-prompt.ts` owns both prompt builders.
The new prompt needs no identity or form input: it asks for clear creation intent,
a check for an existing match, current included catalog choices, build/test and
local application testing and confirmed Live review. Both builders ask only missing product/appearance
questions, delegate routine technology, require source inspection and interaction
tests, and separate unverified work, queued updates and confirmed Live. Agents
may save and release stable work without another approval loop; prompt copying
performs none of these actions and never grants paid actions. Guide’s new-app
recipes reuse the ID-free builder; continuation reuses the existing-Project
builder, with ambiguity/read failure stopping replacement creation. Already connected hides explanations only. Consumers mount handoff
state within the private session/route lifetime; teardown resets provider selection
and fences clipboard feedback. The AI method on the creation route mounts this
component directly; the manual method retains the exact-ID post-create handoff.

## Product and trust boundary

The control panel is a React/TypeScript/Vite client-rendered SPA on Cloudflare Workers Static Assets with the Cloudflare Vite plugin. No SSR, React Server Components, browser IDE, terminal, or embedded LLM chat.

```text
browser → same-origin dashboard adapter → Platform REST → existing application services
```

`https://dash.vibeeasy.dev` is the only deployed human-facing origin. It currently connects to development Auth/Platform infrastructure; later production cutover changes server-side bindings/configuration, not this hostname. Local development may use localhost. No separate dev dashboard or browser environment selector.

The Worker handles `/api/sign-out` and `/api/identity` through the Platform session facade and Auth. Preserve host-scoped HttpOnly credentials, same-origin mutation checks, and independent Platform authorization. A route guard or cached identity is UX, not authorization. Never broaden cookies to `.vibeeasy.dev`, expose session tokens to JavaScript, or trust browser-supplied principal/provider identifiers.

The Worker provides same-origin `/api/sign-in`, `/api/sign-up` and `/api/sign-out` mutations; [architecture.md](architecture.md) owns their session/trust semantics. Unauthenticated private routes render a TanStack Form credential screen in place, retaining the selected route. `/signup` renders the SPA signup form. Both use canonical contracts, transient password fields and bodyless BFF success followed by identity inspection. Auth keeps native MCP/OAuth credential pages; both consumers supply their forms to one shared `@vibeeasy/ui` credential presentation without copying its card/social/footer/terms composition. Shared `AuthCredentialField` owns labels, input types, placeholders, autocomplete, required attributes, password help and the forgot-password link. Consumers bind values/events and validation errors; native OAuth submission and SPA session submission retain their respective transport semantics.

The dashboard adapter owns assets, credential transport, and explicit API route/method mappings only. Read-only `/api/projects` and `/api/projects/<public Project ID>` map to existing Platform REST operations; only session credentials are forwarded, product responses stream with `no-store`, and canonical error statuses are preserved. It must preserve canonical product response/error semantics, validate its transport boundary, and forward only necessary credentials/headers. No arbitrary URL proxy, provider/DB access, alternate Project-create rules, or second auth/business service. Authenticated identity/product responses are not shared-cacheable.

The dashboard and Auth reuse the same owned Vega Card, Field, Input, Button, Label, Separator, Brand and AuthLayout from `packages/ui`. Existing dashboard import paths re-export those primitives; the package owns editable light/dark values in `theme.css`, Tailwind aliases/base rules in `style.css`, and exact brand assets. Auth credential/consent headers use the dashboard's wordmark-only Brand treatment at the same size, with the shared light/dark assets. Other dashboard primitives stay local. This extraction has two real consumers and contains presentation only, no identity, continuation, Router, Query or provider logic. Auth compiles that stylesheet with the pinned Tailwind/Vite tooling and checks its generated CSS/font/brand asset module during typecheck. Dashboard public brand files are checked against the canonical assets during that generation check.

Auth owns email/password verification, signup and closed-beta admission. The Apple/Google placeholders and legal destinations remain unconfigured. Dashboard placeholders report unavailable locally without submitting credentials. Identity outages retain safe recovery. Login and logout stay in the SPA; network/contract failures require authoritative identity inspection before another mutation. Background refetch alone never replaces the authenticated shell; resolved session/account transitions still fail closed before paint.

## Required stack and dependency policy

| Responsibility | Required choice |
| --- | --- |
| Runtime/build | `react`, `react-dom`, `typescript`, `vite`, `@vitejs/plugin-react`, `@cloudflare/vite-plugin` |
| Routing | `@tanstack/react-router`, `@tanstack/router-plugin`; file-based typed routes |
| Server state | `@tanstack/react-query` |
| Input-submission forms, including sign-in | `@tanstack/react-form`, shared Zod validators and shadcn Field primitives |
| Validation | `zod`, `@vibeeasy/contracts` |
| Shared configuration | Browser-safe exports from `@vibeeasy/config`; Node/operator entry points stay outside the browser graph |
| Shared UI-only state | `zustand`; use only when state genuinely spans components |
| UI/styling | Tailwind plus CLI-generated shadcn components and the selected preset's dependencies |
| Icons/notifications | `lucide-react` as the default icon owner, `sonner`; resolve any preset icon choice explicitly, not two competing icon systems |
| Dates/render recovery | `date-fns`, `react-error-boundary` |
| Focused UI tests | Vitest, Testing Library React/DOM/user-event, `@testing-library/jest-dom`, MSW, an explicitly configured DOM environment |
| Browser journeys | Existing Playwright ownership; do not install a competing browser test framework |

The core stack must be installed/configured by the foundation tasks, not silently omitted or replaced. Installing Zustand does not require an empty store; Form must own real input-submission forms, not a demo or unused import. Use the repository package manager/version policy, direct dependency declarations, compatible peers, and committed lockfile. Record versions researched during adoption. Do not upgrade the whole monorepo incidentally.

Approved **on-demand**, not day-one: Query devtools (development-only), TanStack Table for genuinely rich tables, TanStack Virtual for measured large lists, `next-themes` for a real theme preference, `cmdk`/`vaul` when selected primitives need them, `react-resizable-panels`, `@dnd-kit/core`/sortable, `react-dropzone`, `recharts`, `react-markdown`/`remark-gfm`, `shiki`, and `motion` when an actual feature justifies them. Markdown remains untrusted; arbitrary HTML is off. Prefer CSS transitions first. Accessibility tooling such as `@axe-core/playwright` is allowed; coverage tooling follows existing root ownership.

`better-auth/react` is conditional on the existing auth topology, not required to replace native secure form POSTs. Native auth POST remains a transport option after Form validation, never an exemption from it. Sentry uses the restricted manual client and single reporting seam documented below. No browser analytics SDK by default.

No competing state/router/form/request stack: Axios, Redux, React Router, React Hook Form, Formik, SWR, MobX, generic XState, tRPC/GraphQL client, CSS-in-JS, Next.js/Remix/TanStack Start, DI/container/repository frameworks, generated SDK frameworks, or query-key-factory dependency without a reviewed concrete need. Storybook, Monaco, and CodeMirror are not MVP dependencies.

## shadcn and design-system ownership

**Keep shadcn's design language; allow design judgment; prefer reusable decisions.** The selected `bIkeymG`/Vega preset and canonical primitives are the foundation, not immutable generated output. Components are owned source and may be adapted to product needs.

Use the CLI to add missing primitives inside `apps/control-panel`, reviewing changes to existing source and dependencies:

```bash
cd apps/control-panel
pnpm dlx shadcn@latest add <needed-components>
```

The existing preset was applied with `pnpm dlx shadcn@latest apply bIkeymG --yes`. Do not rerun preset initialization for ordinary UI work. Inspect the actual CLI/base configuration, keep one canonical `cn` utility and aligned aliases, and commit source/configuration/lockfile changes. CLI generation is a starting point, not an instruction to overwrite working customizations; no second app, blanket overwrite or `add --all`. `@latest` is an explicit authoring action, not CI regeneration.

Use this preference order, without forcing abstractions for trivial adjustments:

| Need | Preferred owner |
| --- | --- |
| Existing treatment fits | Existing component variants, sizes and composition |
| Contextual layout or modest presentation | Small local classes/styles in the owning component |
| Recurring primitive treatment | Named variant in the canonical `components/ui/` component |
| Homogeneous repeated UI differing primarily by data | Typed readonly data structure plus one shared rendering composition |
| Repeated product composition/behaviour | Feature component; promote to shared components only when genuinely shared |
| App-wide visual choice | Semantic theme tokens or shared component defaults, with affected-usage review |

### Data-driven repeated UI

Prefer data-driven rendering when several elements share the same structure, behavior, accessibility semantics and styling and differ primarily by data. Good candidates include provider buttons, navigation entries, tabs, setup choices, status options, repeated actions and feature cards.

Represent the meaningful differences as a typed readonly structure and render the shared composition from that structure. Derive literal unions from the data when that removes a second source of truth. Stable React keys must come from the item's semantic identity, not array position.

Keep explicit JSX when items have materially different behavior, layout, state ownership, loading/error treatment, accessibility requirements or composition. A primary submit action beside a cancel link, for example, is not automatically a collection merely because both are controls.

Do **not** abstract for line-count reduction alone. If a configuration object starts carrying JSX fragments, arbitrary callbacks, many per-item booleans or conditional rendering flags merely to reconstruct otherwise-clear markup, prefer direct composition or a real feature component instead. Do not introduce generic renderers, schema-driven UI engines or speculative template frameworks for ordinary React screens.

The intended progression is:

```text
same primitive treatment
→ props / canonical component variant

same repeated composition, different data
→ typed readonly data + map()

substantial composition reused by multiple consumers
→ feature/shared component with a clear owner

materially different UI or behavior
→ explicit JSX
```

This rule applies to authoring structure, not only runtime rendering. For example, a fixed list of OAuth providers should normally have one typed provider definition consumed by the repeated button composition rather than duplicated button markup and a separately maintained provider-name union. Preserve provider-specific behavior explicitly when it becomes genuinely different.

Local `className`, `style` and `cn` usage is allowed. A wider dialog, horizontal CardHeader, useful hierarchy or responsive spacing need not become a wrapper or request for approval. Prefer semantic tokens and the existing spacing/type/radius scales. Repeated substantial style recipes should converge on one owner; unrelated elements sharing a utility class do not automatically need an abstraction. Do not create an `AppButton` layer or a new design-system package merely to hide overrides.

Edit canonical primitives when that is the appropriate shared owner, preserving their composition APIs and accessible behaviour. Avoid competing hand-built Button/Dialog/Input implementations, per-page restyling of every state, escalating `!important` patches, and broad ancestor/global selectors that unexpectedly affect unrelated controls. Review focus, disabled/error states, contrast, mobile behaviour and representative consumers when changing a shared default or variant.

Routine design and accessibility improvements within the task's scope do not require separate approval. Replacing the preset/base library, brand palette/wordmark, or explicitly requested layout does. Preserve the chosen dashboard-01 arrangement and brand direction while adapting official block source to our routes/features/shell; do not import its demo framework, data or directory structure as architecture. This guideline supersedes older blanket no-restyling clauses without reopening completed tasks or expanding in-flight scope.

Status presentation uses the shared `@vibeeasy/ui/status-badge` composed from the canonical Vega Badge. Its five tones are `success`, `warning`, `danger`, `information` and `neutral`; `packages/ui/theme.css` owns their light/dark background, foreground and border tokens. Features own typed readonly domain-state → label/tone mappings, while shared UI owns tone → visual treatment. Projects maps Active/Ready to success, Asleep/Stopped to neutral and unavailable development observations/errors to danger. Loading remains a skeleton/status announcement, never a guessed state. Visible labels always carry the meaning without color, and long labels wrap instead of truncating. Ordinary tags and informational copy do not become semantic statuses.

The default shared Button is solid `primary` / `primary-foreground`, with editable
`primary-hover` in both appearances. No action currently uses a brand gradient;
the V assets retain their own colors. Existing variant names and native/Router
link composition remain unchanged. Opaque `ring` focus treatments and `input`
borders are shared semantic roles; Button/Input/Badge transitions name only their
intended properties and respect reduced motion. Destructive Button/Badge/Alert
reuse the danger fill/text/border trio; Field errors retain `destructive` text.

| Shared role | Presentation owner |
| --- | --- |
| Primary action, including styled Router links | Button / `buttonVariants`, primary pair and hover token |
| Secondary, outline, ghost and link actions | Existing Button variants and semantic surfaces |
| Destructive action/tag/feedback | Button / Badge / Alert, status-danger trio |
| Credential/control boundary and keyboard focus | Input / Button / Badge / Field, input and opaque ring tokens |
| Passive panel | Card, card pair and border token |
| Domain status | StatusBadge, five status trios; feature owns label and announcements |

The quiet background-surface top bar remains until the navigation task lands.

The committed `src/routeTree.gen.ts` is generated by the TanStack Router Vite plugin from `src/routes/`. Keep it for typechecking from a clean checkout; edit route files and regenerate through the build, never edit the tree by hand. shadcn CLI 4.21.0 decoded `bIkeymG` as Vega, neutral tokens, Lucide icons, and Inter; Base UI remains selected in `components.json`. Field and Label have narrow Biome suppressions where caller-provided association or layout roles are not visible to the rule. Source customization does not justify broad lint suppression or incompatible fonts/assets under production CSP.

## Structure and package boundaries

```text
src/
  app/                 router, QueryClient, providers, top-level fallback
  routes/              typed routes/search schemas, composition, light preload
  features/<feature>/  api.ts, queries.ts, mutations.ts, components/
  components/ui/       canonical shadcn primitives and reusable variants
  components/shell/    navigation, page layout
  lib/api/             client.ts and normalized errors.ts only
  lib/query/keys.ts    typed key factories
  lib/errors/          safe UI mapping and one unexpected-error reporting seam
  lib/env.ts           validated public build-time input
  state/               genuinely shared UI-only state, when needed
  main.tsx             bootstrap only
```

**One API-operation owner:** `features/<feature>/api.ts` owns REST paths/request building and selects shared response schemas. `lib/api/client.ts` owns fetch transport and executes validation. Do not also create `lib/api/projects.ts` or duplicate validation/fetch logic in screens. Validated native auth POSTs retain the existing same-origin transport boundary.

Dependency direction: route/screen → feature query/mutation → feature API → common transport. Feature components own presentation/local interactions; query modules own options; mutation modules own invalidation and recovery. Shared UI/lib modules do not import feature internals. No frontend controllers, use-cases, view-model frameworks, service locators, or speculative empty modules.

Import public package exports, not `packages/*/src` paths or sibling applications' internals. Browser code must not import DB/provider/Auth-server/Worker/Node implementation. Separate browser, Worker, and tooling type environments; all extend the repository base without weakening strictness, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, or `verbatimModuleSyntax`. Generated Worker ambient types must not make server globals appear valid in React. Match TypeScript/Vite/CLI aliases and generated route-tree conventions.

## State ownership and navigation

| State | Owner |
| --- | --- |
| Identity and product/server data | TanStack Query, validated server truth |
| Project selection, search/filter, meaningful pagination, shareable tabs | TanStack Router URL/search state |
| Form values/validation/submission | TanStack Form |
| Component-local non-form interactions | React state |
| Shared non-route UI preferences | Zustand |

No query-data copies in Zustand, effect-based fetch waterfalls, manual URL parsing in screens, or hidden current Project. Route/search inputs use shared schemas where semantic contracts exist; UI-only search schemas stay local. Use typed links/navigation and stable public Project IDs. Back/forward, refresh, deep links, not-found, and safe internal post-login return navigation must work. Router preloads reuse Query options rather than maintaining a second product cache.

### Form contract

All input-submission forms, including sign-in, create and rename, use TanStack Form for values, field metadata, validation and submit lifecycle. No parallel React/Zustand values/errors/pending mirrors, custom form engine, HTML-only validation or unused library import. Fieldless actions such as sign-out and Router-owned search/filter navigation do not require an artificial form engine. An extracted sign-in component keeps `useForm` unconditional and scoped to the form.

Shared Zod input schemas own semantic rules. Pass them directly to the pinned Form validators API through supported Standard Schema integration, without a resolver package or duplicated regex/limits. Compose UI-only fields locally from shared schemas. Missing shared input contracts belong at the existing transport boundary, not in a browser import of the backend SDK. Sign-in validates the accepted credential shape, not signup password policy; never trim or transform passwords.

Wire `form.Field` value/change/blur, stable names/IDs and autocomplete to canonical Field/Label/Input/Description/Error primitives. Use associated `aria-invalid`/`data-invalid` states and shared error presentation rather than separate per-form styling recipes. Validate on submit, show useful blur/correction feedback without initial untouched errors, and focus/identify invalid fields accessibly. Native constraints may supplement but cannot replace Form or bypass the agreed inline-error UX; `canSubmit` alone is not proof untouched values are valid. Map supported safe server field errors into Form metadata and non-field errors into an inline summary; do not parse messages or invent field detail absent from the contract.

Click and Enter use one semantic submit path through `form.handleSubmit`. Await the feature mutation promise where applicable and derive pending state from supported Form/Query subscriptions, not copied booleans. Prevent duplicate sends while pending; server convergence remains authoritative and unknown outcomes require inspection, not replay. Keep useful non-secret input after recoverable errors where the transport permits, clear passwords on failed auth/teardown, and discard scoped form state on account changes. Background refetch must not reset dirty forms.

Form schema validation does not supply transformed output: explicitly parse at submission/API serialization when conversion is part of the contract. Only a successfully validated input-submission callback may hand data to its existing same-origin transport. Dashboard credential forms use TanStack Form and canonical shared schemas; Auth’s script-free native forms validate the same schemas server-side. Shared presentation has no form/transport dependencies. Await one mutation per submit and block duplicate click/Enter sends while pending. Passwords remain transient form data, never Query caches/mutation history, storage, URLs, logs or telemetry. Backend validation/authentication remains mandatory.

Use narrow supported field/subscription APIs and the real sign-in form as the reference. Do not introduce a schema-driven form renderer or wrappers around every primitive. Further abstraction requires demonstrated repetition.

## HTTP, contracts, and configuration

Native `fetch` lives in the shared browser transport. Requests stay same-origin, carry only supported credentials, and propagate `AbortSignal`. Feature operations choose canonical input/output schemas from `@vibeeasy/contracts`; every product JSON response is `unknown` until parsed. No `as Project` network casts, handwritten semantic DTO copies, or failed-parse-to-empty fallbacks.

The client distinguishes HTTP/canonical API errors, network failures, cancellation, and response-contract failures, including unexpected non-JSON bodies. UI mapping uses closed codes/retry/next-action semantics, never error-message substrings or arbitrary executable recovery instructions. Components never render raw provider/schema/transport messages. Preserve safe error/operation IDs for support.

One semantic value has one owner:

| Value | Owner |
| --- | --- |
| Public IDs, input limits, response/error contracts | `@vibeeasy/contracts` |
| Deployment coordinates, approved frontend timing/freshness defaults | Typed browser-safe configuration boundary in `@vibeeasy/config` |
| Query identity/invalidation prefixes | Frontend key factories |
| Visual tokens | Shared theme based on the selected preset; customization follows the design-system guideline |
| Local wording and trivial implementation details | Owning feature/module |

No scattered debounce/poll/retry/stale/retention numbers. Classify defaults through [configuration.md](configuration.md); not every named value needs an environment variable. Keep query keys out of the backend contracts package. Read `import.meta.env` only at the public configuration seam; no secrets in `VITE_*`. Browser exports must not transitively include `load-node`, filesystem/process/Doppler tooling, or provider secrets. Prefer server bindings so the browser needs no upstream environment coordinates.

## Queries, mutations, and authenticated cache lifetime

Define all keys in `lib/query/keys.ts` and all reusable operations with feature `queryOptions`/`infiniteQueryOptions`. Screens, preload, invalidation, and cache writes reuse them. No inline `['projects', ...]` or copied timing options in call sites.

Keys include every result-changing input: validated authenticated scope, Project ID, filters, and applicable pagination identity. Normalize filters once without changing backend search semantics. Finite/infinite result shapes have separate keys; infinite page cursors travel through `pageParam`, not a new query key per page. Reset pagination when filters change. No previous-account placeholder data.

Maintain one stable QueryClient for the active authenticated lifetime, injected through app providers. `staleTime` controls freshness; `gcTime` controls inactive retention, not auth isolation. Do not retain the shell's global `gcTime: 0` for product data without an explicit policy. Query cancellation must reach feature API/client/fetch; debounce alone is not race protection.

Reads may retry only appropriate transient failures with bounded policy. No automatic auth/permission/validation/contract-error retry. Mutations default to no automatic replay; canonical per-operation semantics govern exceptions. An aborted browser wait is not server rollback. Unknown outcomes require authoritative inspection before another mutation. No optimistic fake Projects or caller-manufactured idempotency ceremony.

After successful mutations, use authoritative results and narrowly invalidate affected scoped keys. Assistants also mutate Projects: refresh on focus/reconnect and offer manual refresh; bounded polling is only for a genuine waiting state, stops on navigation/logout/disposal/terminal result/deadline, and does not run hidden indefinitely.

Before private caching, identity must supply a minimal server-verified public principal or equivalent safe discriminator; a boolean cannot distinguish accounts. Scope is not a credential or authorization proof. On logout, confirmed expiry/identity change, or an auth-invalidating response: suspend private views/observers, cancel reads, discard private Query/mutation/form state, reset route/preload state as needed, and prevent late old-scope callbacks from updating the new view. Revalidate identity on relevant focus/auth events; define cross-tab handling without broadcasting credentials. Do not misclassify a service outage or resource-specific 403 as logout. Failed sign-out is not confirmed logout.

No persistence of authenticated Query caches in localStorage/IndexedDB for MVP. Test A→logout→B and delayed responses, not merely a login screen.

The identity response carries a stable opaque `accountScope` from the server-verified Principal. Feature mutation callbacks use `useAccountScope().isCurrent()` before cache writes or notifications. The guard closes while identity is being rechecked, and cross-tab broadcasts carry only an invalidation signal. The dashboard does not claim instant detection of a server-side account change that produces no browser event.

## Errors, recovery, and Sentry

Expected API/validation failures stay inline near the owning feature/form. Route loader/render failures use TanStack Router recovery; a small outer `react-error-boundary` fallback protects the app/provider shell. Add local boundaries only for independently recoverable regions. Boundaries do not replace async request/event-handler error handling.

A render error must not blank all navigation unnecessarily. Retry resets the relevant Query error state and route boundary together; it never automatically replays a mutation. Fallbacks expose safe retry/navigation/reload actions and work without the failed feature or reporting service. Use one unexpected-error reporting function with allowlisted context, not a telemetry framework or competing capture hooks. Cancellation and ordinary form errors are not crash reports.

Route, outer-render and session fallbacks share a provider-free heading,
explanation and action presenter. Their owners choose safe copy, heading level and
recovery; the presenter never interprets errors or selects retry policy. Public
fallbacks contain one main landmark and no private navigation. Private child errors
retain the shell. Recovery controls have 44px minimum targets; explanations announce
errors without moving focus. Reporting exceptions are contained at render boundaries,
so the original safe failure and explicit recovery remain available. Feature read
errors stay inline, and unknown writes keep their feature-owned inspection path.

Task 112 connects `reportUnexpectedError` to an isolated official Sentry React/browser client initialized once at bootstrap. App/route boundaries and terminal QueryCache/MutationCache callbacks call this sole seam. A WeakSet suppresses repeated exception objects across owners. Canonical server-owned problems, ordinary transport/read interruption, input validation and cancellation stay quiet; browser-owned invalid JSON/output contracts are reportable, including inside an inspect-first mutation. Query reporting runs after retries rather than per observer. Removed entries, stale private query scope and mutations settling after account change are excluded. The only manually enabled integration is LinkedErrors; the reporter first copies selected exception evidence with bounded traversal and targeted credential/URL redaction, without modifying caught objects. Cycles and omitted causes/children carry explicit incomplete markers. No global error handlers, automatic sessions, DOM/console/network breadcrumbs, tracing, Replay, logs, metrics or user identity are installed. SDK 11 data-collection controls disable every private category, and outbound events are reconstructed with useful bounded redacted exception messages/types, ordered cause/aggregate relationships, boundary, release/environment and same-origin compiled asset function/line/column coordinates/debug IDs only. Ingestion fetches omit credentials and referrers; recovery is independent of initialization/transport failure. Local/test builds omit ingestion. Task 111 owns server capture. No credentials, raw bodies, customer source/prompts, full query strings, or signed preview links in events/breadcrumbs. Source-map credentials stay in CI; production maps are not publicly served by default. Replay/analytics require explicit privacy approval. Reporting failures never replace the original UI outcome.

Dashboard events include only an explicitly empty `user.geo` privacy marker,
without identity/IP data. Hosted Sentry/Relay otherwise enriches events with
connection-derived location even when SDK `infer_ip` is `never`. Official Relay
normalization and a focused real-ingestion contract establish that the empty geo
prevents enrichment; no `setUser`, fake identity/IP or project-settings permission
is required. This marker is reconstructed rather than copied from scope data.

## UI, accessibility, and Project workspace

Every data surface distinguishes initial loading, success, true empty, search-no-match, background refresh, initial failure, permission/terminal failure, and unknown mutation outcome. Keep useful data during a same-scope background refresh; never show onboarding for a failed request. Use stable layout/skeletons, one obvious primary action, concise outcome-oriented copy, and inline recovery. Sonner supplements transient confirmation, not essential errors or next steps. Authentication alone is not workspace readiness; runtime activity, saved checkpoint, and production publication remain distinct.

Target WCAG 2.2 AA: semantic links/buttons/headings/landmarks, labels/descriptions, visible focus, keyboard navigation, dialog focus return, non-colour status cues, and useful loading/error announcements. Support narrow-screen reflow and zoom, reduced motion, and focus not hidden by sticky/overlay UI. No hover-only action or pointer-only interaction. Use existing sizing/composition where suitable; improve targets, contrast and responsive behaviour through appropriate local or shared changes when needed. Accessibility fixes do not require approval merely because appearance changes; preserve the design direction and report a genuine unresolved conflict. Automated axe checks supplement keyboard/browser review.

Project content is primary once Projects exist. A verified empty default landing
enters the existing dashboard creation form directly. Search/filter emptiness and
failed reads remain distinct. Guide retains assistant setup, recurring prompts
and Working/Live guidance. Choosing/copying instructions does not establish a
connection or development history. Humans may choose AI setup to delegate included Project creation, or create
manually and give their assistant the exact existing-ID prompt. Confirmed creation opens the canonical Project directly with its assistant
handoff and concise announced acknowledgement.

Projects uses the shell title with concise feature context, a dominant search filter and secondary refresh controls. Initial loading preserves table geometry with decorative skeletons and one status announcement; background refresh retains real rows and does not move focus. Search-empty offers filter recovery; failed reads never render account onboarding. The loaded count describes retrieved rows, not an account total. The semantic table retains server order, real Project links and a keyboard-scrollable region on narrow screens.

Selected Project identity shows name, slug and Active status together.
Overview retains URL-owned Working/Private and Live/Public views. Working is a
read-only development workspace summary with scoped status reads, explicit
Checking/Unknown/error states, Source code navigation and a Review Live link.
It has no application iframe, preview start/capability requests, message listener,
readiness polling or old `/projects/:projectId/app` alias. Passive refresh, focus,
reconnect, help, theme and viewport changes never start compute or publish work.
A ready workspace means compute is active; it does not establish application
readiness, tested changes, saved source or a successful release.

The selected route shares its authorized Project query with Working through the
existing feature-local context. Explicit not_started history opens agent setup;
started and unknown history retain compact optional help. Focused setup survives
history updates and teardown cancels scoped reads and discards late results.
Live continues using canonical current/desired/latest production resources. Only
a confirmed current release supplies its public open/copy link; pending/failed
attempts remain separate and cannot replace a previous confirmed release. With no
release, Live shows an honest unpublished state without automatic deployment.
Manual checkpoints retain their current durable-save/release meaning.

Tasks 506–512 removed the dashboard preview, fixed local auth, preview API/status,
native ingress, template bridges and configuration. Task 513 records matched
development publication, exact resource retirement and backend/provider acceptance. The
dashboard has no compatibility caller for those backend operations.

Test built assets under actual Worker headers/CSP, including fonts, portals, styles, and navigation. Keep CSP/header generation single-owned; no blanket script/CSP relaxation for a component. Browser-only network destinations require an explicit allowlist when introduced. Support a safe recoverable stale-deployment/chunk-load failure without repeated auto-reloads or silent loss of form input. Prefer route-level lazy loading for substantial features; devtools/optional heavy packages stay out of the initial production bundle. Measure before adding virtualization or memoization ceremony.

## Proof and enforcement

[testing.md](testing.md#control-panel-tests) owns the test strategy: a small set of behavioural UI tests plus real browser→BFF→Platform/Auth/database journeys. HTTP fixtures are not backend integration proof. No tests for unchanged generated primitives, hook internals, CSS strings, giant DOM snapshots, or coverage targets that incentivize boilerplate.

Task 159 gates enforce control-panel `.ts`/`.tsx` and test discovery, browser/server import separation, package exports, shared TS strictness, required dependency/CLI config, and hook/accessibility lint. Task 160 extends the same checks for scoped keys/options and centralized browser fetch/env access. Use positive and negative fixtures; avoid brittle source-string tests and broad generated/test directory suppression. CI tests committed outputs, not regeneration from `@latest`.

Automate objective engineering constraints; review design quality in the rendered application. Styling props, custom variants, token edits and modified CLI components are not violations by themselves. Do not use byte-for-byte preset snapshots or blanket class bans as a substitute for consistency. Check appropriate ownership/reuse and affected desktop/mobile screens, including representative consumers of shared changes. Add focused behaviour/accessibility regression coverage when shared behaviour changes; do not build a new visual-testing framework for ordinary UI work. Report a conflicting legacy guard rather than weakening unrelated security/contract checks.

Prove actual Form use through invalid input/no request, inline correction, one valid click-or-Enter submission, pending duplicate prevention and safe server failure/reset. Package installation and form attributes alone are insufficient evidence.

Root commands must actually include the new deterministic tests/checks and production build validation. Keep remote cloud checks explicit. Record the real CI trigger status; manual-only CI is not automatic protection and its repair remains separately owned.

## Sequence and references

```text
99 (completed auth) → 159 (completed foundation)
→ 161 (developer startup + preset/Form corrections) → 160 (data/errors/cache isolation)
→ 100 → 158 → 157 → 101
→ Task-35 development-only cross-assistant/mobile acceptance
→ production D1/deployment → 102 → 256 (live refresh) → 257
Task 103 is superseded. Project Settings is limited to the optional Database capability; no broad lifecycle/settings UI exists.
```

Before changes, identify the state/contract owner, reuse the existing library, and review the relevant consumers. Routine UI adaptations follow the customization guideline; changing the chosen preset, brand direction or requested layout needs user direction. Do not reopen D1/process/auth topology to implement frontend conventions. [local-development.md](local-development.md) owns verified startup instructions.

Official starting points, revalidate pinned behaviour during implementation: [shadcn CLI](https://ui.shadcn.com/docs/cli), [TanStack Form integration](https://ui.shadcn.com/docs/forms/tanstack-form), [Form validation](https://tanstack.com/form/latest/docs/framework/react/guides/validation), [Form submission](https://tanstack.com/form/latest/docs/framework/react/guides/submission-handling), [Query options](https://tanstack.com/query/latest/docs/framework/react/guides/query-options), [Query cancellation](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation), [Router data loading](https://tanstack.com/router/latest/docs/framework/react/guide/external-data-loading), [Playwright practices](https://playwright.dev/docs/best-practices), and [WCAG 2.2](https://www.w3.org/TR/WCAG22/).

The shared Brand component selects the white “Easy” wordmark in dark mode while retaining the coloured “Vibe”; light mode uses the original wordmark. Canonical assets live in `packages/ui/assets` and are copied to the dashboard public directory and bundled by the Auth UI build.


Shared human sign-in/signup presentation uses the bounded credential panel and
fields exported by `@vibeeasy/ui/auth-credentials`, also consumed by native Auth.
Email/password purpose and closed-beta signup eligibility are explicit. Recovery
and legal fragment placeholders are removed; existing provider selections retain
their unavailable result with advance explanatory text. Presentation changes do
not replace Form validation, session inspection, account isolation or native POST.

## Project Database setting

The selected-Project navigation exposes Overview, Deployments, Settings and Code.
`/projects/<public Project ID>/settings` contains only Database and reads
`database_enabled` from the existing account-scoped Project query. The parent
blocks initial loading, no-data failure and lost access before mounting the
setting. The setting also handles missing observations as Loading/Unavailable.
Successful observations use On/Off; a failed background read labels retained
capability as Last observed: On/Off and blocks Enable until a successful read.
Unknown enable outcomes use Unconfirmed and retain only the existing status check.
Enabling and Checking have distinct pending labels. The bounded panel groups
permanence, application-code responsibility and lazy Live storage as labelled
facts before the primary action; those facts remain visible when enabled.
Capability alone never confirms Live storage exists. No disable action or provider identifiers appear.

The same-origin client calls only the exact BFF POST database/enable mapping.
It validates empty input, checks dashboard origin, forwards only the session
cookie and canonical empty JSON to Platform REST, and streams its bounded result
without provider headers or cookies. ProjectsService remains the mutation owner.
Pending blocks duplicate actions. Confirmed results update the scoped Project
query after cancelling stale reads; lost or invalid acknowledgements inspect the
Project before retry. Failed inspection offers only a status check until a fresh
Off result permits enabling again. Outcome feedback stays inline, and success
receives focus when the action disappears. Route teardown aborts the browser
request; account-generation checks discard late cache writes. Cancellation does
not claim to undo enablement.

## Application accounts

Project Settings exposes Database only. Application-user creation, password reset,
credential display and Working/Live account-status reads have been removed from
both the browser feature and same-origin BFF. Old `/api/projects/:projectId/accounts/*`
requests return no-store 404 without Platform invocation or asset fallback. Human
VibeEasy Account/Security, session guards, private-cache isolation and verified
Working/Live navigation remain independent.

Application accounts belong to the application's source/UI and are separate from
VibeEasy login. The [App-owned source](app-standard.md) supports ordinary registration;
its immutable publication is coordinated by [Task 350](../tasks/350-publish-app-owned-authentication-source.md).
Existing Projects retain their selected source and registration policy. Removing
dashboard controls does not make an uninitialized legacy App self-registering;
its transition requires owner approval. No intermediate mixed-version deployment
is authorized by the dashboard retirement.

Links that look like actions use the shared `buttonVariants` recipe on actual
Router Links/anchors. Base UI Button remains for button behavior; replacing its
tag with an anchor does not preserve link semantics under the installed API.


## Browser checkpoint source conversion

`features/projects/source-download/archive.ts` accepts an owned private archive
stream, recorded compressed size/SHA-256 and caller AbortSignal. It validates size
before allocating or reading, checks actual length, transfers the bounded buffer
to one same-origin Vite Worker, and returns only a completed ZIP Blob. It does not
fetch, retry, create URLs, persist source or mutate a Project. Account/Project
teardown must abort this operation; the eventual save action owns its Blob URL.
The URL-owned Project **Code** section (`/projects/:projectId/code`), beside
Settings, exposes **Download source code** in a compact Source code panel. The
shared Project header retains Refresh Project. Code consumes the selected Project
context and its existing scoped query; it does not fetch a second metadata copy
or inspect live source. Leaving Code unmounts the download owner and aborts its
pending transfer/conversion.
Only `checkpoint_available: true` enables it; false explains checkpointing and
omission remains unknown. The helper makes
unsaved-source exclusion explicit. This fieldless read owns one local cancellable
attempt outside Query/Form/storage. Account/Project/pathname replacement aborts
transfer/conversion and discards late results; Cancel remains explicit. Errors
use fixed source-conversion or canonical authorization/availability messages,
and expired sessions use the existing identity recheck.

The exact `/api/projects/:projectId/source-archive` BFF mapping validates canonical
IDs, query absence and same-origin read framing. Cookie is required; any
Authorization header is rejected. Only Cookie/Accept and validated/generated Operation-Id correlation reach Platform, which
independently verifies the human session and Project ownership. Successful bytes
pass through without collecting the archive in Worker memory; only type, length,
SHA, the selected checkpoint commit and safe Request-Id/Operation-Id survive,
with private/no-store/nosniff. Canonical upstream problems within the bounded
problem reader retain their code/action/reference without a second local event.
Other error bodies/cookies/provider headers are discarded and replaced by safe
canonical problems. The client validates metadata before allocation and
uses the existing verified converter. A completed ZIP gets a portable Project
basename and twelve-character source commit from that exact response. The save
owner releases its Blob URL after the download task starts or during teardown;
no ZIP/source enters private Query cache or persistent storage. Download never
creates a checkpoint, wakes compute, edits source or releases production.

The Worker verifies compressed SHA before decoding. Pinned `fzstd` 0.1.1,
`it-tar` 6.0.6 and `@zip.js/zip.js` 2.23.0 run without CDN, native zstd assumptions,
WASM or auxiliary Blob workers. ZIP uses stored entries to bound CPU and preserve
binary bytes and Unix executable/link modes. Framing validation precedes decoder
window allocation and rejects incomplete TAR endings and malformed PAX records.
[Archive allocations](configuration.md#browser-checkpoint-archive-allocations)
apply during read/decode/entry processing, including omitted recovery entries.

Source paths remain relative and portable: traversal, absolute/drive/backslash
paths, reserved filenames, invalid UTF-8, case/Unicode collisions and entries below
files/links fail before output. A bounded trie includes implicit directories.
Direct contained symlinks to existing files/directories retain their link bytes;
chains, dangling links, hardlinks, device/sparse files, privileged modes, global
PAX, binary-name/base-256 headers and unknown semantic extensions fail explicitly.
`.git` path segments (including recovery metadata therein) are omitted, while
ordinary hidden committed files such as `.gitignore` and `.env` remain. Existing
backup policy already excludes ignored caches; the converter does not guess
additional secret-like filenames. Any failure discards the partial result and
uses fixed local errors, without archive names/content in telemetry.
Cancellation terminates the Worker even during synchronous decode and releases
the source reader/listeners. No object URL is created by conversion.


## BFF failure ownership

The Worker owns bounded private custom-log evidence for its service-binding,
response/decode/cookie and asset failures. It imports no browser reporting SDK or
backend implementation. Expected ingress validation/auth denial and normal success
stay quiet; valid upstream problems retain upstream identity. Local problems carry
request/operation and emitted error references. A valid caller Operation-Id joins
the upstream request; otherwise the Worker generates one. This is correlation,
not mutation idempotency or authorization. Lost Project create/database-enable
responses use the existing canonical internal.unexpected inspect-first policy,
rather than account-security classification. Security uncertainty remains
`auth.outcome_unknown`; no path automatically resubmits.

Exception selection preserves bounded type/message/native fields, source frames,
causes and aggregates without provider/request dumps, credentials, URLs, private
profile bodies or archive bytes. Private profiles retain their 2 KiB reader;
canonical problem decoding has a 32 KiB transport ceiling and releases readers.
Primary/independent cleanup reasons stay together. A failed console sink cannot
change the safe result. Cookie validation keeps the existing policy while naming
the rejected contract privately. Archive bytes remain pass-through and late
failure keeps Task462's upstream headers/reference, with no replacement JSON or
second unrelated local capture. Generated custom-log configuration is unchanged;
actual deployed lookup/ingestion remains Task470 acceptance.


## Browser API failure provenance

The existing API classes retain original causes. JSON body transport interruption
is a NetworkFailure at response.read; JSON syntax, content type, output schema and
identity mismatch are owned ContractFailure stages. Input validation remains an
ordinary Zod error before fetch. Unknown mutation wrappers keep their cause and
inspect_first; security/session wrappers preserve the canonical server problem.
No automatic mutation retry is added.

Only selected status, safe Request-Id/Operation-Id and up to eight issue code/paths
enter browser diagnostics. Paths keep a small static set of canonical field names;
dynamic record keys and indexes are generalized. The original exception remains
private: JSON decoder excerpts and raw Zod values are omitted from SDK copies,
which retain useful stage, issue code/path, native type, cause and first-party
source frames. Query keys, result bodies and submitted values are never context.
ReadError shows the server-authorized bounded explanation/detail and support
reference as text, with identity/permission copy taking precedence. Inspect-first
and never failures have no generic Retry control. Local contract recovery explains
that the server response could not be verified; raw causes are never rendered.
The existing compiled artifact proof covers Query recovery by keyboard at desktop
and mobile widths, references and actual SDK envelopes. Hosted retrieval remains
470; local fixture proof does not certify backend/cloud ingestion.


## Source conversion failure ownership

Expected checksum/size/unsafe/unsupported/malformed archive rejection remains a
finite SourceDownloadError and does not emit a browser defect. Network interruption
before conversion is operational and keeps its original cause privately. Pinned
fzstd invalid-input codes and known TAR decoding/header rejection are classified
at their codec/input owner; unknown ZIP/codec/runtime exceptions remain distinct.

A SourceConversionFailure retains its original cause locally. Only the strict
private diagnostic crosses the Worker boundary: owned attempt UUID, finite phase
and native categories, at most four cause/aggregate nodes and two same-origin
compiled asset coordinates per node. Arbitrary error text/properties and archive
names/content are omitted, with incomplete/omitted evidence explicit. Entire
multiline native message prefixes are excluded before frame selection. The receiver
validates strict fields, bounds, causal topology and attempt identity before
reconstructing safe reportable evidence. Worker entry and shared protocol are
separate modules so the main thread never evaluates Worker-global handlers.

The existing current-attempt download consumer reports that safe evidence through
the sole browser reporter once. Expected rejection, abort, stale/account-switched
work stays quiet. Missing Worker capability is a finite unavailable result; Worker
boot/post/message/protocol failures have distinct phases. Abort during construction
settles rejection, with no post and exactly one termination. Reader/Worker/Blob URL
ownership and all archive integrity/path/allocation guards remain unchanged.
Local real-Worker/SDK and compiled Chromium/Linux-Firefox proof are separate from
hosted ingestion:470 must match served Worker asset/release and uploaded source maps;
a compiled frame alone does not certify hosted symbolication or ingestion.


## Project archival interface removal

Task 515 removes archive/reopen actions, archived badges, inclusion filters and URL/query state. Explicit retired URL selectors fail validation. Project responses discard obsolete archived fields before caching; account-scoped Query keys no longer include archival state. Rename, selection, source ZIP download and Database capability behavior remain. Task 516 also removes the private archival state, guards and discovery exclusion; all retained owned Projects appear normally. The coherent rollout remains owned by 489. No Project/data/Live route is removed.
