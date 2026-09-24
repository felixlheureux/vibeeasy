# Task 112 — Control Panel Observability and Privacy

**Priority:** P1

## Task-size gate — must pass before implementation

One outcome: instrument the closed-beta control-panel browser with useful defect capture and exact-release source maps while keeping auth/preview/customer data out of telemetry.

```text
- control-panel browser error boundary + Sentry browser config/source maps
- <=3 milestones
- one browser privacy/symbolication failure model
- no Worker telemetry/alert work
```

## Goal

Make unexpected control-panel defects diagnosable in Sentry with readable source locations and safe release/session correlation, without leaking Better Auth credentials, preview bootstrap tokens, form values, or generated-app content.

## Required context

Read:

```text
tasks/TEMPLATE.md
tasks/99-control-panel-authenticated-shell.md
tasks/101-control-panel-project-overview-and-preview.md
tasks/103-control-panel-lifecycle-and-recovery.md
tasks/16-sentry-and-otel-export.md
tasks/111-sentry-defect-capture-and-source-maps.md
docs/external-dependency-research.md
current control-panel build/deploy/error boundary
```

## External research questions

Verify the current Sentry Browser/React SDK, Vite source-map upload integration, trace propagation/CORS behavior, default PII/breadcrumb/request capture, and Session Replay masking behavior for the pinned versions.

## Locked decisions / invariants

```text
- browser telemetry is for control-panel defects, not generated-app/customer analytics;
- Better Auth cookies/session secrets remain HttpOnly and must not appear in events;
- preview signed bootstrap URLs/tokens are scrubbed from URLs/breadcrumbs/network telemetry;
- project/app/deployment public IDs may be attached only through existing safe context policy; no user email/name/source text;
- input/form values are not captured generically;
- generated preview content is not scraped/attached to control-panel events;
- release/source maps identify the exact deployed control-panel bundle;
- Session Replay is OFF by default for beta unless a separate implementation proves masking/blocking for auth/project/preview surfaces; this task may leave it disabled;
- frontend API expected/domain failures are not automatically defects; report only unexpected client/platform failures according to canonical classification where available;
- Sentry trace/baggage propagation is allowlisted only to VibeEasy first-party origins if enabled; never generated preview origins/arbitrary hosts.
```

## Engineering proof obligations

Prove:

```text
- controlled unexpected React/browser error creates one symbolicated event;
- expected 4xx/canonical UI errors do not create noisy defects;
- event/breadcrumb URLs have auth/preview sensitive query material removed;
- Authorization/Cookie/session/preview token/form values are absent from captured events;
- source maps map production bundle stack to source;
- logout/user switch clears user-scoped telemetry context;
- generated preview origin receives no Sentry tracing headers from control panel.
```

## Prohibited shortcuts

```text
- enable `sendDefaultPii` blindly;
- enable Session Replay with default masking and call privacy solved;
- capture all fetch request/response bodies;
- propagate sentry-trace/baggage to `*`;
- attach user email/name for convenience;
- log tokenized preview URL as breadcrumb;
- expose source-map upload auth token to browser build/runtime.
```

# Implementation playbook

## Milestone 1 — minimal browser defect integration

Initialize one browser observability boundary at app bootstrap/error boundary with explicit environment/release and conservative integrations. Strip/sanitize sensitive URLs and metadata before capture.

## Milestone 2 — production source-map upload + privacy tests

Generate/upload source maps with CI/deploy-only credentials and remove/public-block maps afterward according to current build strategy. Add unit/browser tests around event `beforeSend`/breadcrumbs/network propagation.

## Milestone 3 — deployed browser proof

Trigger one controlled production-shaped UI error and expected API error. Verify symbolication/redaction/noise policy in Sentry and that preview/auth secrets are absent.

# Verification ladder

```bash
# control-panel typecheck/test/build
corepack pnpm check
# deployed browser Sentry/sourcemap privacy verification
```

# Acceptance criteria

- [ ] unexpected control-panel defect is captured once and symbolicated;
- [ ] expected product errors are not noisy defects;
- [ ] auth/preview/form/customer data is redacted/not collected;
- [ ] tracing headers, if enabled, go only to approved first-party origins;
- [ ] Session Replay remains disabled unless privacy is separately proven;
- [ ] real deployed proof passes;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when browser defects are safely diagnosable. Do not enable replay or product analytics as scope creep.

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
