# Control Panel Frontend Architecture

This document owns the control panel's required frontend conventions. Read it with [testing.md](testing.md), [configuration.md](configuration.md), and [code-architecture.md](code-architecture.md). Implementation runbooks belong in tasks, not duplicated here.

**Adoption status:** Task 99 delivered the authenticated shell and deployed auth smoke. [Task 159](../tasks/159-control-panel-frontend-foundation.md) established the CLI-generated UI, file routes, isolated TypeScript configs, shell fallbacks, and structural/UI tests. The UI now uses the `b1VlIttI`/Luma preset. [Task 160](../tasks/160-control-panel-data-boundary-and-cache-isolation.md) still owns canonical HTTP errors, browser-safe shared configuration, query keys, and authenticated cache lifetime before Task 100.

## Product and trust boundary

The control panel is a React/TypeScript/Vite client-rendered SPA on Cloudflare Workers Static Assets with the Cloudflare Vite plugin. No SSR, React Server Components, browser IDE, terminal, or embedded LLM chat.

```text
browser → same-origin dashboard adapter → Platform REST → existing application services
```

`https://dash.vibeeasy.dev` is the only deployed human-facing origin. It currently connects to development Auth/Platform infrastructure; later production cutover changes server-side bindings/configuration, not this hostname. Local development may use localhost. No separate dev dashboard or browser environment selector.

Task 99's Worker handles `/api/sign-in`, `/api/sign-out`, and `/api/identity` through the Platform session facade and Auth. Preserve host-scoped HttpOnly credentials, same-origin mutation checks, and independent Platform authorization. A route guard or cached identity is UX, not authorization. Never broaden cookies to `.vibeeasy.dev`, expose session tokens to JavaScript, or trust browser-supplied principal/provider identifiers.

The dashboard adapter owns assets, auth handoff, and explicit API route/method mappings only. It must preserve canonical product response/error semantics, validate its transport boundary, and forward only necessary credentials/headers. No arbitrary URL proxy, provider/DB access, alternate Project-create rules, or second auth/business service. Authenticated identity/product responses are not shared-cacheable.

## Required stack and dependency policy

| Responsibility | Required choice |
| --- | --- |
| Runtime/build | `react`, `react-dom`, `typescript`, `vite`, `@vitejs/plugin-react`, `@cloudflare/vite-plugin` |
| Routing | `@tanstack/react-router`, `@tanstack/router-plugin`; file-based typed routes |
| Server state | `@tanstack/react-query` |
| Interactive forms | `@tanstack/react-form` with shadcn Field primitives |
| Validation | `zod`, `@vibeeasy/contracts` |
| Shared configuration | Browser-safe exports from `@vibeeasy/config`; Node/operator entry points stay outside the browser graph |
| Shared UI-only state | `zustand`; use only when state genuinely spans components |
| UI/styling | Tailwind plus CLI-generated shadcn components and the selected preset's dependencies |
| Icons/notifications | `lucide-react` as the default icon owner, `sonner`; resolve any preset icon choice explicitly, not two competing icon systems |
| Dates/render recovery | `date-fns`, `react-error-boundary` |
| Focused UI tests | Vitest, Testing Library React/DOM/user-event, `@testing-library/jest-dom`, MSW, an explicitly configured DOM environment |
| Browser journeys | Existing Playwright ownership; do not install a competing browser test framework |

The core stack must be installed/configured by the foundation tasks, not silently omitted or replaced. Installing Zustand does not require an empty store; installing Form does not require a demo form. Use the repository package manager/version policy, direct dependency declarations, compatible peers, and committed lockfile. Record versions researched during adoption. Do not upgrade the whole monorepo incidentally.

Approved **on-demand**, not day-one: Query devtools (development-only), TanStack Table for genuinely rich tables, TanStack Virtual for measured large lists, `next-themes` for a real theme preference, `cmdk`/`vaul` when selected primitives need them, `react-resizable-panels`, `@dnd-kit/core`/sortable, `react-dropzone`, `recharts`, `react-markdown`/`remark-gfm`, `shiki`, and `motion` when an actual feature justifies them. Markdown remains untrusted; arbitrary HTML is off. Prefer CSS transitions first. Accessibility tooling such as `@axe-core/playwright` is allowed; coverage tooling follows existing root ownership.

