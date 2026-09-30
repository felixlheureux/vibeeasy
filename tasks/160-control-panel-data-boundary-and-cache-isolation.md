# Task 160 — Control Panel Data Boundary and Cache Isolation

**Priority:** P0 — after Tasks 159 and 161, before Task 100

## Task-size and engineering gates

One outcome: establish a reusable typed browser data boundary whose private cache and recovery behaviour cannot leak across authenticated lifetimes. Apply `TEMPLATE.md` and `docs/task-authoring.md`. Scope is the existing identity read as the reference slice, common HTTP/Query ownership, and its regression proof. No Projects page, auth rewrite, generic SDK, or workflow engine. Three tightly coupled milestones maximum.

Task 159 supplies structure/UI/tooling/render fallbacks. [Task 161](161-control-panel-local-and-cloud-development.md) runs immediately afterward and owns explicit local/cloud-backed startup, target selection and auth/read smoke. Reuse that completed setup; do not rebuild launchers or deployment profiles here. Task 100 must consume this path, not rebuild it. Read `AGENTS.md`, the scoped control-panel contract, `docs/control-panel-frontend.md`, `docs/testing.md`, `docs/configuration.md`, and `docs/agent-interface.md`.

## Starting map and current gap

Trace current `apps/control-panel/src/main.tsx`, `src/worker.ts`, the modules extracted by Task 159, Platform control-panel identity/session routes, `ControlPanelIdentitySchema`, `packages/contracts`, `packages/config/{package.json,src/index.ts,src/load-node.ts}`, and existing frontend/backend auth tests.

At `8ae0743`, identity returns only authenticated=true, the request does not consume a Query AbortSignal, keys/poll timing are inline, gcTime=0 is global, and arbitrary error.message is rendered. The config barrel also exports Node/operator loading. Do not copy these as the Projects architecture or mistake a boolean marker for an account discriminator.

Before implementation record authoritative identity/cache state, late-response/account-transition races, known versus unknown mutation outcomes, and public-safe versus secret data. Existing Platform authorization and canonical schemas/errors remain authoritative.

## Locked scope and ownership

```text
feature queries/mutations
→ feature api.ts (route/input/schema selection)
→ lib/api/client.ts (native same-origin fetch + common parsing)
→ explicit dashboard adapter route
→ existing Platform REST/application service
```

- No browser DB/provider/backend imports, semantic DTO copies, deep package-source imports, component fetch calls, or second domain API directory under lib.
- Shared product schemas/IDs/error semantics belong to `@vibeeasy/contracts`; UI-only transport/cancellation/contract-failure types belong to the browser client.
- Query keys live in `src/lib/query/keys.ts`; reusable queryOptions/infiniteQueryOptions and mutation invalidation live in features. UI/preload/cache writes reuse them.
- Approved frontend timing/freshness/retry defaults have one typed browser-safe `@vibeeasy/config` owner; no copied milliseconds in components. Keys are not shared backend DTOs. Visual spacing remains design tokens, not configuration ceremony.
- Preserve Task-99 cookie/origin checks, secure native form POSTs, and server-side auth on every product operation. Do not add access tokens to JS, client-stated identity headers, a new session DB, or a permissive proxy.

## Narrow official research

Inspect pinned versions and verify Query options, cancellation, key identity, inactive retention versus freshness, Router integration/reset, public Vite env exposure, and supported auth identity derivation.

Starting references:

- https://tanstack.com/query/latest/docs/framework/react/guides/query-options
- https://tanstack.com/query/latest/docs/framework/react/guides/query-keys
- https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation
- https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults
- https://tanstack.com/router/latest/docs/framework/react/guide/external-data-loading
- https://vite.dev/guide/env-and-mode
- https://biomejs.dev/linter/rules/no-restricted-imports/

Record guarantee/pinned behaviour versus observation. Do not add new libraries to replace supported existing mechanisms.

