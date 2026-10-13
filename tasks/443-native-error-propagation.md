# Task 443 — Preserve Native Runtime Failure Causes Across RPC

**Status:** Queued — 2026-10-13. **Priority:** P0. **Parent:** [441](441-actionable-error-diagnostics-plan.md). **After:** [442](442-preserve-private-error-evidence.md). **Next:** [444](444-actionable-server-sentry-events.md).

## Task-size gate / goal

One outcome: native workspace failures reach their caller and operator with original failure evidence. Two milestones across existing native supervision/RPC and managed-process diagnostics. Target one 30–90 minute PR; independent domain migrations are follow-ups.

## Engineering-quality gate

**A/B:** sandbox/{native-process,project-sandbox,processes}.ts → SandboxIdeRuntime → existing IDE/capture boundary. Reuse 442 projection, native operation admission and existing role logs/build diagnostic pattern.
**C:** preserve primary error when final settlement, cleanup or log inspection also fails; attach secondary evidence without changing pending effects or pretending cleanup succeeded. Serializers cannot authorize retry, recovery, wake or generation replacement.
**D:** log origin stacks before RPC where needed, with server-owned correlation. Redact bounded failure tails before protected logs; no argv/env/request dumps. Do not trust customer-supplied fields as proof an exception was already captured.
**E:** check 441's official RPC guarantee and current flags on provider/consumer. Enhanced serialization preserves own cause/code fields, not custom prototypes or original stacks; use documented fields, not instanceof across RPC.
**F:** retain native stderr/startup evidence byte limits, deadlines and generation/lease owners. No longer timeouts or broad new diagnostic budget.
**G:** actual workerd RPC → preserved serializable cause/code and linked origin evidence; native supervisor → useful nonzero failure; managed process → actual startup stderr with canary removed. No UI/Form.

## Required context / evidence

Read AGENTS.md, docs/{README,architecture,code-architecture,configuration,testing,debugging}.md, 441/442 and TEMPLATE.md. Inspect sandbox/{native-process,native-exec,native-admission,project-sandbox,processes,ide-runtime}.ts, native tests and actual RPC fixture.

supervisedJson currently drops unknown stderr into “Native supervision failed”. Startup output is kept in a WeakMap and category-only diagnostic fields. getDevServerLogs catches errors and returns empty read_error output. A custom Error and its WeakMap data cannot be assumed to survive RPC.

## Implementation playbook

### Milestone 1 — native error propagation and origin evidence

Retain bounded original supervisor failure reason/exit status and nested exception rather than replacing it with a generic label. Reuse current typed semantic errors only where they describe execution uncertainty; otherwise rethrow/enrich the original. Preserve origin stack/correlation at the real RPC boundary, using supported serializable properties and source capture, not a new universal error envelope or serializing entire provider objects.

Trace the actual perform/finally settlement path so a secondary rejection cannot erase the original failure. Record both while retaining the authoritative settlement/fencing result. Prove capture ownership across RPC without duplicate Sentry issues for one occurrence.

### Milestone 2 — make managed startup and log failures diagnosable

Send already-bounded startup failure evidence to the protected native diagnostic sink before cleanup discards it; retain command phase, exit/process state and concrete redacted error text. Reuse existing credential masking and failure-tail pattern; keep full customer output out of generic telemetry/Sentry. Attach the actionable exception summary and correlated reference for 445.

A failed logs read is an actual observation error, not empty successful logs. Preserve and propagate its cause through the existing error contract, or return an explicit failed observation with correlated reason where that contract genuinely requires partial data. Do not invent output or convert a real process absence into an exception.

## Verification / failure recovery

Use existing focused native-process/process tests selected from the current runner, then the actual workerd RPC/native foundation fixture. Verify nonzero unknown supervisor category, startup syntax/module failure, logs-provider rejection, original plus cleanup failure, and custom error reconstruction. Preserve source/lease/active-only preview assertions. Source continuity errors remain fenced, with their reason available.

Focused tests → selected native/worker proof → affected type/architecture/docs → fresh corepack pnpm check. 448 owns hosted linked-origin proof. No customer incident reproduction or repeated cloud reset. Update actual native diagnostic/propagation docs, not completed task records.


## Exact boundaries and mandatory sequence