`better-auth/react` is conditional on the existing auth topology, not required to replace native secure form POSTs. Sentry adoption belongs to Tasks 111–112 after capture/privacy/source-map policy. No browser analytics SDK by default.

No competing state/router/form/request stack: Axios, Redux, React Router, React Hook Form, Formik, SWR, MobX, generic XState, tRPC/GraphQL client, CSS-in-JS, Next.js/Remix/TanStack Start, DI/container/repository frameworks, generated SDK frameworks, or query-key-factory dependency without a reviewed concrete need. Storybook, Monaco, and CodeMirror are not MVP dependencies.

## shadcn and design-system ownership

Initialize **inside the existing package**, preserving its Cloudflare/auth integration:

```bash
cd apps/control-panel
pnpm dlx shadcn@latest init --preset b1VlIttI --template vite
pnpm dlx shadcn@latest add button input field card alert skeleton sonner
```

Use the official CLI to inspect/resolve `b1VlIttI`; do not guess its base library, theme, fonts, or icons. Record the CLI version and resolved configuration. Commit `components.json`, aliases, CSS variables, generated components, dependency changes, and lockfile. `@latest` is an explicit authoring action, not something CI runs to regenerate source. Never scaffold a second app/monorepo or use blanket overwrite/`add --all`.

Add further primitives through the CLI when needed: Dialog, AlertDialog, Sheet, DropdownMenu, Tabs, Tooltip, Badge, Command, Sidebar, Breadcrumb, Separator, Table, and others. Accept the preset's selected primitive dependencies rather than mixing competing bases. One canonical generated `cn` utility; match its alias to `components.json`.

Generated primitives live in `src/components/ui/`. Compose them for product components; do not handwrite competing Buttons/Dialogs/Inputs or wrap every primitive in a renamed `App*` layer. Generated source may be changed deliberately for accessibility or product needs; review regeneration diffs and preserve local fixes.

The committed `src/routeTree.gen.ts` is generated by the TanStack Router Vite plugin from `src/routes/`. Keep it for typechecking from a clean checkout; edit route files and regenerate through the build, never edit the tree by hand. shadcn CLI 4.21.0 decoded `b1VlIttI` as Luma, neutral tokens, Lucide icons, and Inter; the existing Base UI primitives remain selected in `components.json`. The generated Field and Label have narrow Biome suppressions where their caller-provided association or layout role is not visible to the lint rule.

Use semantic theme tokens for colour, typography, spacing, radii, and overlay layering. Product screens use `bg-background`, `text-foreground`, `text-muted-foreground`, `border-border`, and the selected theme equivalents, not independent hex palettes or arbitrary z-index escalation. Standard Tailwind spacing utilities are not forbidden magic values. Keep fonts/assets compatible with production CSP and avoid unapproved external loading.

## Structure and package boundaries

```text
src/
  app/                 router, QueryClient, providers, top-level fallback
  routes/              typed routes/search schemas, composition, light preload
  features/<feature>/  api.ts, queries.ts, mutations.ts, components/
  components/ui/       generated shadcn primitives
  components/shell/    navigation, page layout
  lib/api/             client.ts and normalized errors.ts only
  lib/query/keys.ts    typed key factories
  lib/errors/          safe UI mapping and one unexpected-error reporting seam
  lib/env.ts           validated public build-time input
  state/               genuinely shared UI-only state, when needed
  main.tsx             bootstrap only
```

**One API-operation owner:** `features/<feature>/api.ts` owns REST paths/request building and selects shared response schemas. `lib/api/client.ts` owns transport and executes validation. Do not also create `lib/api/projects.ts` or duplicate validation/fetch logic in screens.

