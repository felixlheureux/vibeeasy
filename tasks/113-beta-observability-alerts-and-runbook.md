# Task 113 — Beta Observability Alerts and Runbook

**Priority:** P1

## Task-size gate — must pass before implementation

One outcome: configure a deliberately small beta alert set and prove the operator can diagnose representative failures through the real observability backend using the existing correlation/error IDs.

```text
- provider alert configuration + diagnosis/runbook verification
- <=3 milestones
- one alert-noise/diagnosis failure model
- no new telemetry collection architecture
```

## Goal

Turn Tasks 110–112 telemetry into a useful closed-beta operator loop: a few actionable alerts fire for real platform defects, expected user/domain failures stay quiet, and an operator can move from alert/error_id/operation_id to the relevant logs/traces/issue quickly.

## Required context

Read:

```text
tasks/TEMPLATE.md
tasks/52-agent-human-diagnostic-cli.md
tasks/110-worker-otel-export-and-correlation.md
tasks/111-sentry-defect-capture-and-source-maps.md
tasks/112-control-panel-observability-and-privacy.md
docs/local-development.md
docs/platform-infrastructure.md
docs/external-dependency-research.md
current Sentry/Cloudflare alert/query capabilities
```

## Locked decisions / invariants

```text
- alert on symptoms requiring human action, not every error event;
- expected auth rejection, validation, not-found, conflict, handled quota/rate-limit events do not page;
- alert dimensions are low-cardinality service/error category/operation, not app/user IDs;
- initial beta set is intentionally small;
- customer app errors remain separate from VibeEasy platform defects;
- `pnpm diagnose <error_id|operation_id>` remains the preferred deterministic diagnosis entry when the backend supports it;
- alerts link/query toward correlation IDs and release/service context;
- provider dashboards are diagnostics, never product-state truth;
- no on-call/paging bureaucracy beyond what the closed beta actually needs.
```

## Initial alert candidates — validate with real data before enabling

```text
auth/platform unexpected 5xx/exception spike
OAuth/JWKS/resource-server server defect spike (excluding expected invalid grants/rejections)
workspace.ensure unexpected failure spike
deployment Workflow/build/publish/health/reconciliation repeated failure
maintenance repeated failed batch/candidate integrity incidents
control-panel new high-severity client defect if actionable
```

Thresholds must be chosen from beta traffic/error volume and provider capabilities, not copied from generic SRE examples.

## Engineering proof obligations

Prove:

```text
- one injected unexpected defect can trigger the intended alert/query path;
- expected canonical error does not trigger it;
- alert contains/links enough service/release/correlation context to start diagnosis;
- operator can use Sentry/Cloudflare query and `pnpm diagnose` where supported to reconstruct the failure timeline;
- alert query excludes secrets/customer content;
- duplicate OTel/Sentry data does not cause duplicate alert storms;
- unresolved maintenance/production integrity incidents have an operator-visible path even if they are not page-worthy.
```

## Prohibited shortcuts

```text
- alert on every non-2xx response;
- fixed thresholds copied without beta traffic context;
- per-user/app high-cardinality alert rules;
- alert message containing raw provider/customer payloads;
- declaring alerting complete without triggering/inspecting a real test alert;
- adding another telemetry backend solely for alerting.
```

# Implementation playbook

## Milestone 1 — query/dashboard/alert contract

Define the minimal operator queries and alerts against actual Task-110/111 event fields. Keep configuration declarative/exportable where provider supports it; otherwise document exact ownership/change procedure.

## Milestone 2 — diagnosis runbook + CLI alignment

Update runbook for `error_id`, `operation_id`, deployment/app state, service/release, and when to inspect provider truth. Keep Task-52 CLI/backend adapters aligned with real field names/query endpoints.

## Milestone 3 — real alert/noise verification

Trigger controlled unexpected and expected scenarios in staging/beta-like environment. Prove one alerts and the other remains quiet; follow the alert through diagnosis to root event/trace/source-mapped issue.

# Verification ladder

```bash
corepack pnpm check
# real Sentry/Cloudflare alert + diagnosis verification
```

# Acceptance criteria

- [ ] small actionable beta alert set exists;
- [ ] expected auth/domain outcomes do not alert;
- [ ] alert dimensions are bounded/low-cardinality;
- [ ] real test alert leads to useful correlated diagnosis;
- [ ] Task-52 diagnosis workflow matches deployed telemetry fields;
- [ ] sensitive/customer data is absent;
- [ ] real provider verification passes;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when beta operators have a proven useful alert→diagnosis loop. Do not build a full SRE/analytics platform.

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
