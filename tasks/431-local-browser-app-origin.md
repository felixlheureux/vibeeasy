# Task 431 — Support Local Browser Verification of App Authentication

**Status:** Complete locally — 2026-10-13. **Priority:** P0. **Parent:** [428](428-container-browser-verification-plan.md). **After:** [430](430-workspace-verification-images.md). **Next:** [432](432-agent-browser-tool-retirement.md).

## Task-size gate

One outcome: the App starter's existing authentication works through both its human Working preview origin and the native browser's exact local development origin. Three coupled owners: App auth factory, development binding/configuration and immutable starter packaging. Two milestones, one origin-admission model. No new auth service, generic reverse proxy or account-management workflow.

## Engineering-quality gate

**A/B — path:** templates/app/vite.config.ts development bindings → src/server/env.ts and auth.ts → existing auth routes/getSession/requireUser → Better Auth/D1. Inspect the platform's current runtime-origin issuer and generated template artifact publisher. Reuse the narrow VIBEEASY_APP_ORIGIN contract and app-owned Better Auth; do not modify Platform/Auth login or infer trusted origins from arbitrary headers.

**C — state:** local and preview clients exercise the same current Working application and D1, while browser cookies remain separately scoped. No dev-server restart with a global localhost origin, no second D1/test copy represented as current Working, and no session/source reset. Existing Projects retain their exact auth source and data; compatible image tooling is not an automatic source migration.

**D — trust:** only development serving may accept the exact fixed loopback origin plus the existing canonical preview origin. Production retains its existing single trusted origin and HTTPS/cookie protections. Unknown Host/Origin/forwarded headers, ports and redirect targets must fail closed. No wildcard localhost/preview domains, disabled CSRF, globally insecure cookies or credential copying from the dashboard.

**E — upstream:** current App pins Better Auth1.7.7. Official options describe dynamic baseURL allowedHosts, request-specific URL construction, trustedOrigins and cookie consequences. Check the pinned source/types before using it; current docs alone do not establish availability. If needed, choose a small strictly allowlisted per-request factory using supported APIs, not unconstrained host inference or custom auth cryptography.

**F — constants:** local host/port and development-only binding have one typed owner shared with runtime/template generation; reuse DEV_SERVER_PORT. The production path must not receive the development capability. No user-set arbitrary origin override or environment knob for weakening security.

**G — proof:** actual workerd/D1 + real Chromium → signup/login/session and owned-data access from local and preview clients; server boundary → foreign origin/host rejection and production no-loopback policy; immutable catalog → new exact artifact without old source replacement. No dashboard design/Form change.

## Goal / required context

Read AGENTS.md, docs/README.md, app-standard.md, architecture.md, configuration.md, code-architecture.md, testing.md, debugging.md, external-dependency-research.md, parent428, Task429 and TEMPLATE.md. Inspect templates/app/src/server/{auth,env,index}.ts, routes/auth.ts, vite.config.ts, tests/worker/auth.runtime.test.ts, tests/worker/signup-closed.runtime.test.ts, the current runtime-origin/secret binding owner and apps/platform/src/projects/templates registry/artifact generation.

Simply adding localhost to trustedOrigins may leave baseURL, redirect or cookie behavior wrong. Prove the whole ordinary sign-in/session path without changing the dashboard viewer's origin.

## Locked implementation direction / external research

Choose one documented script-facing local origin, using the existing fixed development port. Admit it only through trusted development configuration. Resolve the auth request's effective origin from exact allowed values before giving it to Better Auth. Inspect [Better Auth options](https://better-auth.com/docs/reference/options) and pinned1.7.7 types for URL, callback and secure-cookie handling.

Do not replace the canonical preview origin globally, run a second application for testing, introduce an origin-emulation/TLS proxy or use the remote Browser Run as a fallback. Local verification deliberately does not certify external preview routing or iframe/HMR.

Publish a new immutable starter revision through the existing artifact/catalog mechanism, with frozen source/package/cache inputs. Existing retained artifacts stay intact. For an old Project requiring a source adaptation, document the narrow inspected change and its limits; apply it only during authorized normal development, never during ensure, image rollout or source recovery. A blocked Project remains blocked.

## Implementation playbook

### Milestone 1 — development-only exact origin handling

Implement the smallest supported auth/config change and direct server negatives. Keep secrets out of source/build output, authentication app-owned, existing two-user ownership and closed-signup behavior intact. Prove production configuration cannot accept loopback or arbitrary forwarded-origin values.

