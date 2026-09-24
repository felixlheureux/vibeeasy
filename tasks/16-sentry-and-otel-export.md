# Task 16 — Production Observability Export — Parent Plan

**Priority:** P1 — pre-beta release blocker

> **Parent plan — do not assign directly.**
>
> The original Task 16 combined Cloudflare-native tracing/log export, Sentry defect capture/grouping, source-map/release upload, two Worker deployment units, browser/control-panel instrumentation, privacy/redaction, and alerting. Under the current task-size contract those are independently reviewable outcomes and must be executed as small child tasks.

## Goal

Make the final VibeEasy beta topology diagnosable in production through Cloudflare-native logs/traces plus Sentry error/issue workflows, with immutable release/source mapping, strict redaction, and a small useful alert set.

Final topology:

```text
auth Worker          → Better Auth/OAuth/session/auth pages
platform Worker      → MCP/REST/apps/workspace/browser/code/deployments/maintenance
control-panel browser → human oversight UI, when implemented
customer app Worker  → untrusted generated app; NOT part of the VibeEasy platform Sentry error project by default
```

## Current upstream direction — September 2026

Revalidate before each child task, but current Cloudflare guidance materially changes the older plan:

```text
- Workers automatic tracing is available and instruments Worker requests/fetches/bindings without custom wrappers;
- Workers can export OpenTelemetry traces AND logs directly to configured OTLP destinations, including Sentry;
- new integrations should prefer OTel export over Workers Logpush;
- Worker custom/infrastructure metrics are not currently exported through this OTLP mechanism;
- OTel export is currently beta and has plan/pricing/limit implications that must be checked at implementation time;
- Cloudflare's Sentry OTLP integration has separate trace/log endpoints configured as account observability destinations;
- source-map/issue capture requirements are separate from merely exporting logs/traces and must be proven rather than assumed.
```

Current references:

```text
https://developers.cloudflare.com/workers/observability/
https://developers.cloudflare.com/workers/observability/traces/
https://developers.cloudflare.com/workers/observability/exporting-opentelemetry-data/
https://developers.cloudflare.com/workers/observability/exporting-opentelemetry-data/sentry/
https://developers.cloudflare.com/workers/observability/logs/logpush/
```

## Locked product/engineering invariants

```text
- auth/platform remain separately identifiable services;
- Task-50 typed telemetry + Task-51 safe diagnostic serialization remain canonical application event/error boundaries;
- do not replace the typed logger with Pino or another generic logging framework;
- expected canonical errors/reporting classification decide whether something is a defect; Sentry ignore-lists are not business policy;
- access tokens, cookies, authorization codes, PKCE verifiers, provider secrets, database URLs, customer source/DOM/SQL/log bodies are never exported by generic platform telemetry;
- actor/app/deployment/error/operation IDs are safe only according to existing telemetry allowlists; do not add email/name/provider payloads as convenient tags;
- Sentry/Cloudflare observability is not product state;
- automatic Cloudflare traces should be preferred over hand-wrapping every binding/fetch;
- avoid double-reporting the same exception through custom SDK + OTel/log export unless each path has a proven distinct operator purpose;
- service/release/environment/correlation attributes are stable and low-cardinality where appropriate; do not tag/fingerprint on volatile messages or customer content;
- customer generated application telemetry remains separated from platform/auth defect reporting;
- external observability verification skipped for missing credentials/config is not a pass.
```

## Executable child tasks

1. [`110-worker-otel-export-and-correlation.md`](110-worker-otel-export-and-correlation.md) — enable/configure Cloudflare-native logs + automatic traces for auth/platform and export to Sentry OTLP with safe service/release/correlation metadata.
2. [`111-sentry-defect-capture-and-source-maps.md`](111-sentry-defect-capture-and-source-maps.md) — prove reportable unexpected exceptions become useful Sentry Issues/events exactly once, wire immutable releases/source maps, and preserve Task-49/51 redaction/grouping.
3. [`112-control-panel-observability-and-privacy.md`](112-control-panel-observability-and-privacy.md) — instrument the Task-99+ browser UI with safe browser error capture/source maps and conservative privacy; Session Replay remains optional and off unless masking is proven.
4. [`113-beta-observability-alerts-and-runbook.md`](113-beta-observability-alerts-and-runbook.md) — configure the deliberately small beta alert set and prove operator diagnosis/query/runbook against the real deployed observability backend.

## Parent completion condition

Task 16 is complete only when Tasks 110–113 are complete (Task 112 is applicable because the control panel is part of the closed-beta plan), the final deployed topology emits useful redacted telemetry with readable source locations, and the operator path is proven against the real configured provider.

Do not implement this parent directly.