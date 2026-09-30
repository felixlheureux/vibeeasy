# Task 152 — Workers Observability Diagnostics Enablement

**Priority:** P0 — diagnostics prerequisite

**Status:** Completed on 2026-09-29. Development Platform deployment enables persisted Workers Logs and invocation logs at full sampling. The operator token was updated with Workers Observability Write; a live `/ready` request appeared in Wrangler tail and `pnpm diagnose --kind operation_id` retrieved its structured event.

## Task-size gate — must pass before implementation

One outcome: make remote `pnpm diagnose` capable of querying real Platform Worker telemetry by explicitly enabling Cloudflare Workers Logs for the deployed Platform Worker and documenting/validating the required operator-token permission.

```text
- Platform Worker observability configuration
- operator token prerequisite
- diagnose ingestion/query smoke
- no Sentry/OTel rollout
- no repository-wide telemetry redesign
```

## Goal

Ensure the deployed Platform Worker actually writes structured telemetry into Cloudflare Workers Observability and that the operator credential used by `pnpm diagnose` is authorized to query that dataset.

The intended path is:

```text
Platform Worker
→ structured console log/event
→ Cloudflare Workers Logs / Observability
→ telemetry query API
→ scripts/diagnose
```

## Why now

The current diagnostics CLI already queries:

```text
POST /accounts/{account_id}/workers/observability/telemetry/query
```

and filters on fields such as:

```text
error_id
operation_id
$metadata.service
```

but the deployed Platform Worker configuration currently has no explicit `observability` block.

Do not rely on Cloudflare account defaults for a product-critical operator workflow.

The CLI also requires an operator API token with the Cloudflare permission documented for the Workers Observability telemetry query endpoint.

## Required context

Read:

```text
scripts/diagnose.ts
scripts/diagnose/cli.ts
scripts/diagnose/cloudflare-adapter.ts
tests/diagnose-cloudflare-adapter.test.ts
tests/diagnose-target.test.ts
tests/diagnose.test.ts
apps/platform/wrangler.jsonc
apps/platform/scripts/wrangler-config.ts
packages/config/src/contract.ts
docs/configuration.md
docs/testing.md
tasks/143-diagnostic-evidence-integrity.md
tasks/147-private-observability-simplification.md
tasks/148-public-error-private-diagnostic-separation.md
tasks/149-observability-callsite-migration-and-regression.md
```

## Current upstream Cloudflare requirements — revalidate before implementation

Verify against current official Cloudflare docs/API reference:

```text
Workers Logs / Observability:
  observability.enabled = true

Development logging:
  logs.invocation_logs = true
  logs.head_sampling_rate = 1

Workers Observability telemetry query API:
  POST /accounts/{account_id}/workers/observability/telemetry/query

Required API-token permission:
  Account → Workers Observability → Write
```

Important:

```text
Workers Scripts/Admin permission alone may not authorize the telemetry query endpoint.
```

The operator token used by `pnpm diagnose` is:

```text
CLOUDFLARE_API_TOKEN
```

and must target the same Cloudflare account as:

```text
CLOUDFLARE_ACCOUNT_ID
```

## Locked decisions / invariants

```text
- explicitly configure Workers Observability on the Platform Worker;
- development uses 100% log sampling while diagnosing beta/runtime issues;
- enable invocation logs in development;
- do not enable tracing merely to make diagnose work;
- remote diagnose continues to query Cloudflare Workers Observability, not wrangler tail;
- do not expose raw credentials/tokens in logs;
- do not move operator credentials into Worker runtime bindings;
- CLOUDFLARE_API_TOKEN remains operator tooling only;
- diagnose authorization failure must clearly mention Workers Observability Write;
- local --file diagnostics remain credential-free;
- no Sentry/OTel implementation in this task;
- production sampling policy may remain separately configurable later.
```

## Implementation playbook

### Milestone 1 — explicit Platform Worker observability config

Update the canonical Platform Worker deployment configuration so development deploys include:

```json
{
  "observability": {
    "enabled": true,
    "logs": {
      "invocation_logs": true,
      "head_sampling_rate": 1
    }
  }
}
```

Because VibeEasy generates deployment config through `apps/platform/scripts/wrangler-config.ts`, ensure the final deployed config—not only the checked-in template—contains the intended observability settings.

Do not hand-edit generated artifacts without updating the canonical source.

### Validate before continuing

Verify the deployment config emitted for development has:

```text
observability.enabled = true
logs.invocation_logs = true
logs.head_sampling_rate = 1
```

and unrelated Worker bindings/config remain unchanged.

## Milestone 2 — operator token prerequisite