### Milestone 2 — real local flow and immutable packaging

Use the installed native Chromium to exercise ordinary signup/sign-in/session and a protected action on the real Working app. Reuse current preview/auth fixtures to preserve the canonical preview path, without requiring new Browser Run acquisitions. Package a new immutable App artifact and coherent documentation through the existing publication inputs; do not publish/reset customer resources under this local implementation task.

## Failure/recovery / verification

Wrong/missing development binding → explicit configuration failure, not host inference. Foreign origin/callback → reject. Failed auth request is not proof of invalid credentials or permission to replace accounts. Lost interaction result follows existing inspect-first behavior; do not automatically repeat account creation.

Run selected actual worker/D1 auth tests and native Playwright flow, retained negative origin/production tests, frozen template check/build and artifact consistency checks, then affected architecture/docs and fresh corepack pnpm check. Record exact selectors and cleanup; no broad cross-browser matrix. Task434 owns matching hosted publication/preview proof.

## Documentation impact / acceptance criteria

Update the App README/AGENTS and app-standard's development origin contract, plus current artifact/catalog docs where semantics change. Provide precise existing-Project compatibility limits.

- [x] Native Chromium can authenticate and exercise protected behavior against the current Working app and D1.
- [x] Human preview authentication retains its canonical origin and scoped cookies without restarting/reconfiguring the server for local tests.
- [x] Only the exact development origin is additionally accepted; foreign host/origin/callback and production loopback cases reject.
- [x] Existing app secret/session/data and two-user/closed-signup policies remain intact; no global cookie/CSRF weakening.
- [x] New immutable starter packaging is coherent; retained artifacts and existing Project source are never silently replaced.
- [x] Focused real dependency proof, template/affected checks and fresh full gate pass;434 owns hosted evidence.

## Stop / completion report

Stop at dual development-origin support, without production multi-domain auth or customer migration. Report TEMPLATE fields, exact pinned URL/cookie mechanism, direct negative and actual browser evidence, immutable artifact identity and old-Project limitations.

## Implementation record — 2026-10-13

Human override: keep App at v1. Use the established zero-reference guarded
replacement, retaining the previous exact artifact. No Project deletion or source
upgrade is authorized. The guard verifies both active and archived references;
434 owns matching hosted migration/publication.

Authoritative path: App Vite serve vars → app-owned exact origin admission →
request-aware Better Auth factory → existing auth routes/session/Notes → Working
D1. No new platform login path. App D1 remains authoritative for accounts/data;
origin selection is pure and request-local. Better Auth owns session/account
atomicity, uniqueness and rate limits. Lost mutations remain inspect-first.
Canonical preview origin/Working key are trusted bindings; URL/Host/Origin/proxy
headers are untrusted selectors that cannot add values to the allowlist.
`packages/config/src/development-app.ts` owns the fixed port/local origin and its
standalone packaging copy; Vite serve projects the capability without an override.
Live never receives it. No new timeouts or provider resources.

Research: official Better Auth options and v1.7.7 release checked, plus pinned
1.7.7 context, URL, origin-check and cookie source. Dynamic baseURL supports
allowedHosts but automatic mixed-protocol cookie selection depends on environment;
a strictly admitted per-request static baseURL uses the pinned protocol-specific
cookie behavior. CSRF and callback checks stay enabled. Pinned Cloudflare Vite
1.57.0 source reads forwarded protocol; the existing preview proxy sets exact
localhost transport and canonical forwarded host/protocol. Official Vite API and
Workers best-practice docs checked. No broad trustedProxyHeaders inference.

Docs impact: app-standard, architecture, code-architecture, configuration,
testing/local-development and App README/AGENTS; packaging and compatibility
limits change, public MCP surface does not.

First focused test: sandbox prevented loopback listening before any tests.
Rerun with authorized local-runtime access executed15 tests:14 passed, one
negative callback fixture reached Better Auth's rate limit on its fourth probe.
This is test-fixture interference, not origin admission failure. Callback probes
now have independent existing beforeEach D1 fixtures; rate-limit policy is unchanged.

