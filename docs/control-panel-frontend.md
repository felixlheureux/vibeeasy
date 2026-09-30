# Control Panel Frontend Architecture

This document owns the durable frontend architecture for the VibeEasy human control panel.

The control panel is a client-rendered SPA, not a second backend and not a browser IDE. It exists to let a human authenticate, find/open Projects, inspect development state, open preview, recover from failures, and later observe/manage production deployments.

The single canonical deployed human-facing origin is:

```text
https://dash.vibeeasy.dev
```

Do **not** create a separate development dashboard hostname. During the current pre-production phase, `dash.vibeeasy.dev` deliberately connects to development Auth/Platform infrastructure. When production infrastructure is ready, cut over the upstream bindings/configuration behind this same origin rather than changing the dashboard URL.

The guiding rule is:

> Use one obvious library for each frontend responsibility, keep server truth on the server, keep navigation state in the URL, and make the browser a thin typed client of VibeEasy's existing product contracts.

## Product boundary

Current deployed topology:

```text
https://dash.vibeeasy.dev
  ↓
React control-panel SPA / narrow same-origin adapter
  ↓
development Auth + Platform infrastructure
```

Future production cutover:

```text
https://dash.vibeeasy.dev
  ↓
same control-panel deployment/origin
  ↓
production Auth + Platform infrastructure
```

Environment selection is deployment/server configuration, not a user-visible alternate dashboard hostname.

Task 99's current boundary is `apps/control-panel`: Vite builds the React SPA and a small Worker. Its `/api/sign-in` and `/api/sign-out` form endpoints call the existing Platform session facade, which calls Auth. The dashboard accepts only host-scoped HttpOnly cookies and rejects cross-origin mutations. `/api/identity` calls Platform over a service binding; Platform verifies the cookie with Auth on every read and returns a minimal authenticated marker. The browser never handles a session token. The current single dashboard deployment binds to `api-dev`; switching upstreams later is a server-side config change. New product routes should reuse this boundary and Platform's existing application services.

General application boundary:

```text
React SPA
  ↓
small typed frontend API client
  ↓
same-origin control-panel adapter/BFF if Task 99 auth topology requires it
  ↓
Platform REST
  ↓
existing application services/domain
```

The frontend does not own Project lifecycle, workspace readiness, deployment state machines, retry semantics, provider reconciliation, authorization, or public error semantics.

## Rendering model

```text
React
Vite
TypeScript
Cloudflare Vite plugin / Static Assets
client-side routing
no SSR
no React Server Components
no full-stack frontend framework
```

Do not introduce Next.js, Remix, TanStack Start, or another SSR/full-stack framework unless a concrete requirement cannot be met cleanly by the SPA.

## Core stack

### Runtime/build

```text
react
react-dom
typescript
vite
@vitejs/plugin-react
@cloudflare/vite-plugin
```

Use this preset

pnpm dlx shadcn@latest init --preset b0 --template vite

Use repository-canonical package manager, TypeScript, formatting/linting, Cloudflare deployment conventions, and version policy. Revalidate supported versions before initial installation.

### Routing

```text
@tanstack/react-router
@tanstack/router-plugin
```

TanStack Router owns route and URL/search-param state.

Examples:

```text
/projects
/projects?search=fire
/projects/:projectId
/projects/:projectId?tab=development
/settings
```

Anything that should survive refresh, be bookmarkable/shareable, or participate in back/forward navigation belongs in the URL instead of Zustand.

### Server state

```text
@tanstack/react-query
```

TanStack Query owns:

```text
Project data
workspace status
preview capability metadata
deployment/history data
polling/refetch lifecycle
mutation pending/error state
cache invalidation
```

Do not copy query data into Zustand.

Potential development-only dependency:

```text
@tanstack/react-query-devtools
```

Do not enable it in production by default.

### Forms

```text
@tanstack/react-form
```

TanStack Form owns form values, validation lifecycle, submission state, and field-level errors.

### Validation/contracts

```text
zod
@vibeeasy/contracts
```

Every Platform response used as product state should be validated at the frontend API boundary.

Preferred flow:

```text
fetch
→ HTTP check
→ JSON parse
→ @vibeeasy/contracts Zod schema
→ TanStack Query
→ React
```

Do not cast unvalidated JSON to product types.

### Client-only UI state

```text
zustand
```

Good Zustand state:

```text
sidebar collapsed
command palette open
temporary UI preferences
non-route panel visibility
small client-only interaction state
```

Do not put these in Zustand:

```text
projects
current authenticated principal
workspace status
deployment state
server errors
route/search params
form values
```

Canonical ownership:

```text
server data        → TanStack Query
route/filter state → TanStack Router
form state         → TanStack Form
validation         → Zod / @vibeeasy/contracts
component-local    → React state
small global UI    → Zustand
```

### UI/styling

```text
tailwindcss
shadcn/ui
lucide-react
sonner
```

shadcn components live directly under src/components/ui/. Do not wrap every primitive in another VibeEasy abstraction.

Likely first primitives:

```text
Button
Card
Input
Textarea
Label
Dialog
AlertDialog
Sheet
DropdownMenu
Tabs
Tooltip
Badge
Skeleton
Command
Sidebar
Breadcrumb
Separator
Table
Form primitives
```

shadcn-generated components may bring:

```text
class-variance-authority
clsx
tailwind-merge
radix-ui / @radix-ui/* selected by generated components
tw-animate-css or current shadcn/Tailwind animation dependency
cmdk for Command
```

These are implementation dependencies of selected primitives, not separate architecture layers.

### Small utilities

```text
date-fns
react-error-boundary
```

date-fns owns human date/time formatting. react-error-boundary contains local rendering failures; it does not replace API error handling.

### Authentication

Potential runtime dependency:

```text
better-auth/react
```

Use it only according to the final Task-99 browser identity topology.

Durable invariant:

```text
Auth Worker owns identity/session
Platform owns product authorization
long-lived credentials remain HttpOnly
no session/access token in localStorage/sessionStorage/IndexedDB
preview origins never receive control-panel/auth credentials
```

If direct browser→Platform auth is awkward because control/auth/platform use separate origins, prefer a narrow same-origin control-panel Worker/BFF:

```text
browser
→ control-panel origin
→ /api/*
→ server-side authenticated adapter
→ Platform
```

That adapter may own static assets, auth handoff, and API proxying. It must not become a second product service.

## Frontend API boundary

Use native fetch. Do not add Axios merely for convenience.

```text
src/lib/api/
  client.ts
  errors.ts
  projects.ts
  workspace.ts
  preview.ts
  deployments.ts
```

client.ts owns credentials/origin policy, AbortSignal propagation, HTTP handling, canonical error parsing, and common response validation. Domain files own REST calls and contract parsing.

Components should not scatter direct fetch calls. Do not build a generic generated SDK framework for MVP.

## Error architecture

The frontend consumes canonical VibeEasy public errors, never raw provider failures or message parsing.

Conceptual normalized shape:

```text
ApiError
  code
  title
  detail
  retry
  nextAction?
  errorId?
  operationId?
```

UI behavior follows closed semantics:

```text
retry=safe
  → retry may be offered

retry=backoff
  → bounded retry/backoff UX

retry=inspect_first
  → refetch authoritative state before another mutation

next_action=authenticate
  → sign-in flow

next_action=reauthorize
  → auth recovery
```

Never branch on error-message substrings. Unknown mutation outcome invalidates/refetches authoritative state rather than blindly replaying the mutation.

## Query architecture

Keep typed query keys centralized without another dependency:

```text
src/lib/query/keys.ts
```

Conceptual keys:

```text
projectKeys.all
projectKeys.list(filters)
projectKeys.detail(projectId)
workspaceKeys.status(projectId)
deploymentKeys.list(projectId, cursor)
```

Mutation rules:

```text
create Project
  server response authoritative
  no optimistic fake Project

workspace.ensure
  no automatic mutation retry

unknown/outcome_unknown
  invalidate/refetch authoritative state

logout/user switch
  cancel requests and clear user-scoped query cache
```

Do not add a query-key-factory library unless the real key surface becomes difficult to maintain.

## Router architecture

Routes own composition, route/search schemas, and light query preload wiring. Business/API work belongs in feature query/mutation modules.

Use URL state for Project selection, search/filter, meaningful pagination cursor, and tabs whose state should survive refresh/back. Use Zustand only for ephemeral non-navigation UI state.

## Code structure

```text
apps/control-panel/
├── src/
│   ├── app/
│   │   ├── router.tsx
│   │   ├── query-client.ts
│   │   └── providers.tsx
│   ├── routes/
│   │   ├── __root.tsx
│   │   ├── index.tsx
│   │   ├── login.tsx
│   │   ├── projects/
│   │   │   ├── index.tsx
│   │   │   └── $projectId.tsx
│   │   └── settings.tsx
│   ├── features/
│   │   ├── auth/
│   │   ├── projects/
│   │   ├── workspace/
│   │   ├── preview/
│   │   └── deployments/
│   ├── components/
│   │   ├── ui/
│   │   └── shell/
│   ├── lib/
│   │   ├── api/
│   │   ├── query/
│   │   ├── errors/
│   │   ├── env.ts
│   │   └── cn.ts
│   ├── state/
│   │   └── ui.ts
│   ├── main.tsx
│   └── index.css
├── vite.config.ts
├── tsconfig.json
└── package.json
```