Dependency direction: route/screen → feature query/mutation → feature API → common transport. Feature components own presentation/local interactions; query modules own options; mutation modules own invalidation and recovery. Shared UI/lib modules do not import feature internals. No frontend controllers, use-cases, view-model frameworks, service locators, or speculative empty modules.

Import public package exports, not `packages/*/src` paths or sibling applications' internals. Browser code must not import DB/provider/Auth-server/Worker/Node implementation. Separate browser, Worker, and tooling type environments; all extend the repository base without weakening strictness, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, or `verbatimModuleSyntax`. Generated Worker ambient types must not make server globals appear valid in React. Match TypeScript/Vite/CLI aliases and generated route-tree conventions.

## State ownership and navigation

| State | Owner |
| --- | --- |
| Identity and product/server data | TanStack Query, validated server truth |
| Project selection, search/filter, meaningful pagination, shareable tabs | TanStack Router URL/search state |
| Form values/validation/submission | TanStack Form |
| Component-local interactions | React state |
| Shared non-route UI preferences | Zustand |

No query-data copies in Zustand, effect-based fetch waterfalls, manual URL parsing in screens, or hidden current Project. Route/search inputs use shared schemas where semantic contracts exist; UI-only search schemas stay local. Use typed links/navigation and stable public Project IDs. Back/forward, refresh, deep links, not-found, and safe internal post-login return navigation must work. Router preloads reuse Query options rather than maintaining a second product cache.

Interactive forms reuse shared input schemas and canonical server field errors; do not duplicate limits. Preserve useful input on recoverable failure, label fields, show inline errors, and prevent duplicate submits as a UX guard, not an idempotency guarantee. Avoid errors on untouched fields; choose sensible touched/blur/submit feedback. Task-99 native auth POST is an explicit exception and keeps secrets out of Query/store persistence. Password fields are cleared on auth teardown.

## HTTP, contracts, and configuration

Native `fetch` lives in the shared browser transport. Requests stay same-origin, carry only supported credentials, and propagate `AbortSignal`. Feature operations choose canonical input/output schemas from `@vibeeasy/contracts`; every product JSON response is `unknown` until parsed. No `as Project` network casts, handwritten semantic DTO copies, or failed-parse-to-empty fallbacks.

The client distinguishes HTTP/canonical API errors, network failures, cancellation, and response-contract failures, including unexpected non-JSON bodies. UI mapping uses closed codes/retry/next-action semantics, never error-message substrings or arbitrary executable recovery instructions. Components never render raw provider/schema/transport messages. Preserve safe error/operation IDs for support.

One semantic value has one owner:

| Value | Owner |
| --- | --- |
| Public IDs, input limits, response/error contracts | `@vibeeasy/contracts` |
| Deployment coordinates, approved frontend timing/freshness defaults | Typed browser-safe configuration boundary in `@vibeeasy/config` |
| Query identity/invalidation prefixes | Frontend key factories |
| Visual tokens | Committed theme |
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

## Errors, recovery, and eventual Sentry

Expected API/validation failures stay inline near the owning feature/form. Route loader/render failures use TanStack Router recovery; a small outer `react-error-boundary` fallback protects the app/provider shell. Add local boundaries only for independently recoverable regions. Boundaries do not replace async request/event-handler error handling.

A render error must not blank all navigation unnecessarily. Retry resets the relevant Query error state and route boundary together; it never automatically replays a mutation. Fallbacks expose safe retry/navigation/reload actions and work without the failed feature or reporting service. Use one unexpected-error reporting function with allowlisted context, not a telemetry framework or competing capture hooks. Cancellation and ordinary form errors are not crash reports.

Tasks 111–112 connect that seam to Sentry with capture-once policy and restricted source-map upload. No credentials, raw bodies, customer source/prompts, full query strings, or signed preview links in events/breadcrumbs. Source-map credentials stay in CI; production maps are not publicly served by default. Replay/analytics require explicit privacy approval. Reporting failures never replace the original UI outcome.

## UI, accessibility, and preview