Next expensive experiment: exact immutable App startup in the existing native
container, offline frozen dependencies, installed Chromium signup/login/session
and protected data, then canonical preview-proxy auth against the same app/D1.
Worker-only tests cannot establish real browser cookie acceptance or Vite transport
behavior. Selected one disposable native fixture; existing image's dependency
inputs are unchanged, so no image build is needed before this experiment. Cleanup
closes exact browser/context/profile/run files, then destroys only its receipt-owned
compute through the established native harness. No hosted/customer resources.

Native first-failure evidence: exact image
`sha256:d94621068989be5eda72bb7548959f4dc3bb9eda4c103dae1358691fdd07f274`,
App artifact `5ce4b7d98430638b12cb5a1b2fbaa3dfd27defb03400105aceeb608cd4193f8a`.
Preparation/install/migrations succeeded; managed launch returned generic native
supervision failure before readiness/Chromium (68.86s test). All3 owned creations
cleaned, zero residue. Pinned supervisor source requires exactly43 base64url bytes
for the managed auth pipe; this fixture supplied an arbitrary human-style secret.
Hypothesis: invalid fixture input, not App/Vite timing. Correct only the fixture to
use the existing Working HKDF derivation. Disproved if the unchanged selected
native path still fails at managed launch. No product/timeouts altered. Cheapest
source observation identified this validation rule; real native rerun is required
to prove the supported pipe and subsequent browser/transport path.

Workerd focused corrected fixture:19/19 passed. Initial registry test had mistakenly
inserted extra retained constants in calls; corrected test arguments, then7/7
passed. Typecheck identified Node/Worker URL type overlap in a new filesystem test;
use the existing Node URL import pattern.

Second native run used the supported derived Working key. Managed Vite startup
and browser signup-page/form interaction succeeded; first unconfirmed boundary
was signup acknowledgement/session before Notes, then the10s browser locator clock
expired (115.77s total). Original180s native test/60s command bounds did not expire;
command returned completed/nonzero, all3 owned creations cleaned. No signup replay
or timeout increase. Next smallest experiment: unchanged existing local Vite/D1
HTTP fixture isolates transport/auth from native/browser overhead; instrument only
the fixture to assert actual signup response status before awaiting Notes. A missing
Notes locator alone is not evidence of cookie or SQL failure.

Cheaper local Vite/D1 proof reproduced signup403. Synthetic fixture-only observation
confirmed URL and Host are exactly127.0.0.1:5173, capability/secret present, but
pinned Vite adds `x-forwarded-host:127.0.0.1:5173` with no forwarded protocol.
The factory wrongly classified that corroborating hint as the preview proxy shape.
Correction: an already admitted direct URL may have only exactly corroborating
forwarded host/protocol; headers never select a different origin. The distinct
localhost preview transport still requires both exact canonical hints. This also
preserves ordinary HTTPS edge hints in production without adding loopback trust.
Added actual workerd regressions for observed Vite shape and strict hint mismatch.
Next experiment is the same cheap local Vite/D1 fixture; native rerun waits for it.

Corrected cheap local Vite/D1 fixture passed signup/session/protected write,
server restart and retained rows/new migration. Probe script and its exact copied
source/D1 were removed. App package check passed43/43 tests (including actual
workerd/D1 negatives, retained two-user/closed-signup/rate-limit/privacy coverage),
TypeScript and production build. Generated production Wrangler config has no
Working origin, local capability or secret var. Affected imported runtime/workspace
and immutable-registry checks passed60/60. Architecture, docs, Sandbox/cache
parity and diff whitespace checks passed. PostgreSQL catalog proof passed2/2;
the changed final descriptor will be exercised again by the fresh full gate.

Final expensive acceptance question: does the clean integrated candidate preserve
all deterministic repository contracts, including fresh PostgreSQL admission and
both protocol/runtime consumers? Focused owner checks cannot certify the repository
contract. Run `corepack pnpm check --force --summarize` once after native completion;
no cloud/customer target. Existing local Docker/Testcontainers/local Worker owners
must settle; ordinary Turbo summaries are retained acceptance evidence. No image
build/deployment/reset is required; dependency/cache inputs are unchanged and434
owns hosted publication. First failures remain recorded above.