Document and validate the operator requirement:

```text
CLOUDFLARE_API_TOKEN
  Account permission:
  Workers Observability → Write
```

The token must be scoped to the account selected by `CLOUDFLARE_ACCOUNT_ID`.

Do not store the token in Git or Wrangler vars.

If the current Doppler/operator setup lacks this permission, update the operator credential outside the repository and record the required permission in operator/setup documentation.

### Validate before continuing

A deliberately under-scoped token must still produce an actionable authorization message explaining the missing Workers Observability permission.

## Milestone 3 — ingestion → query smoke

Deploy the development Platform Worker with observability enabled.

Trigger one known structured Platform telemetry event containing a correlation field such as:

```text
operation_id
or
error_id
```

Verify first in Cloudflare Workers Logs/Observability that the event exists.

Then run:

```bash
corepack pnpm diagnose <error_id-or-operation_id> --env development
```

Expected:

```text
event is ingested
service filter resolves the deployed Platform Worker
diagnose retrieves the matching structured event
correlated timeline renders
```

If the event is visible in the Cloudflare dashboard but `pnpm diagnose` cannot retrieve it, the remaining problem belongs to the query adapter/filter/response parser rather than ingestion.

## Engineering proof obligations

Prove:

```text
- development Platform Worker deploy has observability explicitly enabled;
- invocation logs are explicitly enabled;
- development head sampling is 1;
- structured application log fields are queryable in Workers Observability;
- diagnose queries the same account/service that received the event;
- token without Workers Observability Write fails clearly;
- properly scoped operator token succeeds;
- local --file mode still requires no Cloudflare credential;
- no credentials are added to Worker runtime config;
- existing public application behavior is unchanged.
```

## Prohibited shortcuts

```text
- rely on Cloudflare account defaults for observability enablement;
- use wrangler tail as the implementation behind pnpm diagnose;
- add CLOUDFLARE_API_TOKEN to Worker secrets/vars;
- enable tracing as a workaround;
- reduce development sampling before the diagnostics path is proven;
- mark diagnose fixed merely because logs appear in the dashboard;
- mark ingestion broken if logs exist in dashboard but query parsing/filtering fails.
```

## Failure / triage cases

```text
No event in Workers Logs:
  inspect deployment observability config / sampling / actual Worker target

HTTP 401:
  token invalid/revoked

HTTP 403:
  verify account scope and Workers Observability → Write permission

Event visible in dashboard but diagnose returns none:
  inspect filter keys, $metadata.service, query timeframe, response-envelope parsing

Local --file works but remote fails:
  isolate Cloudflare ingestion/auth/query path
```

## Tests

Deterministic:

```text
generated development Wrangler config contains observability settings
remote-target resolution unchanged
401 diagnostic
403 / missing permission diagnostic
structured event response parsing
service filter
local --file regression
```

Real-cloud smoke:

```text
deploy development Platform Worker
emit known correlation event
confirm event in Workers Logs
query same ID with pnpm diagnose
```

## Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm test -- tests/diagnose*.test.ts
corepack pnpm check
```

Then perform the focused real-cloud ingestion/query smoke.

## Documentation impact

Update operator/configuration documentation with:

```text
Workers Observability must be enabled on Platform Worker deployments
development logging uses 100% sampling
CLOUDFLARE_API_TOKEN must include:
  Account → Workers Observability → Write
```

Do not document the API token value itself.

## Acceptance criteria

- [ ] Platform Worker observability is explicitly enabled in canonical deploy config;
- [ ] development invocation logs are enabled;
- [ ] development log sampling is 100%;
- [ ] required Cloudflare token permission is documented prominently;
- [ ] under-scoped token produces actionable error;
- [ ] a known structured event appears in Workers Logs;
- [ ] `pnpm diagnose` retrieves that event remotely by error_id or operation_id;
- [ ] local file diagnostics remain credential-free;
- [ ] no operator credential is added to Worker runtime configuration;
- [ ] deterministic repository gate passes.

## Stop condition

Stop when ingestion and one real remote query are proven.

Do not implement Sentry, OTel export, dashboards, alerting, or the Task-147 private-observability redesign.

## Non-goals

```text
- No Sentry.
- No OpenTelemetry export.
- No tracing requirement.
- No production sampling optimization.
- No diagnostics UI.
- No general telemetry schema redesign.
```

## Completion report

Report exactly:

```text
Implemented:
Cloudflare observability config:
Development sampling:
Operator token permission:
Ingestion proof:
Remote diagnose proof:
Authorization failure proof:
Tests:
Docs impact:
Deviations:
Follow-ups intentionally not done:
```
