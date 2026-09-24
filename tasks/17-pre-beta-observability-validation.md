# Task 17 — Pre-Beta Observability Validation — Release Gate

**Priority:** P1

> **Acceptance/validation task — not a feature implementation task.**
>
> This task intentionally spans final product flows because its single outcome is to prove the deployed observability system is useful under realistic failures. Do not turn this file into a broad implementation PR. If validation exposes a product/telemetry defect beyond a tiny test-fixture correction, create/route to the smallest owning executable task and rerun this gate afterward.

## Goal

Prove that final VibeEasy beta failures are diagnosable, correctly classified, redacted, correlated, source-mapped, and alertable across auth Worker, platform Worker, control panel, providers, and untrusted customer-app failures before inviting testers.

## Why now / dependency

Run only after:

```text
Tasks 110–113 are complete
major product flows 55–109 are implemented
Task 37 release-blocking API audit findings are resolved
final staging/beta environment is deployed with immutable release identity
```

This is the final observability gate before the product-wide Task 35 acceptance.

## Required context

Read:

```text
tasks/16-sentry-and-otel-export.md
tasks/110-worker-otel-export-and-correlation.md
tasks/111-sentry-defect-capture-and-source-maps.md
tasks/112-control-panel-observability-and-privacy.md
tasks/113-beta-observability-alerts-and-runbook.md
tasks/52-agent-human-diagnostic-cli.md
docs/testing.md
docs/local-development.md
current deployed observability/runbook configuration
```

## Locked validation rules

```text
- auth/platform/control-panel are separately identifiable services;
- Cloudflare OTel logs/traces + Sentry defect workflow are tested as actually deployed, not mocked equivalents;
- expected canonical auth/domain errors must not become defect noise;
- tokens/cookies/codes/verifiers/provider secrets/database URLs/customer source/DOM/SQL/command output are prohibited from generic telemetry;
- correlation is based on explicit request/trace/operation/error IDs actually propagated by the product, never heuristic user identity matching;
- customer generated-app failures remain untrusted app data and are not grouped as VibeEasy platform defects;
- provider/dashboard telemetry is diagnostic, not product-state truth;
- source-map proof requires a real event resolving to repository source, not merely successful upload command;
- alert proof requires a real controlled alert and diagnosis path;
- skipped/unconfigured external validation is not a pass;
- this task does not weaken security/failure behavior merely to make observability easier.
```

## Engineering proof matrix

For each scenario record:

```text
scenario/release/environment
affected service
public error/result observed
error_id / operation_id / trace_id where applicable
Sentry Issue/event result
Cloudflare/Sentry log+trace query result
redaction assertion
source-map assertion when reportable
diagnose CLI/runbook result
alert result when applicable
pass/fail + evidence reference
```

Do not paste secret-bearing event payloads into task reports.

# Validation scenarios

## 1. Auth unexpected defect vs expected rejection

Trigger a controlled reportable auth-server failure through a staging-only safe fixture/injection seam, then exercise expected invalid/expired/denied auth cases.

Prove:

```text
unexpected → service=auth, one defect, source-mapped, correlated
expected auth rejection → correct public protocol result, no Sentry defect/page
no cookie/token/code/verifier/claims dump
```

## 2. Platform protected-resource/product defect

Trigger one controlled unexpected platform failure through the public resource/control path.

Prove service=platform, safe canonical public error, one reportable defect, useful automatic trace/binding spans, and no false attribution to auth.

## 3. Workspace ensure/provider failure

Cause a real provider/runtime boundary failure safe for staging.

Prove:

```text
error_id + operation_id reach caller
trace/log shows semantic workspace/provider phase
provider raw body/token/source absent
pnpm diagnose or equivalent correlation query finds the timeline
```

## 4. Exec timeout / unknown outcome

Run a side-effectful command whose request/output wait becomes uncertain.

Prove public `inspect_first`/unknown semantics and telemetry do not rewrite uncertainty into known failure or copy raw command output into generic defect context.

## 5. Production deployment failure + preservation

Use the final immutable-candidate/DB-pointer deployment model and cause a deterministic pre-cutover failure.

