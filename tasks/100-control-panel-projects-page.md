# Task 100 — Control Panel Projects Page

**Priority:** P0 — follows completed Tasks 161 and 160; Task 159 remains completed

## Task-size and engineering gates

One outcome: let an authenticated user discover and open authoritative Projects through the existing Platform REST contract, with safe optional advanced creation. Apply `TEMPLATE.md` and `docs/task-authoring.md`. Maximum three milestones; one list/search/create recovery model. No overview, deployment, settings, or frontend-foundation redesign.

## Dependencies and required context

Tasks 61–62, 99 and 159 are completed foundations. Complete [161 — developer startup and preset/Form corrections](161-control-panel-local-and-cloud-development.md), then [160 — data boundary/cache isolation](160-control-panel-data-boundary-and-cache-isolation.md) before implementation. Do not reopen Task 159. Task 158 supplies the conversational playbook; Task 157 owns full beginner onboarding and the primary AI-first new-Project journey.

Read `AGENTS.md`, `apps/control-panel/AGENTS.md`, `docs/control-panel-frontend.md`, `docs/testing.md#control-panel-tests`, `docs/configuration.md`, `docs/agent-interface.md`, Tasks 61–62, and the current public Projects schemas/routes. Do not copy old AppsService/app_id names or speculative paths from historical tasks.

## Starting map and authoritative path

Inspect the completed Tasks 159–161 reference slice, current `packages/contracts` Project input/result/error exports, `apps/platform/src/projects/http.ts`, `ProjectsService`, the dashboard adapter, and existing real auth/browser fixtures.

```text
Projects route/components
→ features/projects/queries.ts or mutations.ts
→ features/projects/api.ts
→ lib/api/client.ts
→ explicit same-origin dashboard adapter
→ Platform REST → existing ProjectsService
```

Reuse typed key factories, validated transport, auth scope, error recovery, public config, Router, Form, and generated UI components. Their mechanisms are settled, not open choices. Do not rebuild them inside this task or add a second API directory under lib.

## Locked rules

- Platform owns authorization, list/search ordering, cursor semantics, lifecycle, limits, and create convergence. Browser filtering/disabled controls never substitute for those guarantees.
- Import canonical schemas/types/public Project IDs through `@vibeeasy/contracts` exports. Validate every product response before it becomes Query data. No frontend DTO/validation-limit copies or network casts.
- Ordinary input contains no user_id, workspace_id, repository/provider identity, or invented idempotency key. The stable route selector is public `project_id`, not name/slug or hidden current-Project state.
- Domain API operations belong in `features/projects/api.ts`; queryOptions/infiniteQueryOptions and mutations reuse Task-160 keys, defaults, cancellation, and error policy. No inline key tuples, fetch, import.meta.env, or duplicated timing constants in screens/loaders.
- All result-changing filters and verified auth scope participate in query identity. Infinite-query cursors use pageParam; finite pages use their appropriate page identity. Never share incompatible finite/infinite cache shapes. Filter changes reset pagination.
- Search correctness comes from keyed requests and AbortSignal propagation, not debounce timing. Use one validated URL/search state, typed navigation and shared query options for preload/render. Do not add a manual request-generation engine.
- Use server cursors and bounded results; no OFFSET math, catalog-wide client sorting/filtering, or invented pagination. Expose archived filtering only when the current public contract supports it.
- Successful create returns server truth; unknown/timeout/disconnected responses trigger bounded authoritative inspection before another mutation. No automatic repeated POST, fake optimistic Project, guessed success, or client cancellation-as-rollback claim.
- Account transitions use Task-160 teardown and verified scope. Late old-account responses/callbacks cannot populate the next account, including route preload and mutation toasts.
- Add shadcn primitives through the CLI using the approved preset recorded by Task 159. Preserve appearance at every usage: supported variants/sizes/states and layout-only composition, not custom className/style/wrapper/global-CSS overrides, custom variants or token changes. Only an explicit scoped user request authorizes a visual change. No hand-built duplicate controls, new stack, or speculative rich-table dependency.
- Input-submission forms must use TanStack Form plus shared Zod validators and generated Field errors, not native-only validation, copied regex/limits or parallel React/store form state. Router remains the owner of search/filter navigation; fieldless actions need no artificial form engine.

