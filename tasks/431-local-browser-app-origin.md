# Task 431 — Support Local Browser Verification of App Authentication

**Status:** Queued — 2026-10-12. **Priority:** P0. **Parent:** [428](428-container-browser-verification-plan.md). **After:** [430](430-workspace-verification-images.md). **Next:** [432](432-agent-browser-tool-retirement.md).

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

- [ ] Native Chromium can authenticate and exercise protected behavior against the current Working app and D1.
- [ ] Human preview authentication retains its canonical origin and scoped cookies without restarting/reconfiguring the server for local tests.
- [ ] Only the exact development origin is additionally accepted; foreign host/origin/callback and production loopback cases reject.
- [ ] Existing app secret/session/data and two-user/closed-signup policies remain intact; no global cookie/CSRF weakening.
- [ ] New immutable starter packaging is coherent; retained artifacts and existing Project source are never silently replaced.
- [ ] Focused real dependency proof, template/affected checks and fresh full gate pass;434 owns hosted evidence.

## Stop / completion report

Stop at dual development-origin support, without production multi-domain auth or customer migration. Report TEMPLATE fields, exact pinned URL/cookie mechanism, direct negative and actual browser evidence, immutable artifact identity and old-Project limitations.
