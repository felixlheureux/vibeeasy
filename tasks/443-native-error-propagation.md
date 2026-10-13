# Task 443 — Preserve Native Runtime Failure Causes Across RPC

**Status:** Queued — 2026-10-13. **Priority:** P0. **Parent:** [441](441-actionable-error-diagnostics-plan.md). **After:** [442](442-preserve-private-error-evidence.md). **Next:** [444](444-actionable-server-sentry-events.md).

## Task-size gate / goal

One outcome: native workspace failures reach their caller and operator with original failure evidence. Two milestones across existing native supervision/RPC and managed-process diagnostics. Target one30–90 minute PR; independent domain migrations are follow-ups.

## Engineering-quality gate

**A/B:** sandbox/{native-process,project-sandbox,processes}.ts → SandboxIdeRuntime → existing IDE/capture boundary. Reuse442 projection, native operation admission and existing role logs/build diagnostic pattern.
**C:** preserve primary error when final settlement, cleanup or log inspection also fails; attach secondary evidence without changing pending effects or pretending cleanup succeeded. Serializers cannot authorize retry, recovery, wake or generation replacement.
**D:** log origin stacks before RPC where needed, with server-owned correlation. Redact bounded failure tails before protected logs; no argv/env/request dumps. Do not trust customer-supplied fields as proof an exception was already captured.
**E:** check441's official RPC guarantee and current flags on provider/consumer. Enhanced serialization preserves own cause/code fields, not custom prototypes or original stacks; use documented fields, not instanceof across RPC.
**F:** retain native stderr/startup evidence byte limits, deadlines and generation/lease owners. No longer timeouts or broad new diagnostic budget.
**G:** actual workerd RPC → preserved serializable cause/code and linked origin evidence; native supervisor → useful nonzero failure; managed process → actual startup stderr with canary removed. No UI/Form.

## Required context / evidence

Read AGENTS.md, docs/{README,architecture,code-architecture,configuration,testing,debugging}.md,441/442 and TEMPLATE.md. Inspect sandbox/{native-process,native-exec,native-admission,project-sandbox,processes,ide-runtime}.ts, native tests and actual RPC fixture.

supervisedJson currently drops unknown stderr into “Native supervision failed”. Startup output is kept in a WeakMap and category-only diagnostic fields. getDevServerLogs catches errors and returns empty read_error output. A custom Error and its WeakMap data cannot be assumed to survive RPC.

## Implementation playbook

### Milestone 1 — native error propagation and origin evidence

Retain bounded original supervisor failure reason/exit status and nested exception rather than replacing it with a generic label. Reuse current typed semantic errors only where they describe execution uncertainty; otherwise rethrow/enrich the original. Preserve origin stack/correlation at the real RPC boundary, using supported serializable properties and source capture, not a new universal error envelope or serializing entire provider objects.

Trace the actual perform/finally settlement path so a secondary rejection cannot erase the original failure. Record both while retaining the authoritative settlement/fencing result. Prove capture ownership across RPC without duplicate Sentry issues for one occurrence.

### Milestone 2 — make managed startup and log failures diagnosable

Send already-bounded startup failure evidence to the protected native diagnostic sink before cleanup discards it; retain command phase, exit/process state and concrete redacted error text. Reuse existing credential masking and failure-tail pattern; keep full customer output out of generic telemetry/Sentry. Attach the actionable exception summary and correlated reference for445.

A failed logs read is an actual observation error, not empty successful logs. Preserve and propagate its cause through the existing error contract, or return an explicit failed observation with correlated reason where that contract genuinely requires partial data. Do not invent output or convert a real process absence into an exception.

## Verification / failure recovery

Use existing focused native-process/process tests selected from the current runner, then the actual workerd RPC/native foundation fixture. Verify nonzero unknown supervisor category, startup syntax/module failure, logs-provider rejection, original plus cleanup failure, and custom error reconstruction. Preserve source/lease/active-only preview assertions. Source continuity errors remain fenced, with their reason available.

Focused tests → selected native/worker proof → affected type/architecture/docs → fresh corepack pnpm check.448 owns hosted linked-origin proof. No customer incident reproduction or repeated cloud reset. Update actual native diagnostic/propagation docs, not completed task records.

## Acceptance criteria

- [ ] Native failures retain useful original message, code/exit status, phase and causal evidence.
- [ ] Actual RPC propagation preserves supported fields and correlates the originating stack without relying on custom prototypes.
- [ ] Startup failure tails are bounded, redacted and retrievable; category-only evidence is insufficient.
- [ ] Log-read and secondary cleanup/settlement failures do not vanish or replace the primary explanation.
- [ ] Source, lease, unknown-outcome and active-only preview guarantees remain unchanged.
- [ ] Focused/native/RPC and fresh deterministic proof plus implemented docs pass.

## Stop / report

Stop at native workspace evidence. No workflow/auth rewrite, diagnostic service or source recovery. Report TEMPLATE fields, precise source/caller capture ownership, pinned RPC evidence, meaningful retained output, redaction tests, unrun hosted proof and debug residues.
