# Task 52 — Agent/Human Diagnostic CLI

**Priority:** P0 — implement after Tasks 40, 49, 50, and 51

## Task-size gate — must pass before implementation

This is one executable coding-agent task with one dominant outcome: provide one small diagnostic command that turns `error_id` or `operation_id` into a concise correlated timeline for humans and coding agents.

Expected size:

```text
- 2 tightly coupled boundaries: diagnostic query adapter + CLI rendering
- 2 implementation milestones
- one lookup/query failure model
- one reviewable PR-sized diff
```

If implementation expands into a custom observability backend, dashboards, Sentry, OTLP, or broad production log retention policy, stop. Those are not part of this task.

## Goal

Add a repository-supported `pnpm diagnose <error_id|operation_id>` workflow that retrieves and renders a bounded, redacted diagnostic timeline from VibeEasy structured telemetry.

## Why now / dependency

Tasks 49–51 establish stable public correlation IDs, typed telemetry events, and safe internal diagnostic exception data. Without a retrieval workflow, agents and humans still need to manually grep/tail/provider-query logs.

This task closes that loop without introducing a new observability service.

## Required context

Read:

```text
- docs/local-development.md
- docs/testing.md
- docs/code-architecture.md
- apps/platform/src/observability.ts and tests
- completed Tasks 49–51 implementations/tests
- root package.json scripts
- current Cloudflare Workers Logs/query tooling available to the repository
```

Because Cloudflare observability/query APIs and Wrangler capabilities are fast-moving, follow `docs/external-dependency-research.md` before coding the remote query path. Inspect pinned Wrangler version and current official Cloudflare Workers Logs/Observability query documentation.

## Current implementation / starting map

Today VibeEasy emits structured Worker telemetry with correlation fields, but the repository has no standard command to retrieve one logical failure/operation as a compact timeline.

The desired developer/agent experience is conceptually:

```bash
corepack pnpm diagnose err_...
# or
corepack pnpm diagnose op_...
```

with output similar to:

```text
Error: err_...
Code: workspace.unavailable
Service: platform
Environment: development
Release: <sha>
Operation: op_...

Timeline:
11:42:31.038 workspace.ensure             succeeded  54ms
11:42:31.150 sandbox.start
11:42:46.151 sandbox.start               failed    15001ms
11:42:46.153 platform.error

Provider:
cloudflare / sandbox.start

Exception:
SandboxStartTimeoutError
<safe bounded message/callsite summary>
```

Exact output may differ but must remain concise and machine-readable enough for coding agents.

## Locked decisions / invariants

```text
- use existing structured telemetry; no new log storage/backend;
- query by stable correlation identifiers, not fuzzy free-text searches;
- support at least error_id and operation_id;
- output is bounded and redacted;
- no source code, prompts, raw stdout/stderr, tokens, cookies, Authorization, provider bodies, or arbitrary request bodies;
- provider APIs/credentials remain behind existing environment/config conventions;
- diagnostic lookup must not require production-only credentials for local development;
- local and remote lookup may use different adapters but render the same normalized diagnostic model;
- missing/unavailable logs are reported truthfully, never fabricated as "no error".
```

## Implementation decisions still open

```text
- exact Cloudflare supported query mechanism after current-upstream research;
- local log source (captured JSON file/stdin/tail fixture) that best fits existing development commands;
- exact terminal formatting, provided a plain/JSON mode exists or output remains deterministic enough for agents;
- exact location of a tiny diagnostic query/renderer module.
```

Prefer no new production dependency. Use repository tooling and built-in fetch/CLI capabilities where practical.

## Scope

This task includes:

```text
- normalized diagnostic record/timeline model;
- local diagnostic query path suitable for deterministic tests;
- current supported Cloudflare Workers Logs/Observability remote query adapter when configured;
- `pnpm diagnose <id>` root command;
- concise human/agent-friendly rendering;
- deterministic tests using fixtures/mocked query boundary, not real SaaS in `pnpm check`.
```

### Expected to change

```text
scripts/diagnose.ts or equivalent
package.json
small diagnostic query/render helpers
focused root/script tests
```

### May change if required

```text
docs/local-development.md
config typing if an already-existing observability credential/account selector must be surfaced through the canonical config boundary
```

### Do not change in this task

```text
platform telemetry event/error semantics from Tasks 49–51
Sentry/OpenTelemetry exporter setup
custom database/log backend
Cloudflare infrastructure provisioning
production retention policy
customer app log collection
```

## External research questions

Before coding, verify using current official Cloudflare documentation and pinned tooling:

```text
1. What is the currently supported programmatic query path for Workers Logs/Workers Observability by structured field?
2. What authentication/account/script/environment selectors are required?
3. Are there relevant query time-window, pagination, cardinality, or result-size limits?
4. Does Wrangler provide a supported equivalent that is preferable to calling the API directly?
```

Record the concise answers and implementation consequence before editing.

Do not depend on undocumented dashboard endpoints.

# Implementation playbook

## Milestone 1 — Normalized query model + deterministic local adapter

### Deliverable

A diagnostic module can accept a correlation lookup and normalize matching telemetry into one bounded timeline independent of where logs came from.

### Implementation direction

Define a small lookup type:

```ts
type DiagnosticLookup =
  | { kind: "error_id"; value: string }
  | { kind: "operation_id"; value: string };
```