Every data surface distinguishes initial loading, success, true empty, search-no-match, background refresh, initial failure, permission/terminal failure, and unknown mutation outcome. Keep useful data during a same-scope background refresh; never show onboarding for a failed request. Use stable layout/skeletons, one obvious primary action, concise outcome-oriented copy, and inline recovery. Sonner supplements transient confirmation, not essential errors or next steps. Authentication alone is not workspace readiness; preview, saved checkpoint, and production publication remain distinct.

Target WCAG 2.2 AA: semantic links/buttons/headings/landmarks, labels/descriptions, visible focus, keyboard navigation, dialog focus return, non-colour status cues, and useful loading/error announcements. Support narrow-screen reflow and zoom, reduced motion, and focus not hidden by sticky/overlay UI. No hover-only action or pointer-only interaction. Use the chosen shadcn preset's control sizing; meet applicable target-size criteria through layout and spacing without overriding generated component dimensions. Automated axe checks supplement keyboard/browser review.

Project content is primary once Projects exist. A successfully empty account shows Task-157 onboarding: choose assistant → connect → describe app → observe authoritative Project. Search-empty is separate. Persistent Getting started remains available. Default creation is AI-first; any direct form is advanced. Task 158 owns the shared conversational playbook. Client guide content has one typed owner with current official sources; selection/copying does not prove a connection.

Preview capabilities are fetched on demand from Platform, not reconstructed from provider IDs. Tokenized links are short-lived, never persisted in browser storage/query persistence/analytics or eagerly prefetched as ordinary data. Open generated applications isolated from the dashboard (`noopener`); obtain a fresh capability when needed and handle popup blocking without leaking credentials. Preview origins receive no dashboard auth credentials.

Test built assets under actual Worker headers/CSP, including fonts, portals, styles, and navigation. Keep CSP/header generation single-owned; no blanket script/CSP relaxation for a component. Browser-only network destinations require an explicit allowlist when introduced. Support a safe recoverable stale-deployment/chunk-load failure without repeated auto-reloads or silent loss of form input. Prefer route-level lazy loading for substantial features; devtools/optional heavy packages stay out of the initial production bundle. Measure before adding virtualization or memoization ceremony.

## Proof and enforcement

[testing.md](testing.md#control-panel-tests) owns the test strategy: a small set of behavioural UI tests plus real browser→BFF→Platform/Auth/database journeys. HTTP fixtures are not backend integration proof. No tests for unchanged generated primitives, hook internals, CSS strings, giant DOM snapshots, or coverage targets that incentivize boilerplate.

Task 159 gates enforce control-panel `.ts`/`.tsx` and test discovery, browser/server import separation, package exports, shared TS strictness, required dependency/CLI config, and hook/accessibility lint. Task 160 extends the same checks for scoped keys/options and centralized browser fetch/env access. Use positive and negative fixtures; avoid brittle source-string tests and broad generated/test directory suppression. CI tests committed outputs, not regeneration from `@latest`.

Root commands must actually include the new deterministic tests/checks and production build validation. Keep remote cloud checks explicit. Record the real CI trigger status; manual-only CI is not automatic protection and its repair remains separately owned.

## Sequence and references

```text
99 (completed auth)
→ 159 (UI/tooling/structure) → 160 (data/errors/cache isolation)
→ 100 → 158 → 157 → 101
→ Task-35 development-only cross-assistant/mobile acceptance
→ production D1/deployment → 102 → 103
```

Before changes, identify the state/contract owner, reuse the existing library, and explain any exception. Do not reopen D1/process/auth topology to implement frontend conventions.

Official starting points, revalidate pinned behaviour during implementation: [shadcn CLI](https://ui.shadcn.com/docs/cli), [TanStack Form integration](https://ui.shadcn.com/docs/forms/tanstack-form), [Query options](https://tanstack.com/query/latest/docs/framework/react/guides/query-options), [Query cancellation](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation), [Router data loading](https://tanstack.com/router/latest/docs/framework/react/guide/external-data-loading), [Playwright practices](https://playwright.dev/docs/best-practices), and [WCAG 2.2](https://www.w3.org/TR/WCAG22/).