Follow the [parent evidence contract](441-actionable-error-diagnostics-plan.md#mandatory-handoff-and-completion-evidence). Expected owners: native-process.ts supervisedJson; processes.ts startDevServer / getDevServerLogs / startup-evidence owner; ProjectSandbox.performAdmitted and its existing native settlement path. Inspect native-exec.ts, native-admission.ts and ide-runtime.ts as consumers/invariant owners; change them only when that handoff requires it.

Before milestone 1, diagram the actual function/RPC hops in prose and name the source capture owner, caller capture owner, correlation handoff and supported serialized fields. Check both runtime compatibility dates/flags and resolved runtime version. A same-process test preserving instanceof is not RPC proof. Do not rely on a WeakMap from the source isolate being available in the receiving isolate.

1. At supervisedJson, retain the existing bounded stderr reason for an unrecognized nonzero exit, the real exit status and supervision phase. A known category can remain structured classification beside the concrete reason. Do not collect the authentication stdin, full argv/env or unbounded stdout. If JSON parsing fails, retain the parser cause and stage without dumping the entire response.
2. Use442's existing projection/correlation. Capture a source stack before the actual RPC hop when the runtime cannot carry it. Preserve own serializable fields and link caller/origin evidence using server-owned context. Record why one owner reports the Sentry occurrence; do not mark origin delivery successful merely because an ID was allocated.
3. Inspect both perform and performAdmitted finally paths, pending native work settlement and durable receiver/lease settlement. Retain the primary explanation if settlement also rejects. If failed settlement changes the safe public outcome to unknown, keep that semantic outcome with the original and secondary evidence; do not return success or blindly rethrow a retryable primary error.
4. In startDevServer, persist/emit bounded redacted failure evidence through the existing protected diagnostic owner while it is still available. Include actual exit/process/readiness observation and the concrete failure reason. Capture log-inspection/stop errors as secondary observations when present. An in-memory WeakMap alone is not an operator-accessible result.
5. In getDevServerLogs, preserve legitimate no-process/empty-output results. A provider read rejection must produce the existing explicit failure contract or truthful partial failed observation with cause/correlation; never indistinguishable empty success.
6. Reuse the restricted build-diagnostic pattern where appropriate. Failure-tail capture must not turn the generic exception event into a raw stdout/stderr archive. Public 445 receives only its approved summary, not a reference granting access to another Project's diagnostics.

Milestone 1 exits on supervisor/RPC/settlement proof. Milestone 2 exits on concrete startup-tail and failed-observation proof. Do not change timeouts, launch policy or source fences to make either milestone pass.

## Required case matrix

| ID | Fixture / boundary | Required observed proof |
| --- | --- | --- |
| 443-A | Supervised operation exits nonzero with an unknown category and a distinctive stderr reason | Concrete nonsecret reason, exit status and phase retained; known-category behavior also preserved; secret in the same bounded stderr removed |
| 443-B | Supervisor returns invalid JSON; separate launch/stream read rejects | Original parse/launch/read cause retained with the correct phase; no invented process exit, output or completion; no full response dump |
| 443-C | Real workerd RPC throws a custom Error with nested cause, safe own code and server correlation | Receiver observes supported serialized fields without custom prototype assumptions; source record retains originating stack; source and caller linked; no object-identity/WeakMap shortcut |
| 443-D | Primary failure followed by native/receiver settlement rejection; separate success followed by settlement rejection | Both causes diagnosable when both exist; truthful failed/unknown result and pending-effect/fence state; no successful result after failed required settlement |
| 443-E | Development startup fails with a concrete syntax/missing-module reason plus a credential canary | Bounded redacted tail retrievable from protected sink before cleanup; exact useful reason survives; generic event contains summary/correlation, not the full customer stream |
| 443-F | Log inspection or cleanup rejects while startup already failed; independent logs request fails | Primary startup cause still visible; secondary stage/cause recorded; independent read failure differs from observed no process or genuinely empty logs |
| 443-G | Origin capture or caller capture fails; repeated observation of the same occurrence | Product failure unchanged; capture/attempt state truthful; fallback does not suppress all evidence or generate duplicate defects at each hop |
| 443-H | Existing source/lease and active-only preview scenarios exercise changed paths | Source-continuity/unknown-outcome fence remains; preview request cannot create/wake/hydrate compute; no invented recovery or durable operation handle |

## Verified runner map and handoff

Use existing unit selectors in apps/platform: src/sandbox/native-admission.test.ts, src/sandbox/native-exec.test.ts and src/sandbox/processes-bounds.test.ts under vitest.config.ts, extending the relevant fixture rather than asserting only helper output. Add a narrowly owned test file if there is no current test for the changed owner and verify its discovery.

The current real native fixture is tests/runtime/native/project-sandbox.runtime.test.ts under vitest.sandbox-native.config.ts:

~~~sh
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.sandbox-native.config.ts tests/runtime/native/project-sandbox.runtime.test.ts
~~~

Run through the documented native prerequisites/owned local Container setup. Record the actual RPC invocation; a test that invokes the class method directly does not prove 443-C. Reuse a narrower existing real-workerd fixture if it proves the same boundary, explaining the selection. Missing native prerequisites leave required native proof blocked.

Handoff includes 443-A–H mapping, exact source/caller capture decision, a redacted supervisor and startup example, RPC received fields versus lost runtime properties, settlement outcome/state, and where an operator can retrieve tails. 448 owns actual hosted retention; do not claim it from local console output.

## Acceptance criteria

- [ ] Native failures retain useful original message, code/exit status, phase and causal evidence. **Proof: 443-A/B.**
- [ ] Actual RPC propagation preserves supported fields and correlates the originating stack without relying on custom prototypes. **Proof: 443-C/G.**
- [ ] Startup failure tails are bounded, redacted and retrievable; category-only evidence is insufficient. **Proof: 443-E.**
- [ ] Log-read and secondary cleanup/settlement failures do not vanish or replace the primary explanation. **Proof: 443-D/F.**
- [ ] Source, lease, unknown-outcome and active-only preview guarantees remain unchanged. **Proof: 443-D/H.**
- [ ] Focused/native/RPC and fresh deterministic proof plus implemented docs pass. **Proof: 443-A–H.**

## Stop / report

Stop at native workspace evidence. No workflow/auth rewrite, diagnostic service or source recovery. Report TEMPLATE fields, precise source/caller capture ownership, pinned RPC evidence, meaningful retained output, redaction tests, unrun hosted proof and debug residues.