## Milestone 1 — Validated transport, safe config, canonical queries

Build the small shared native-fetch client. It owns same-origin credentials, AbortSignal propagation, HTTP handling, JSON parsing, shared schema execution, and normalized failures. Domain operations choose input/output schemas once; screens never cast JSON. Handle unexpected HTML/empty/malformed responses safely, respecting legitimate no-content endpoints. A failed parse or request must never become empty data or fabricated auth success.

Normalize canonical API errors separately from network, cancellation, and contract failures. Preserve safe correlation IDs. Use closed retry/next-action handling, not message matching. Treat resource-specific permission failure separately from auth expiry. Do not render raw Zod/provider/transport messages or leak response bodies/credentials to telemetry. Cancellation is not an alert-worthy crash.

Expose a narrow browser-safe config entry point with no transitive load-node/process/filesystem/Doppler/provider imports. Validate public build-time configuration in one `lib/env.ts`; no secrets in VITE_* and no browser upstream origin selection when same-origin routes suffice. Define documented defaults for identity/product freshness, inactive retention, retries, and any polling/debounce budget; reuse the existing config policy instead of arbitrary literals. Do not promote every constant to an environment variable.

Move identity to feature API/query modules. Use a stable QueryClient per active lifetime, typed key factories and queryOptions reusable by screens and Router preload. No inline query/mutation/invalidation key tuples outside their owner. Keys include all result-changing parameters and safe auth scope; finite/infinite caches never share incompatible shapes. Infinite cursors use pageParam; filter changes reset pagination. No generic key-factory dependency or bespoke search race engine.

Choose intentional staleTime/gcTime defaults; global gcTime=0 does not provide auth safety. Keep query and route caches from duplicating product state. Reads retry only bounded transient cases, never blindly on auth/permission/validation/contract failures. Mutations default to no automatic replay. Focus/reconnect/manual refresh is the default external-agent-change strategy; no permanent fixed identity polling without a documented need. Any required waiting-state polling has a deadline and stops on unmount/navigation/logout/terminal result/hidden inactivity as specified by the feature.

**Gate:** transport/schema/signal/error and key/config tests prove this reference read without adding Projects endpoints.

## Milestone 2 — Verified identity and account-lifetime fencing

Extend the existing shared identity response only as necessary to return a minimal server-verified public user identity or safe equivalent cache discriminator. Derive it from the existing authenticated Principal; do not return session/access tokens, raw internal IDs, provider details, or trust a browser-provided identity. Update producer, same-origin adapter, schema and consumer together. Preserve backend authorization even when the browser cache is stale.

On confirmed sign-out, expiry, identity switch, or canonical auth-invalidating response:

```text
suspend private views/observers
→ cancel in-flight reads
→ discard private Query/mutation and user-sensitive form/UI state
→ reset relevant Router/preload state
→ verify identity before mounting the next private scope
```

Do not let late old-scope read or mutation callbacks populate/cache/toast into the new account. Query cancellation must reach fetch; use the smallest existing lifecycle/key/callback guard needed rather than a new session-state machine. Cached boolean auth, cache clearing alone, or gcTime=0 is insufficient proof. Do not persist private Query state to browser storage. Clear passwords on auth teardown.

Define focus/reconnect and cross-tab auth invalidation using supported browser/host events as needed; signals contain no credentials/private payloads. Revalidate identity before showing private data after a relevant transition. Do not claim instant detection of an unobservable server-side change. A temporary identity-service outage hides/protects private state appropriately but is not proof of logout; failed sign-out must remain a failure, not confirmed logout. Preserve safe internal return navigation without open redirects.

Wire normalized expected errors to inline auth/feature UI; unexpected failures use the Task-159 reporting seam and route/app fallback. Query/Router retries reset the appropriate boundary without replaying mutations. Capture once; do not add reporting hooks to every fetch/hook/component. Tasks 111–112 own eventual Sentry, allowed metadata, CI source maps, and any replay/privacy decision. Runtime errors, query strings, signed URLs, form bodies, and tokens must not leak through this seam.