## UI contract

Distinguish initial loading, loaded data, a genuinely empty account, search-no-match, background refresh, initial failure, permission/not-found, partial-page failure, and unknown creation outcome. Keep same-scope data during background refresh; never show onboarding because a request failed. Retry pagination without discarding already loaded pages or silently duplicating rows.

A successfully empty account exposes a clear beginner start/help surface compatible with Task 157, not a blank grid or a mandatory technical create form. Do not claim Task-157 connection guidance is implemented here or ship dead links. Once Projects exist, the list is primary. Any direct create form is secondary/advanced, uses TanStack Form + shadcn Field + shared schemas, and preserves useful input on recoverable errors. A successful non-empty search is not proof that the entire account has only those Projects.

Project cards use accessible links for navigation and separate labelled action buttons without nested interactive controls. Test long/Unicode names, truncation with an accessible full name, narrow-screen layout, keyboard focus, and back/forward navigation. Dates use the agreed date-fns formatting owner. Avoid decorative charts, toast-only recovery, hover-only actions, and misleading readiness/published labels.

## Implementation playbook

### Milestone 1 — Bounded recent list/search

Add feature API/query modules selecting current canonical schemas and reusing the Task-160 client. Add only explicit BFF route/method mappings needed to expose existing REST capabilities; preserve status/error semantics and independently verified Platform identity. No direct service/provider/database calls in the BFF.

Render recent Projects and literal name/slug search with server cursors. Put meaningful search/filter state in validated Router state. Pick load-more or finite pagination based on the existing contract; document refresh/back/deep-link behaviour. Read debounce/freshness defaults from the canonical owner, never invent ad hoc numbers.

**Gate:** prove true empty versus error, supported pagination, rapid search A→AB→ABC with an older response finishing last, aborted reads, safe malformed-response handling, and central auth recovery.

### Milestone 2 — Advanced convergent creation, only if exposed

When a direct dashboard create surface is retained, submit natural name intent through the existing public create contract. Do not duplicate slug/name/capacity/business validation or manufacture an idempotency key. TanStack Form owns values, field metadata, validation and submission; one validated handleSubmit path awaits the feature mutation. Derive pending state from supported subscriptions rather than copied flags. Validate on submit, show associated preset FieldError feedback, and block invalid/duplicate pending click or Enter submissions. Parse canonical schema output when transformations affect serialization. Disabled controls remain a UX guard only.

Use authoritative results and scoped invalidation after success. On unknown outcome, inspect using the existing Project discovery/recovery semantics; do not automatically choose a similarly named Project or issue a second create. Keep validation/conflict/archived-conflict and auth errors distinct and safe. Do not let a response from an expired auth scope trigger navigation or a toast in the next account. Map supported safe field errors into Form metadata and general errors into a summary; do not reset dirty input on background refetch.

**Gate:** prove invalid input sends no request, corrected valid click/Enter submits once, and response-loss recovery creates no fake card, extra POST or unsupported fields and preserves useful input. If no direct create surface is exposed, report this milestone as intentionally not applicable and preserve the AI-first affordance; do not invent a create UI solely to satisfy a test.

### Milestone 3 — Stable Project route and backend-backed proof

Open a Project by public ID with typed navigation. Refresh/back/deep links preserve selection; a rename does not change route identity. Validate malformed selectors before product requests and render canonical inaccessible/not-found state. Task 101 owns the full overview; this task provides only a valid minimal selected-Project destination.

Retain focus/reconnect/manual refresh so changes made by an assistant appear without dashboard mutations. Any waiting-state polling is feature-justified, bounded, cancellable, and uses canonical defaults. No tokenized preview capability prefetch; preview UX is Task 101.

## Tests: few, behavioural, high-fidelity

