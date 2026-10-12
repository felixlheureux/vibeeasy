# Task 16 — Sentry Closed-Beta Observability — Parent Plan

**Priority:** P1 — pre-beta blocker

**Status:** Complete with human-directed Task 113 regression-verification waiver
— 2026-10-11. Tasks 111–112 hosted capture/privacy/source-map proof and Task 113
actual Slack new-alert/noise proof are accepted; further regression delivery
testing was waived, not passed. See the child evidence records.

> **Parent plan — do not assign directly.**
>
> The beta observability goal is intentionally narrow: actionable Sentry defects for VibeEasy's first-party Auth Worker, Platform Worker and control-panel browser, exact source maps, strict privacy, and a minimal operator alert/runbook loop. Cloudflare's existing native Workers Logs/traces remain available for deeper diagnostics; this plan does not add a custom OpenTelemetry/Logpush pipeline.

## Goal

Make unexpected first-party beta defects arrive in Sentry once, symbolicated to the exact deployed source, without collecting customer/auth secrets or introducing a second telemetry architecture.

## Current architecture / starting point

Already implemented:

~~~text
Platform
→ typed private Telemetry + capture-once boundary
→ safe public error normalization is separate
→ Cloudflare Workers Logs/traces already enabled in development
→ pnpm diagnose can query Cloudflare observability

Auth
→ dedicated Worker/Hono/OAuth/session boundary
→ Task 111 complete: unexpected-defect Sentry capture and exact source maps

Control panel
→ React/TanStack error boundaries
→ one deliberate reportUnexpectedError(...) seam
→ Task 112 complete: private browser Sentry capture and exact source maps
~~~

This means Phase M does **not** need a new logging framework, OTel library, metrics service or generic observability package.

## Locked product / engineering decisions

~~~text
- Sentry is the beta defect/issue system.
- Cloudflare native Workers Logs/traces remain the supporting server diagnostic system.
- No Cloudflare→Sentry OTLP export task for beta.
- No new Logpush pipeline.
- No custom metrics/dashboards platform.
- Use the official current Sentry Cloudflare SDK for Worker defects if current research still supports it.
- Use the official current Sentry React/browser SDK for control-panel defects.
- Use exact deployed source maps for Auth, Platform and control-panel bundles.
- Auth, Platform and control panel use separate Sentry projects/DSNs so issue grouping, privacy and alerts are isolated by surface.
- Existing VIBEEASY_RELEASE Git SHA remains the immutable release identity.
- No Sentry tracing/performance monitoring in beta unless a later explicit task justifies it.
- Session Replay is OFF.
- Browser analytics/user feedback are OFF.
- sendDefaultPii remains false; no user email/name/session identity is attached.
- No request bodies, auth headers, cookies, bearer tokens, passwords, preview signed URLs, customer source/SQL/DOM/prompt/output or provider credentials enter Sentry.
- Existing public error/retry semantics never change because Sentry is unavailable.
- Expected domain/auth/validation outcomes do not create Sentry defect noise.
- No duplicate exception capture through overlapping SDK/log/export paths.
~~~

## Configuration and secret ownership

The child tasks must extend the canonical `@vibeeasy/config` contract rather than reading arbitrary environment variables.

### Runtime ingestion DSNs

~~~text
SENTRY_AUTH_DSN
→ secret
→ Doppler
→ Auth Worker secret only

SENTRY_PLATFORM_DSN
→ secret
→ Doppler
→ Platform Worker secret only

SENTRY_CONTROL_PANEL_DSN
→ intentionally browser-public provider coordinate
→ Doppler/config source
→ control-panel build only
→ may appear in the browser bundle by design
~~~

Treat the server DSNs as secrets operationally even though a Sentry DSN uses a public ingestion key; they must not be unnecessarily exposed to another runtime.

### Source-map upload credentials / coordinates

