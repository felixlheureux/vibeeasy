# Task 112 — Control Panel Observability and Privacy

**Priority:** P1

## Task-size gate — must pass before implementation

One outcome: connect the existing control-panel unexpected-error reporting seam to useful Sentry defect capture and exact-release source maps without exposing auth/preview/customer data.

```text
- existing browser reporting seam + Sentry configuration/source maps
- <=3 milestones
- one capture-once/privacy/symbolication failure model
- no Worker instrumentation, new error framework, replay or alert policy
```

## Goal and dependencies

Unexpected control-panel defects are diagnosable with safe release correlation and readable source locations. Reuse Tasks 159–160's render/route recovery, API error classification and authenticated-lifetime teardown. Task 111 owns server defects; this task owns browser capture. Do not install competing boundaries or change the working auth/Query topology.

Read `tasks/TEMPLATE.md`, Tasks 99, 101, 103, 159, 160, 16 and 111, `apps/control-panel/AGENTS.md`, `docs/control-panel-frontend.md`, `docs/testing.md#control-panel-tests`, `docs/configuration.md`, `docs/external-dependency-research.md`, and current frontend reporting/build/deployment code.

## External research

Verify pinned Sentry Browser/React and Vite integration behaviour: React/Router boundary capture, duplicate-capture interactions, source-map debug IDs/releases, default PII/breadcrumb/network integrations, trace propagation, and CSP requirements. Do not assume that adding an SDK boundary means existing callbacks should also capture the same exception. Session Replay remains disabled; enabling it needs separate approved privacy work.

## Locked invariants

- One reporting owner captures one unexpected client defect once. Reuse the small existing seam; no captureException in every fetch/hook/component/catch and no overlapping React/Router/root hooks reporting the same error.
- Expected canonical API/form/auth errors and intentional aborts do not become crash alerts. UI recovery remains independent of Sentry availability. Reporting failure never changes a product result or blanks the fallback.
- Use existing safe correlation/classification policy. Public Project/deployment identifiers only where allowed; no raw internal/provider/session identity, user email/name, raw response bodies, query keys containing private search text, customer source/prompts or arbitrary exception attachments.
- Cookies, bearer/session tokens, passwords, form values, signed preview URLs, and sensitive query strings must be absent from events, breadcrumbs, network telemetry and console capture. Prefer not collecting them over regex-only cleanup after collection.
- Do not scrape or attach generated application/preview contents. This is control-panel defect reporting, not customer application analytics.
- Logout/confirmed identity change clears scoped telemetry context, including late callbacks from the old lifetime. Never claim an unobservable server change is detected instantly.
- Release/debug-ID/source maps identify the exact deployed browser bundle, separately from Auth/Platform artifacts. Upload credentials stay in CI/operator tooling and never VITE_* or browser/runtime data. Maps are not publicly served by default.
- Session Replay and browser analytics remain OFF. Trace/baggage propagation, if deliberately enabled, is restricted to explicit trusted first-party targets; never preview origins or arbitrary hosts. Do not add duplicate tracing automatically.
- Use the canonical public-config boundary for public Sentry options; do not scatter environment access or loosen CSP/connect-src to wildcards. A public DSN is not a source-map upload credential.

## Engineering proof obligations

```text
one controlled React/route defect → one symbolicated event
expected API/form/auth failure and cancellation → no crash event
boundary reset/navigation still works when Sentry is blocked/unavailable
payload/breadcrumb URL/body/context excludes credentials and private data
stack maps to exact deployed repository source
logout/account switch clears context and rejects late old-scope attribution
preview request receives no Sentry trace/baggage headers
```

## Implementation playbook

### Milestone 1 — Connect the existing reporting owner

Initialize the minimal researched browser integration once with explicit release/environment and conservative capture defaults. Keep the existing app/route fallback hierarchy. Either integrate its callback or deliberately migrate capture ownership to the SDK with the old duplicate hook removed; do not accumulate two systems. Use allowlisted reporting context and retain canonical public error/operation IDs only where safe.

### Milestone 2 — Exact artifact maps and privacy proof

Generate/upload maps through deployment-only credentials for the actual control-panel build, then block/remove public maps according to the build strategy. Validate client bundle/config contains no upload secret or Node/operator code. Add focused event/breadcrumb/propagation tests through the reporting seam; use deliberate fixture credentials, form/query values and tokenized URLs to prove omission. Do not capture real customer data for tests.

### Milestone 3 — Deployed capture and recovery

Trigger one controlled production-shaped unexpected defect and one expected API error. Inspect event count, grouping, exact source location and safe metadata. Exercise fallback/retry with reporting unavailable and account-context clearing. Check actual Worker CSP/headers without broadening policy for convenience. Use owned non-production fixtures and protected diagnostic artifacts.

## Verification and acceptance

```bash
# current control-panel focused typecheck/test/build and reporting-seam tests
corepack pnpm config:scan
corepack pnpm check
# separately: deployed browser Sentry/source-map/privacy verification
```

Use current commands; mocks demonstrate payload policy, not successful deployed symbolication. Skipped/unconfigured Sentry verification is not a pass.

- [ ] The existing reporting seam produces one unexpected browser defect without duplicate boundary/SDK/console capture.
- [ ] Expected product errors and cancellations remain quiet; recovery works independently of reporting.
- [ ] Auth/preview/form/customer material is not collected or emitted, including breadcrumbs, URLs and account transitions.
- [ ] Tracing targets and CSP are explicitly constrained; Replay/analytics remain disabled.
- [ ] The exact deployed browser artifact symbolicates to source with no public/upload credential exposure.
- [ ] Focused/full checks and real deployed evidence pass and are accurately recorded.

## Stop/report

Stop when browser defects are safely diagnosable. No Worker telemetry, auth/cache redesign, replay, analytics, or generic reporting framework. Report reused capture owner, research/pinned versions, release/map evidence, duplicate/privacy/fallback/account-isolation tests, deployed result, cleanup, docs impact, deviations and remaining blockers.