Use the existing frontend and backend fixtures. Do not reproduce backend pagination/convergence business tests in mocks or add tests for pristine shadcn primitives.

| Evidence | Required boundary |
| --- | --- |
| List/search/paginate/open, reload/back, assistant-created Project observed | One coherent Playwright journey using real client→BFF→Platform/Auth/database; fixture setup through normal public product operations where practical |
| User A logout → user B login, private state absent | Reuse/extend Task-160 real account-switch journey; do not duplicate it needlessly |
| Old search response, malformed/non-JSON response, empty versus failure, partial-page retry | Focused Testing Library/Query/MSW scenarios with controlled responses, real schemas and API client |
| Optional create validation, pending duplicate prevention, response loss and conflict recovery | Focused deterministic Form/HTTP failure tests; one real create in the main journey when UI exposes it |
| Accessibility and production compatibility | Keyboard/label/role assertions, narrow viewport, actual built assets and Worker headers; axe supplements manual/browser checks |

All-mocked /api traffic is frontend-fixture evidence, not backend integration. Local real-backend tests may fake a narrow external GitHub/Cloudflare provider boundary; state the substitution. Reuse explicit deployed fixtures when topology/provider truth requires cloud access. No new provider infrastructure or public test-only endpoint.

Each test must make its boundary and unique proof clear. Avoid giant DOM snapshots, CSS-string/hook-internal assertions, arbitrary sleeps, blanket retries, and coverage-count targets. Use fresh caches/browser contexts, user-visible locators, observable conditions, owned fixtures, and protected diagnostic artifacts. Unexpected HTTP requests fail loudly in fixture-based tests.

## Verification and acceptance

Run actual current focused commands, then:

```bash
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm check:architecture
corepack pnpm check
# separately: configured real Projects/account-switch browser journeys
```

No real SaaS credentials/network in ordinary deterministic checks. Missing external configuration is not a pass. Record the actual browser/backend components exercised, substitutions, cleanup, and CI execution status.

- [x] Tasks 161/160 are complete after completed Task 159; this feature reuses their enforced boundaries without ad hoc replacements or unrequested per-usage styling.
- [x] Recent list/search is bounded, cursor-driven, abortable, race-safe and correctly represented in URL/navigation state.
- [x] Loading/empty/search-empty/error/refresh/partial-page/unknown states are truthful and accessible on narrow screens.
- [x] Any direct create uses real TanStack Form/shared validation, existing convergence and inspect-first recovery without duplicate sends, optimistic duplicates or unsupported identity/idempotency fields.
- [x] Routes use stable public Project IDs and never leak internal/provider identity or lose selection on rename/reload/back.
- [x] Shared response validation, safe canonical errors, auth-scope isolation and late-response handling remain authoritative.
- [x] Focused checks plus actual backend-backed browser evidence pass or the external blocker is explicitly reported; mocked responses are not called backend proof.

## Stop and report

Stop at safe discovery/create/open. No overview/deployment/settings, generic frontend SDK, new auth/query/form infrastructure, provider calls, D1/process changes, or full onboarding implementation.

Update durable docs only where the implemented contract actually changes. Report paths, reused owners, real Form/schema/submit ownership, preset fidelity or user-requested scoped exceptions, state/race/recovery and account-isolation evidence, frontend versus real-backend test boundaries, accessibility/build/CSP results, exact checks, cleanup, deviations and intentionally omitted direct-create UI if applicable.


## Completion evidence — 2026-10-01

Implemented: read-only recent Project discovery/search, archived filtering, cursor load-more, refresh, and a minimal public-ID selection route. Feature API/query modules reuse shared contracts, browser transport, centralized scoped keys and the existing session gate. The BFF maps only GET list/detail operations to Platform REST; ProjectsService and PostgreSQL retain authorization, ordering and pagination ownership. No direct create form is exposed; Milestone 2 is intentionally not applicable. Empty-account guidance uses the connected assistant without pretending full Task-157 connection help exists.