Normalize retrieved events into a bounded model such as:

```ts
interface DiagnosticReport {
  lookup: DiagnosticLookup;
  error?: {
    error_id: string;
    error_code?: string;
    exception_type?: string;
    exception_message?: string;
  };
  operation_id?: string;
  service?: string;
  environment?: string;
  release?: string;
  events: DiagnosticEvent[];
  truncated: boolean;
}
```

Use Task-50/51 field names rather than inventing a parallel telemetry vocabulary.

Enforce bounds:

```text
- maximum event count;
- deterministic chronological sort;
- bounded strings;
- explicit `truncated` when more records exist;
- ignore/drop unknown unsafe fields instead of rendering them.
```

Create a deterministic local/test adapter that consumes fixture structured events. This is the test seam and may also support local development if appropriate.

### Validate before continuing

Tests must prove:

```text
- error_id lookup correlates to operation timeline;
- operation_id lookup includes retries/attempts belonging to that logical operation;
- events sort chronologically;
- bounds/truncation work;
- unsafe/unrecognized fields do not appear;
- no-match and query-error states are distinct.
```

**Gate:** normalized report tests must be green before adding Cloudflare querying.

## Milestone 2 — Supported Cloudflare query adapter + CLI

### Deliverable

`corepack pnpm diagnose <error_id|operation_id>` uses the configured environment to query current Cloudflare structured logs and render the normalized report.

### Implementation direction

Use only the supported API/CLI mechanism verified during research.

The CLI should:

```text
1. validate identifier form conservatively;
2. resolve configured environment/account/service through existing config conventions;
3. query a bounded recent time window by exact structured field;
4. paginate only up to an explicit maximum;
5. normalize results through Milestone-1 model;
6. render a concise timeline;
7. exit non-zero on query/config errors;
8. distinguish "no matching records" from query failure.
```

If the public `error_id` format is currently UUID rather than `err_...`, accept the actual implemented Task-49/51 format. Do not redesign IDs here.

Optional flags may include only useful small controls such as:

```text
--env <name>
--json
--since <bounded duration>
```

Do not build a general log-search CLI.

Agent-friendly output should prioritize:

```text
error code
error/operation/request/trace correlation
service/environment/release
ordered event timeline
attempt/outcome/duration
provider + provider operation when safe
safe exception type/message/callsite summary from Task 51
truncation/query warnings
```

### Validate before continuing

Use mocked/deterministic query-adapter tests in normal CI.

When a configured non-production Cloudflare environment is available, run one manual/explicit remote smoke using a known emitted correlation ID and report the evidence. This remote smoke must not become part of ordinary deterministic `pnpm check`.

# Cross-cutting implementation rules

```text
- exact structured-field query, not broad free-text scraping;
- no undocumented Cloudflare endpoints;
- no secret output;
- no direct raw provider response dump to terminal;
- no custom observability database;
- no interactive-only UI; command output must remain useful to agents;
- normal repository checks remain deterministic and SaaS-independent.
```

# Failure / recovery cases to implement

```text
- invalid lookup ID -> clear usage error;
- missing Cloudflare config -> explicit configuration error;
- provider query unavailable/rate-limited -> non-zero truthful failure, not empty result;
- no matching logs -> clear no-records result;
- too many events -> bounded report with truncated=true;
- malformed provider record -> skip safely/report bounded warning without leaking raw record.
```

# Tests

Required focused coverage:

```text
- lookup parsing;
- event normalization/correlation;
- chronological rendering;
- truncation;
- redaction/unknown-field dropping;
- query error vs no-results behavior;
- CLI JSON/plain rendering.
```

# Verification ladder

```bash
# focused diagnostic tests
<current focused test command for scripts/root tests>

# deterministic repository gate
corepack pnpm check
```

Explicit non-production remote smoke, only when configured:

```bash
corepack pnpm diagnose <known-error-or-operation-id> --env development
```

A skipped remote smoke is not evidence of provider success; report it accurately.

# Documentation impact

Update:

```text
docs/local-development.md
```

Document only:

```text
- how to run diagnose;
- supported identifier types;
- required remote configuration;
- what data it intentionally does not expose.
```

Re-check `docs/testing.md` if a new explicit remote test command/tier is introduced.

# Acceptance criteria

- [x] `pnpm diagnose` accepts current `error_id` and `operation_id` forms;
- [x] lookup is based on exact structured telemetry fields;
- [x] report produces a bounded ordered timeline with release/environment/correlation context;
- [x] safe Task-51 diagnostic exception/context is rendered when present;
- [x] unsafe/unrecognized fields are never dumped;
- [x] local deterministic tests require no external SaaS;
- [x] Cloudflare remote query uses a researched supported interface and reports unavailable/no-results distinctly;
- [x] `corepack pnpm check` is green;
- [x] local-development documentation describes the workflow.

# Stop condition

Stop when a human or coding agent can take one correlation ID from a VibeEasy error and retrieve a concise safe timeline without manually searching raw logs.

# Non-goals

```text
- No general-purpose log explorer.
- No dashboard/UI.
- No custom log storage.
- No Sentry/OTLP setup.
- No production observability retention redesign.
- No customer application log ingestion.
```

# Completion report

Report exactly:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