Final native proof passed1/1 in113.90s (121.89s harness), unchanged clocks and
exact new App artifact
`app/1/sha256:3b02ebd05a03590e9a078101bea2aee77e1918e779fa6828aa94318c96d3142e`,
initial Git `e0fa8137f591867a92d629479e62237ac8f826b0`. Actual image-owned upstream
Chromium signed up, accepted its host-only local cookie, resolved session, wrote
protected Notes, logged out, signed in and reloaded. Canonical preview proxy
sign-in then returned a Secure host-only cookie and read the same Working rows.
Managed dev-process identity stayed unchanged; exact local Git remained clean.
All3 owned native creations removed, zero residue. This proves native/local
application auth and the existing proxy shape;434 still owns external preview,
iframe/HMR, hosted cookies and supported-host image consumption.

First fresh full gate failed at historical Starter-retirement migration proof:
24 successful/30 scheduled, zero cached,4m3.688s; summary
`.turbo/runs/3KdzqomX7fPRPKaA3VhueWgtuU3.json`. The fixture deliberately retains an
App while migrating through every newest migration. Its Starter retirement succeeds,
but the new App replacement correctly refuses that surviving reference. This is
fixture scope drift, not permission to weaken the zero-reference guard.
Correction: retain the fixture's complete Starter-retirement/current-schema proof
through0028 and explicitly prove0029 rejects its surviving App while preserving
both exact catalog source and Project row. No product guard, coverage or timeout
is weakened. Next cheapest proof selects this fixture plus new catalog/cutover
and migration tests in actual PostgreSQL; then rerun the required full gate on the
clean candidate. Same non-cloud target/owned cleanup and acceptance question as
above; the observed failing fixture correction is new evidence for this repeat.

Focused historical-retirement/new-cutover/migration PostgreSQL regression passed
3/3 after the scope correction. Repository baseline is
`1da12afbceff032403578702d745e5d2ef7a1364` (430 completion); unrelated worktree
changes were absent initially. The data-only catalog SQL follows existing custom
migration journal practice and changes no schema; a redundant copied schema
snapshot was removed during final cleanup. Applied SQL/history stays intact.
Second fresh complete gate is running against the corrected fixture. Native
product inputs/auth artifact are unchanged from the passing native proof.

Audit correction: the first full gate had two historical-fixture failures, not
one; its development-state failure was initially missed when inspecting only the
final Starter failure. Second full gate still correctly refused that surviving
App in the development-state fixture. Stop broad repeats and audit every journal
consumer: only Accounts, Database, Starter retirement and development-state
construct old migration histories. Accounts already proves new cutover; Database
removes all old references before its upgrade. State now retains its complete
legacy/concurrent/monotonic/authorization proof through0028 and explicitly checks
0029 refuses its surviving App without changing its source or state. No source
guard/test invariant is relaxed. Select all four historical fixtures plus the
current migration test after the in-flight gate settles; inspect every result
before any further complete gate. Earlier failures remain failures.

Second full result:28 successful/30 scheduled, zero cached,5m52.13s; summary
`.turbo/runs/3Ke0oyBiZkkRTDhlA8IKqqmn3FW.json`. Only development-state remained
failing. All audited historical fixtures plus current migration proof now pass
5/5 (7.77s), including original DB backfill/admission, Accounts, state concurrency,
Starter preservation and both refusal-on-survivor assertions. Every failure was
inspected. Fresh full acceptance is justified by this focused comprehensive
migration-consumer correction; same final question/target/cleanup, no product
change since native auth proof. This is not an unchanged expensive retry.


## Completion report

Implemented:
- Exact local `http://127.0.0.1:5173` authentication during Vite serve, retaining
  canonical human preview and single-origin HTTPS production policy.
- Request-specific admitted static Better Auth baseURL/trusted origin and cookie
  behavior across existing auth routes/session/Notes. No global origin reset.
- App stays v1 by human override.63-file exact artifact, guarded additive0029
  catalog replacement and retained previous artifact. Applied history unchanged.

Engineering evidence:
- Authoritative path reused: App Vite → narrow AppBindings → origin admission →
  existing Better Auth/D1 factory and routes/session helpers; Platform identity
  and preview authorization are separate and unchanged.
- State/concurrency: one Working D1/key, request-local origin selection, library
  account/session uniqueness and database rate limits; PostgreSQL writer lock,
  exact prior descriptor and zero active/archived references guard replacement.
  Rejected migration transactions preserve source, Project rows and immutability.
- Config ownership: config-owned fixed DEV_SERVER_PORT/LOCAL_APP_ORIGIN with exact
  standalone packaging parity; serve-only capability has no environment override.
  Build/publication omit it. No runtime/instance/test timeout changes.
