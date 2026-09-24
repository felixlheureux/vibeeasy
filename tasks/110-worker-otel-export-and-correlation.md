# Task 110 — Worker OpenTelemetry Export and Correlation

**Priority:** P1

## Task-size gate — must pass before implementation

One outcome: enable production-shaped Cloudflare-native logs/traces for auth + platform Workers and export them to configured Sentry OTLP destinations without changing the application logging architecture.

```text
- auth/platform Wrangler observability config + typed telemetry correlation
- <=3 milestones
- one export/config/redaction failure model
- no Sentry Issue/source-map/browser/alert work
```

## Goal

Make auth and platform Worker logs/traces searchable in Sentry through Cloudflare's current OpenTelemetry export path with distinct service identity, immutable release/environment context, and safe correlation fields.

## Required context

Read:

```text
tasks/TEMPLATE.md
tasks/16-sentry-and-otel-export.md
tasks/50-typed-telemetry-event-contracts.md
tasks/51-safe-diagnostic-error-serialization.md
tasks/52-agent-human-diagnostic-cli.md
docs/external-dependency-research.md
apps/auth wrangler/config/telemetry boundary
apps/platform wrangler/config/observability.ts
current deploy/config generation
```

## Current upstream research — revalidate before implementation

Cloudflare currently supports automatic Worker tracing and OTLP export of logs/traces to configured account-level destinations, including Sentry. New integrations should prefer OTel export over new Logpush setups. Metrics are not exported through this path.

Verify exact pinned Wrangler configuration syntax, destination ownership, sampling/persist options, plan limits/pricing, and local/staging behavior before coding.

## Locked decisions / invariants

```text
- use Cloudflare automatic tracing for platform/runtime spans before adding custom low-level spans;
- auth and platform use distinct service identity;
- typed application JSON logs remain canonical; do not replace logger;
- OTel destination/auth material is infrastructure/config secret state, not application/browser config;
- safe request/trace/operation/error IDs may correlate events; never emit auth tokens/cookies/customer payloads;
- do not inject high-cardinality customer/source content as span attributes;
- sampling is explicit/environment-configured and conservative for beta;
- OTel export failure must not break customer requests;
- no duplicate Logpush pipeline is introduced merely because it already exists in examples.
```

## Engineering proof obligations

Prove:

```text
- auth and platform events can be filtered separately by service/environment/release;
- automatic traces contain Worker/binding/fetch spans without custom wrappers;
- typed application log fields correlate to trace/request/operation where the runtime supports it;
- redaction tests prove credentials/customer bodies are absent before export;
- observability destination missing/misconfigured fails deployment/config validation or telemetry delivery, not product request execution;
- sampling/persist settings are intentional and documented.
```

## Prohibited shortcuts

```text
- hand-instrument every fetch/binding with custom spans;
- console.log raw Request/Response/provider objects;
- export Authorization/Cookie headers or access-token claims;
- share one anonymous service name across auth/platform;
- create a second logging framework;
- mark staging evidence complete using only mocked OTLP calls.
```

# Implementation playbook

## Milestone 1 — provider/config research + distinct Worker telemetry config

Configure logs/traces and destination names for auth/platform using generated config/infra ownership. Preserve least privilege and validate missing destination configuration clearly.

## Milestone 2 — safe correlation/release attributes

Ensure existing typed telemetry emits stable service/environment/release/request/trace/operation/error context compatible with exported logs. Add only semantic custom spans that materially improve a product operation and are not already covered automatically.

## Milestone 3 — real staging export proof

Trigger one safe auth request and one platform request, then query Sentry/Cloudflare observability to prove correlated logs/traces arrive with correct service/release and no sensitive fields.

# Tests / verification

```bash
corepack pnpm --filter @vibeeasy/auth test
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm config:scan
corepack pnpm check
# real staging OTLP export verification
```

A skipped real export verification is not completion.

# Acceptance criteria

- [ ] auth/platform logs and traces export through current Cloudflare OTel mechanism;
- [ ] service/environment/release identities are distinct and stable;
- [ ] correlation fields are useful and safe;
- [ ] sensitive/customer data is absent;
- [ ] export failure cannot fail product requests;
- [ ] real staging evidence is proven;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when Worker logs/traces export safely. Do not implement Sentry issue capture/source maps/browser instrumentation/alerts.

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