Do not reproduce backend ceremony such as controllers, repositories, use-cases, view-models, DI containers, or interfaces around every helper.

Feature example:

```text
src/features/projects/
├── api.ts
├── queries.ts
├── mutations.ts
├── components/
│   ├── project-card.tsx
│   └── create-project-dialog.tsx
└── project-error.ts
```

api.ts owns REST + schema parsing; queries.ts owns Query options/hooks; mutations.ts owns mutations/invalidation/recovery; components own presentation/local interaction.

## Environment/config

Create one validated module:

```text
src/lib/env.ts
```

Do not read import.meta.env throughout components. Validate public build-time config once with Zod. Never put secrets in VITE\_\* variables.

A same-origin BFF should reduce frontend origin/config needs.

The browser should not need to know a separate "dev dashboard" origin. Public frontend configuration may identify the canonical auth/API route only where the chosen Task-99 topology requires it; prefer server-side bindings/proxying so moving `dash.vibeeasy.dev` from development to production upstreams does not require changing navigation URLs or teaching users a new dashboard domain.

## Testing stack

```text
vitest
@testing-library/react
@testing-library/dom
@testing-library/user-event
msw
playwright
```

Responsibilities:

```text
Vitest + Testing Library
  components
  hooks
  route behavior
  forms
  error/recovery rendering

MSW
  deterministic REST behavior
  auth expiry
  canonical errors
  latency/races
  lost mutation responses
  pagination
  polling

Playwright
  local/deployed browser flows
  real auth handoff
  navigation
  preview-open UX
  cross-origin/cookie isolation
```

Potential testing additions:

```text
@axe-core/playwright
vitest-axe or axe-core
@vitest/coverage-v8 if not already root-owned
```

Do not introduce Cypress alongside Playwright.

## Approved potential dependencies

These are approved candidates so future agents have a default choice when a real feature appears. They are not mandatory day-one dependencies.

### Tables

```text
@tanstack/react-table
```

Use for deployment/history/admin tables when sorting, column state, or richer row composition is real. Not for short lists.

### Virtualization

```text
@tanstack/react-virtual
```

Use only when actual list sizes justify it.

### Themes

```text
next-themes
```

Use if user-selectable light/dark/system theme becomes a product feature.

### Command palette

```text
cmdk
```

Usually arrives via shadcn Command. Use for a real global command/project switcher.

### Drawer/mobile sheet

```text
vaul
```

Use if the chosen shadcn Drawer implementation requires it.

### Resizable panels

```text
react-resizable-panels
```

Potential later use for preview/log split view. Do not turn the control panel into an IDE.

### Drag/drop

```text
@dnd-kit/core
@dnd-kit/sortable
```

Only for a real reorder/drag interaction.

### Upload

```text
react-dropzone
```

Only for a deliberate file-upload feature.

### Charts

```text
recharts
```

Use only when Task 112 or later observability features require real charts. No decorative dashboard charts.

### Markdown

```text
react-markdown
remark-gfm
```

Potential later use for LLM output/documentation. Treat Markdown as untrusted and do not enable arbitrary HTML by default.

### Read-only code highlighting

```text
shiki
```

Use when a real feature requires code snippets. Do not add Monaco for MVP.

### Rich editor/browser IDE

Explicitly deferred:

```text
monaco-editor
@monaco-editor/react
CodeMirror
```

Only if the product deliberately becomes a browser IDE.

### Animation

Prefer CSS/Tailwind transitions first.

Potential:

```text
motion
```

Only when animation materially improves UX.

### Analytics

Do not add a browser analytics SDK by default. Any analytics dependency requires an explicit privacy/product decision because the control panel handles Project and operational metadata.

### Error reporting

Task 111 owns this.

Potential later:

```text
@sentry/react
```

Do not install before client capture/privacy/source-map policy is defined.

## Dependencies explicitly not preferred

Do not add without a concrete requirement:

```text
axios
redux / @reduxjs/toolkit
react-router
react-hook-form
formik
swr
mobx
xstate as generic app state
trpc
graphql client
styled-components
emotion
Next.js
Remix
TanStack Start
frontend DI container
generic generated SDK framework
query-key factory library
```

Storybook is not an MVP dependency. Reconsider only if the component surface grows enough to justify an isolated component workflow.

## Accessibility

Required:

```text
semantic HTML
keyboard navigation
visible focus
proper labels/descriptions
dialog focus management
loading/error announcements where useful
color not the only state signal
```