- Applicable contracts/developer proof: actual workerd/D1, native offline frozen
  install and Chromium, retained Notes/two-user/closed-signup/privacy tests,
  real PostgreSQL migration/admission and exact immutable-source/cache parity.
- Avoided shortcuts: no host wildcard/proxy inference, CSRF disablement, dashboard
  credential copying, alternate app/D1, automatic old-source upgrade, replay of
  unknown account interaction, provider mock or new auth service.

Research:
- [Better Auth options](https://better-auth.com/docs/reference/options) and
  [v1.7.7 release](https://github.com/better-auth/better-auth/releases/tag/v1.7.7),
  pinned context/URL/origin/cookie source: static per-request baseURL selects
  protocol-specific cookie attributes, while retaining provider CSRF/callback checks.
- [Cloudflare Vite API](https://developers.cloudflare.com/workers/vite-plugin/reference/api/)
  and [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/),
  pinned Vite1.57.0 types/source and existing preview proxy. Local observation
  established the exact corroborating forwarded-host shape; native proof verified
  the supported transport. Documentation and observed behavior are distinguished.

Tests:
- Standalone App check:43/43, typecheck and production build passed. Actual generated
  production config excludes local capability, Working origin and secret vars.
- Affected imported unit/registry/runtime/workspace selection:60/60 passed.
- Audited historical/current PostgreSQL migration selection:5/5 passed, with
  active/archived refusal and retained-source/state invariants.
- Native Chromium/App/D1:1/1 passed,113.90s; all3 owned native creations removed,
  exact clean source and unchanged dev-process identity. Native image reused
  because exact package/lock/policy inputs did not change; no image build needed.
- Final `corepack pnpm check --force --summarize`:32/32 successful, zero cached,
  5m51.818s; `.turbo/runs/3Ke1kYtrDbYkv9lXU7wIkOflKPS.json`.
- Earlier failures and scope corrections remain recorded above; they are not passes.
  Final docs/diff and clean-candidate registry checks follow completion bookkeeping.

Failure/recovery evidence:
- Real auth/server negatives reject foreign host/origin/port/forwarded hints and
  callback targets without credential writes. Production loopback/invalid local
  capability fail closed. Existing two-user, logout, closed-signup, duplicate-email,
  rate-limit and safe-error regressions pass.
- Native flow uses ordinary signup/login/session/protected writes; successful local
  interaction is not proof of external preview routing. Preview-proxy auth reads
  those same Working rows and returns Secure host-only cookies without restart.
- Catalog migration replay uses its existing ledger. Rejected source replacements
  preserve active/archived Projects and historical state. No unknown provider
  outcomes were replayed; native fixture reset is separately owned test authority.

Provider/cloud/AX evidence:
- Actual local workerd/D1 and offline Docker/native Chromium executed. Native
  harness retains existing privileges and uses amd64 on arm64; no hosted claim.
- No deployment or customer/provider mutation.434 owns matching hosted rollout,
  external preview/iframe/HMR/cookie and supported-host image acceptance. Existing
  scripted AX/protocol suites passed in the full gate; no new inference/host test.

Docs impact: updated app-standard, architecture, code-architecture, configuration,
local-development, testing and App README/AGENTS for exact admission, packaging,
proof limits and existing-Project adaptation; corrected adjacent stale retired-
verifier description to the already implemented publisher boundary.

Deviations from task: direct human override keeps App at v1 through the established
zero-reference guarded replacement; prior exact source remains resolvable. No
assumed absence of hosted references is claimed; rollout must pass the guard.

Follow-ups intentionally not done:432–434 and436–440; no remote-browser retirement,
human preview lifecycle work, hosted rollout or customer source migration.

Debug residues: temporary probe/script/source/D1 and owned native fixtures removed;
redundant copied schema snapshot removed. Exact temporary gate logs removed after
bounded evidence preservation. Ordinary Turbo summaries, reusable developer image
and standard generated build/tool caches are intentionally retained under their
existing owners. No temporary product instrumentation/bypass/trace/profile or
unresolved owned resource remains. Tracked/untracked changes reviewed.

Final cleanup/bookkeeping verification: registry7/7 passed after exact temporary
log removal; final docs and diff-whitespace checks passed. Worktree contains only
intentional implementation, tests, retained artifact, additive SQL, docs and queue
updates. Queue now selects432; parent428 remains open for its remaining children.