Prove:

```text
new deployment failure is diagnosable by deployment_id/operation_id/error_id
previous active production pointer remains live
trace identifies build/migration/publish/health phase correctly
WfP candidate/provider IDs remain internal
```

## 6. Maintenance/reconciliation failure

Inject one failed/ambiguous maintenance candidate/reconciliation operation.

Prove exact resource ownership/correlation is operator-visible without customer content, and repeated failure reaches the Task-113 alert/runbook path when threshold applies.

## 7. Control-panel browser defect/privacy

Trigger one unexpected UI error and expected canonical API error.

Prove browser defect is source-mapped; expected API error is not noisy; auth/preview/form sensitive data is absent; no telemetry propagation goes to generated preview origin.

## 8. Customer-app failure separation

Cause a generated app console/page/runtime failure containing malicious-looking imperative text and sensitive-looking fixture data.

Prove it is observable only through the product's browser/runtime result surfaces where intended, remains untrusted bounded data, and does not become a VibeEasy auth/platform/control-panel Sentry issue automatically.

## 9. Two-origin auth → platform troubleshooting

Run a real Auth-origin OAuth → Platform-origin MCP request.

Do not require a single trace ID across protocol/browser steps if the actual standards/client path cannot propagate one. Prove the runbook can nevertheless identify the relevant auth/platform events using explicit safe IDs/timestamps/release/request context without credentials.

## 10. Real alert → diagnosis loop

Trigger one Task-113 alert-worthy controlled defect and follow the operator path:

```text
alert
→ service/release/error category
→ error_id/operation_id/query
→ Sentry issue + Cloudflare/Sentry trace/logs
→ source-mapped failing code/semantic operation
→ durable product/provider state confirmation where relevant
```

Also prove an expected error does not trigger the same alert.

# Prohibited shortcuts

```text
- synthetic unit mock as substitute for deployed provider telemetry;
- disabling redaction to make correlation easier;
- adding customer body/source fields temporarily for the test;
- direct Sentry event injection that bypasses application capture path;
- saying source maps work because upload succeeded without symbolicated event;
- saying alerts work because rule exists without firing one;
- collapsing auth/platform service identity for a prettier trace;
- fixing broad product/telemetry bugs opportunistically inside this validation task.
```

# Failure routing rule

When a scenario fails:

```text
fixture/assertion/config typo owned only by this validation → fix here
Task 110 OTel/export defect → reopen/new narrow observability task
Task 111 capture/sourcemap defect → owning narrow task
Task 112 browser privacy/capture defect → owning narrow task
Task 113 alert/query/runbook defect → owning narrow task
product domain/provider correctness defect → owning product task/follow-up
```

Record the blocker and stop treating Task 17 as complete until the owning fix lands and the scenario is rerun.

# Verification

Run the deployed validation matrix plus:

```bash
corepack pnpm check
```

A final validation artifact/report must contain release SHA/service artifacts/environment/date/scenario pass-fail, without secrets/customer data.

# Acceptance criteria

- [ ] reportable auth/platform/control-panel defects are distinguishable, source-mapped, and captured once;
- [ ] expected auth/domain failures remain quiet;
- [ ] workspace/exec/deployment/maintenance failures have useful safe semantic traces/correlation;
- [ ] unknown outcomes remain unknown in telemetry;
- [ ] customer-app data/errors remain separated/untrusted;
- [ ] auth/preview/provider/customer secrets/content pass redaction checks;
- [ ] two-origin troubleshooting is practical without heuristic identity matching;
- [ ] real beta alert→diagnosis loop is proven and expected noise stays quiet;
- [ ] `corepack pnpm check` is green;
- [ ] every real/staging scenario passes; skipped is not pass.

# Stop condition

Stop when the full observability proof matrix passes for the final release. Do not add unrelated monitoring/product features.

# Completion report

Report exactly:

```text
Validated release/environment:
Scenarios/evidence:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud evidence:
Redaction/source-map evidence:
Alert/diagnosis evidence:
Blocked owning tasks / none:
Docs impact:
```