~~~text
SENTRY_AUTH_TOKEN
→ operator credential / secret
→ Doppler dev_ops / prd_ops
→ source-map upload tooling only
→ NEVER Auth/Platform Worker secret
→ NEVER browser bundle / VITE_* / Wrangler vars

SENTRY_ORG
→ non-secret deployment coordinate
→ tooling only

SENTRY_AUTH_PROJECT
SENTRY_PLATFORM_PROJECT
SENTRY_CONTROL_PANEL_PROJECT
→ non-secret Sentry project slugs
→ tooling only
~~~

Source-map upload uses the existing deploy tooling boundary. The upload token is not reused as a runtime DSN and must never be projected through a Worker binding.

### Existing derived context

~~~text
VIBEEASY_ENVIRONMENT
VIBEEASY_RELEASE
→ existing canonical environment/release identity
→ reuse; do not create SENTRY_RELEASE or duplicate environment knobs
~~~

Task 112 may add one explicit browser-build destination type/helper to the config contract if required by the current Vite projection. Do not scatter raw `process.env` / `import.meta.env` reads.

## Current upstream direction — revalidate before implementation

As of 2026-10-06:

- `@sentry/cloudflare` is Sentry's official Cloudflare Workers SDK and supports ESM Workers with the Node compatibility flag.
- Sentry's Vite plugin supports source-map upload using a build-only auth token.
- Cloudflare Workers supports native logs/traces and optional OTLP export, including Sentry, but that export is not required for this beta defect scope.
- Cloudflare Workers can also upload source maps to Cloudflare, but Sentry symbolication must be proven using Sentry's own supported source-map mechanism for the exact Sentry project/artifact.

Re-check current official Sentry/Cloudflare docs and exact package versions in each executable child before coding.

## Executable child tasks

1. [`111-sentry-defect-capture-and-source-maps.md`](111-sentry-defect-capture-and-source-maps.md) — Auth + Platform Worker Sentry defect capture, runtime DSN/config projection and exact Worker source maps.
2. [`112-control-panel-observability-and-privacy.md`](112-control-panel-observability-and-privacy.md) — control-panel React/browser Sentry capture, strict privacy and exact Vite source maps.
3. [`113-beta-observability-alerts-and-runbook.md`](113-beta-observability-alerts-and-runbook.md) — minimal Sentry new-issue/regression alerts and operator diagnosis runbook.

Task 110's Cloudflare→Sentry OTLP export plan is cancelled for beta. Native Cloudflare observability remains in place and can be exported later if actual operating evidence justifies it.

Current status (2026-10-11): Tasks 111–112 are complete with clean development
rollout and real privacy/symbolication evidence. Task 113's
[beta defect runbook](../docs/beta-defect-runbook.md) and three project-specific
new/regression Slack rules are configured. The operator explicitly authorized
the existing verification-token update and chose existing Slack integration
`#alerts`; its test and all three controlled new-defect notifications were received.
Unresolved repeats, including after throttling elapsed, produced no extra rule
runs. The operator stopped further provider-feature testing; regression delivery
remains unverified with its unsuccessful attempt preserved in Task 113. This
human waiver closes the remaining proof obligation without claiming a pass.
Current Sentry uses organization-owned alerts scoped to existing project Issue
Streams, without new collection or monitor resources.

## Parent completion condition

Task 16 is complete when Tasks 111–113 are complete and real development evidence proves:

~~~text
Auth unexpected defect
→ one Auth Sentry issue/event
→ correct release/environment
→ symbolicated Auth source
→ no secret/request payload leakage

Platform reportable defect
→ one Platform Sentry issue/event
→ same error_id as private diagnostic context where applicable
→ symbolicated Platform source
→ expected product errors stay quiet

Control-panel unexpected defect
→ one browser Sentry issue/event
→ exact browser release/source
→ no session/auth/form/preview/customer data

minimal alert
→ operator notification for a controlled new/regression issue
→ runbook leads from Sentry issue to useful server diagnostics where applicable
~~~

Do not implement this parent directly.