Engineering evidence:
- Authoritative path: feature → Query options → shared validated client → explicit BFF → Platform ProjectsService. No provider/DB business logic in the BFF.
- Race/recovery: Query keys include verified account, normalized literal search and archived inclusion; pageParam carries server cursors. AbortSignal reaches fetch; old responses cannot replace the active search. Partial-page failure retains rows and retries the same cursor; repeated IDs caused by changing activity render once. Identity changes cancel/remove private state; product 401 rechecks identity. Permission/404, malformed responses, outage and genuine/search/active-only emptiness remain distinct.
- Config ownership: existing browser freshness/retention/retry defaults and server page bounds are reused; no operational constants or environment variables added. Dates use date-fns. Router owns search/filter/selection; initial all-Project discovery includes archived rows so empty means empty account. Reload restarts at the first page; browser back preserves URL filters and can reuse scoped cache.
- Preset fidelity: existing Vega Field/Input/Button/Card/Alert components; layout and text truncation only. No source/theme/control restyling, new primitive, dependency or form engine.

Research: checked pinned Query 5.104.0, Router 1.170.41, date-fns 4.4.0 and Wrangler 4.136.2, plus official [Query infinite queries](https://tanstack.com/query/latest/docs/framework/react/guides/infinite-queries), [Router search parameters](https://tanstack.com/router/latest/docs/framework/react/guide/search-params), [Cloudflare HTTP service bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/http/) and [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/). Consequences: pageParam/getNextPageParam own pagination, next-page loads are disabled during any fetch, search uses validated typed navigation, and BFF responses stream through the existing service binding. No dependency upgrade or new provider behavior is assumed.

Tests: all 29 dashboard Vitest tests passed; control-panel typecheck/build, architecture, docs/config scans and the full `corepack pnpm check` passed. Earlier runs hit sandbox restrictions, a local Auth port collision, and formatting failures; the port was released and failures corrected before the green full gate. A pre-existing formatting error in `scripts/local-dev-logs.ts` required a formatting-only change. The final subsequent local-smoke edit improves owned Workspace cleanup and was verified by running that journey again; it changes no product behavior.

Failure/recovery evidence: rendered real Router/Query/client/MSW cases prove old-search cancellation, malformed JSON/non-JSON rejection, empty versus failure, partial-page retry, stable renamed-ID navigation, account transition and expired-session recovery. Worker tests prove read-only route mapping, cookie-only credential forwarding, no-store responses, canonical upstream error status preservation, and rejection of malformed selectors before Platform access.

Provider/cloud/AX evidence: local Chromium → Vite dashboard/actual BFF → local Platform → local Better Auth → real PostgreSQL passed list/search/paginate/open, keyboard Enter, reload/back, external data refresh and two-account isolation. Viewports: 1280×720 and 375×812, with no horizontal overflow. Read fixtures insert owned DB rows directly rather than calling GitHub provisioning; the external-change fixture is not an actual hosted assistant. No browser API mocking, cloud deployment, provider provisioning, hosted-client AX or native-mobile proof is claimed. The final run removed its owned rows, Workspaces and users/admissions and closed the browser/DB clients. Owned launcher processes were stopped; persistent PostgreSQL data was preserved. Build and existing CSP behavior remain intact; no separate deployed built-asset browser run was executed. The tests are discovered by ordinary check; CI remains workflow_dispatch-only and the browser journey remains explicit/manual.

Docs impact: updated `docs/control-panel-frontend.md` for discovery, read-only adapter mapping, URL/pagination behavior and truthful filtered emptiness; updated task queue and stale scoped queue guidance.

Deviations: omitted optional direct-create UI as permitted; real read fixtures use PostgreSQL setup instead of unavailable local GitHub provisioning; one existing tooling formatting error corrected to satisfy the full gate.

Follow-ups intentionally not done: Task 158 conversational continuity, Task 157 connection/onboarding help, Task 101 overview/preview, deployment/settings, cloud rollout, provider creation acceptance and CI trigger repair.