Client-side mutation cancellation or loss of contact means the backend may have committed. Preserve canonical inspect-first guidance and prevent automatic duplicate POSTs; do not implement Project-specific reconciliation here.

**Gate:** isolated identities and delayed completions demonstrate that old data cannot appear in the next authenticated view.

## Milestone 3 — Enforce ownership and prove the real boundary

Extend Task 159's existing checker/config, not a parallel lint stack. Reject browser fetch outside the transport seam (allow explicit tests/Worker/network infrastructure), scattered import.meta.env, package-source deep imports, unsafe browser config imports, and ad hoc query keys/options at call sites. Use import/AST-aware checks with valid/invalid fixtures including TSX and aliases; avoid brittle assertions about exact script strings. Add documented narrow exceptions only where actual generated/tool code requires them.

Keep tests behavioural and few:

| Proof | Lowest useful boundary |
| --- | --- |
| Valid/invalid/non-JSON identity, canonical errors, signal propagation | Shared client with controlled HTTP fixtures |
| Key input/scope separation and abort/stale response handling | Query/client integration with a fresh QueryClient |
| Auth expiry versus outage, malformed schema, retry classification | Focused UI/Query tests; real public envelopes |
| A→logout→B with a delayed A response/callback | Deterministic Query/UI race test plus account-switch browser journey |
| Render/query retry without duplicate mutation/capture | Existing fallback/reporting seam |
| Same-origin browser identity and cookie isolation | Existing real BFF→Platform→Auth/database browser fixture |

MSW intercepts HTTP in focused failure tests, not Query internals, schemas, Router, or the owning API helper. Unexpected application requests fail loudly; clean handlers/providers/cache between tests. Do not test library internals or unchanged generated primitives. Use user-visible locators and controlled deferred responses/web-first assertions, not sleeps. Inspect request count only where it proves no duplicate side effect.

The browser identity journey must run real frontend client/BFF/Platform/Auth/database behaviour. Local tests may substitute a narrow external-provider boundary but cannot call all-mocked /api traffic backend integration. Reuse existing test harnesses; no new provider infrastructure or destructive test-only endpoint. Cloud verification stays opt-in, captures safe evidence before owned cleanup, and records blocked access honestly.

## Verification

```bash
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm check:architecture
corepack pnpm config:scan
corepack pnpm check
# separately: focused real dashboard identity/account-switch browser command
```

Use actual current scripts; ensure relevant .test.tsx and adapter/contract tests are included. Keep ordinary tests SaaS-independent. Record exact browser/backend components used, fixture substitutions, results, prerequisites, and actual CI trigger coverage. No blanket test retries or arbitrary coverage targets.

## Acceptance

- [ ] One shared validated browser transport and feature API/query ownership replace the shell's ad hoc path.
- [ ] Browser-safe config exports and shared contracts are enforced without Node/server code entering the client bundle.
- [ ] Typed keys/options, meaningful defaults, cancellation and bounded retry/refetch policies have one owner.
- [ ] Verified identity and lifecycle isolation prevent old-account reads/callbacks/cache/form state from entering a new scope.
- [ ] Safe canonical errors, unknown mutation outcomes, route recovery and capture-once seams preserve backend truth and privacy.
- [ ] Positive/negative conformance tests, focused failure tests and a real identity/account-switch boundary prove the rules.
- [ ] Focused/full deterministic checks and explicit browser evidence are reported accurately; no competing framework or auth/D1 redesign.

## Stop/report

Stop with identity as the reference slice. Task 100 implements Projects list/search/create/open using it. Report exact owner paths, public identity schema change, chosen cache/config defaults and rationale, race/retry evidence, trust/bundle proof, test boundaries, CI status, and any external blocker. Keep the guide concise and adoption status accurate.