shadcn/Radix helps but does not replace application accessibility. Automated axe checks are useful, not complete proof.

## Beginner onboarding and help

The control panel is designed for users who may not know what MCP, OAuth, Workers, Sandboxes, bindings, or repositories are.

For an authenticated user with a successfully loaded zero-Project list:

```text
the empty state is the onboarding surface
→ choose an AI assistant
→ connect VibeEasy using client-specific guidance
→ give the AI a simple build prompt
→ wait for the authoritative Project to appear
```

Do not present a blank Projects grid/table as the primary zero-state.

Use progressive disclosure: beginner-facing copy names goals/actions first; technical MCP/OAuth endpoint details appear only where the selected client requires them or under an Advanced disclosure.

Once Projects exist, Project content becomes primary, but a persistent Getting started / Connect an AI assistant / How VibeEasy works route or navigation item remains available.

Client-specific setup instructions are product content with a typed single source of truth. They must be revalidated against current official ChatGPT/Claude/Gemini documentation because those UIs and availability rules change. Never derive a Connected state merely from choosing a guide or copying a URL.

The primary novice New Project flow is AI-first: open/connect the user's AI assistant and ask it to build. Do not ask novice users to choose framework, database, region, repository, runtime, or provider infrastructure. A direct dashboard create form may exist only as a secondary/advanced capability if product needs justify it.

Project existence always comes from TanStack Query/server truth; onboarding must not create optimistic local Project cards.

## Async UX

Every server-driven surface needs explicit initial-loading, refreshing, empty, success, recoverable-error, and terminal/permission-error states.

Use skeletons for initial structure where useful. Do not globally block for background refetch.

Polling must be cancellable/bounded and stop on navigation, logout, terminal state, and component disposal.

Use Sonner only for transient confirmation. Important recovery information belongs inline near the owning surface.

## Auth/cache isolation

On logout, session expiry, or user change:

```text
cancel user-scoped requests
clear user-scoped TanStack Query cache
clear auth-sensitive Zustand state
return to authoritative auth state
```

User B must never observe User A's cached Project data in the same browser.

## Preview UX

Use the canonical Project preview path already owned by Platform.

Preview capability/token is fetched on demand and is never stored in localStorage/sessionStorage/IndexedDB, persisted by query-cache persistence, or sent to analytics.

The frontend never reconstructs provider preview URLs itself.

## Security boundaries

Never expose to browser code:

```text
GitHub App credentials
Cloudflare API tokens
Doppler secrets
internal provider IDs
server-only auth assertions
Better Auth signing/session secrets
```

Frontend checks are UX only. Platform authorization remains authoritative.

## Dashboard environment topology

Locked beta direction:

```text
Human URL:
  dash.vibeeasy.dev

Current upstream:
  development Auth/Platform infrastructure

Later upstream:
  production Auth/Platform infrastructure
```

Do not introduce:

```text
dev-dash.vibeeasy.dev
dashboard-dev.vibeeasy.dev
separate environment-specific human dashboard URLs
```

Local frontend development may of course use localhost. The restriction is about deployed human-facing environment topology.

The control-panel Worker/BFF/static-assets deployment should keep the environment boundary on the server side where practical. That makes production cutover an infrastructure/configuration operation rather than a frontend routing/domain migration.

## Real-LLM development milestone and roadmap

After development D1 and the development-facing control panel are usable, test the real development loop with actual LLM clients before locking production deployment.

```text
finish Phase G reliability
→ Phase H: development D1/local preview state
→ Control Panel Tasks 99–101
   authenticated shell
   Projects page
   Project overview + preview
→ real LLM development-loop testing against live Projects
→ iterate agent/runtime/browser/code/D1 UX from evidence
→ Production D1
→ production deployment workflow
→ Control Panel Tasks 102–103
   deployment UI
   lifecycle/recovery
```

The development loop is the highest-risk product unknown. Real LLM use may expose changes needed in checkpointing, preview, D1, Browser observation, semantic tools, recovery, and agent-interface UX. Production deployment should not become another compatibility surface before this loop has meaningful evidence.

This changes sequencing, not production correctness requirements.

## Frontend architecture checklist

Before adding a package or state abstraction, ask:

```text
Is this server state, URL state, form state, component state, or global UI state?
Does an already chosen library own this concern?
Does the package remove real complexity or just add another abstraction?
Can native browser/React APIs handle it?
Will it introduce a second source of truth?
Does it affect auth/security/privacy?
Does it belong in the initial bundle or can it wait?
Does @vibeeasy/contracts already define the data/error semantics?
```

Prefer an approved optional dependency when its feature appears over inventing a custom replacement.
