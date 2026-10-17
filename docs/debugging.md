# Evidence-driven debugging for coding agents

**Authoritative workflow.** This document governs diagnosis and test selection, not acceptance criteria. Follow [AGENTS.md](../AGENTS.md), [testing.md](testing.md), and the selected task. **A full test gate is completion evidence, not the default experiment after every edit.**

## Diagnose → focused regression → acceptance

1. Preserve the first failure and record actual repository/diff, fixture, target, deployed Worker/candidate and generated source/checkpoint versions. Edited `templates/app` source is not necessarily the code serving an existing Project.
2. Identify the **last confirmed successful** and **first confirmed failing** boundary. Inspect already captured evidence before reproducing.
3. State a falsifiable hypothesis, the observations supporting it, what would disprove it, and the **smallest experiment** distinguishing causes. Predict outcomes before execution.
4. Change one coherent causal mechanism. Several coordinated files are fine; unrelated speculative cookie/origin/SQL/timeout changes are not. Remove rejected patches without discarding another contributor's work.
5. Run the selected failing case and adjacent relevant negative/race/security tests. Expand to affected owner/type/architecture checks. Run required fresh deterministic and cloud acceptance only when a credible final candidate is ready. A failed broad gate returns to the focused failing boundary.
6. Report actual evidence and unresolved work. A focused pass is not a complete pass; local Worker behavior cannot certify cloud-only provider behavior.

A title filter selects a whole test, not a phase of a large test. If a monolithic cloud journey is the only reproducer, add an independently selectable narrow journey **using the same real path and legitimate prerequisites**, retaining the complete original journey and its assertions. This may require a scoped task; never add a hidden skip to full acceptance.

## Mandatory concise debug record

Keep in the active task's notes (no new tracking service):

```text
Expected / observed:
Code and relevant uncommitted diff:
Harness, target, deployed/runtime/candidate, template/checkpoint/migration identity:
Last successful / first failing boundary:
Safe error/operation ID and time window:
Current hypothesis and evidence:
Falsifying observation:
Next exact experiment; why a cheaper observation cannot answer:
Predicted outcomes:
Actual result: confirmed / rejected / unknown:
Patch retained/reverted and reason:
Owned resources and cleanup status:
```

**Before any expensive run** (full gate, cloud/provider test, deployment, image build, physical reset), also record its question, new evidence/change since last attempt, exact selected scope and omitted coverage, why a cheaper experiment is insufficient, target/authorization, expected cost/resource class and cleanup plan. This is not extra user approval for already authorized safe work; existing production/destructive preflight still applies.

### No-progress checkpoints

These are VibeEasy agent operating defaults, **not Cloudflare recommendations or product timeouts**:

- After **two expensive attempts at the same failure boundary without new evidence**, stop repeating that expensive path. Improve observation, isolate the repro, or seek a focused review.
- After **three unsuccessful speculative corrections**, stop modifying the product path. Recheck the executing revision and failure model, remove unsupported patches and produce a focused handoff if needed.
- Deliberate intermittency/concurrency repetitions are allowed only with a stated variable, bounded sample plan, stop condition and owned-resource budget. Do not weaken or shorten mandated cold-recovery repetitions.

These checkpoints stop an uninformative *method*, not the task. Settle and clean up all owned operations; do not claim success or abandon required acceptance.

## Choose the lowest-cost sufficient boundary

| Suspected cause | First useful evidence |
| --- | --- |
| Pure validation/UI state | Selected unit/component/schema test |
| PostgreSQL authorization/transactions | Selected **real** PostgreSQL integration test |
| Worker, D1, crypto, internal endpoint | Selected real pinned workerd/D1 test |
| Browser navigation/cookie/session | One actual browser journey with real relevant services |
| Native process/pipe/physical filesystem | Selected native fixture |
| Deployed binding, routing, WfP, hosted recovery | Selected real-provider/cloud journey with verified disposable target |

Do not substitute mocks for material PostgreSQL, D1, Better Auth, Workflow, cloud routing or native guarantees. An isolated local pass cannot disprove an overlap-only concurrency failure. Inspect actual nested pnpm/Turbo commands: a package aggregate may be broader than its name. No-tests-selected must never be considered green proof.

## Preserve the error before interpreting it

Follow [the error/observability contract](../AGENTS.md#diagnostics). Record the actual exception message/type, cause chain, failing phase, relevant provider code/status and original source frame before mapping it to user-facing retry semantics. Generic labels and an error ID alone do not establish a cause. A returned unknown outcome remains unknown even when the transport failure is clear.

For missing diagnostics, trace the evidence path: original throw → native/RPC handoff → capture owner → redaction/serialization → sink/lifetime → ingestion → query target/window → renderer. Check current deployed settings and release, not only source config. Confirm useful nonsecret messages survive each step; never treat blanket message replacement as a privacy success. Preserve primary and secondary cleanup/observation failures separately. Do not bypass source/lease fences to obtain a cleaner repro.

Inspect the actual REST problem body or MCP `isError` text before attributing a
host wrapper. The optional canonical explanation contains selected sanitized
causes/phase; `incomplete` means the chain is partial. Keep code/retry/next_action
authoritative for recovery. Save returned error/request/operation correlation
and REST Request-Id/Operation-Id headers; no operation ID alone establishes a
pending job. SDK-decoded text proves emitted content, while a named host's
rendering and matching hosted diagnostics require their own observation.

For native failures, follow the caller's `origin_error_id` with `pnpm diagnose <id> --kind error_id` to inspect the source `platform.error` record and originating frames. For startup output, an authorized operator queries the owning Platform Worker's restricted Workers Logs for `event = workspace.startup_failed` and the exact `startup_diagnostic_id`; tails are not copied into the generic diagnose/Sentry summary. `startup_diagnostic_delivery = emitted` proves console acceptance only; `sink_failed` requires the surviving exception evidence. Hosted retention/retrieval remains Task448's proof, not a claim from local records.

For workspace status, inspect compute, source, both optional roles, command
admission and observation time separately. A fixed reason identifies unavailable
evidence; optional role identity failure is not source integrity failure.
`workspace.logs` can return a bounded retained tail with unknown process status
when `/proc` identity cannot be confirmed. Check the protected native origin for
the identity category and safe read/parse code. Do not infer exit or retry a
mutation from a missing response. A failed status RPC makes all components
unknown and captures the original exception privately.

The [441 implementation record](../tasks/441-actionable-error-diagnostics-plan.md)
and [448 hosted ledger](../tasks/448-error-diagnostics-hosted-acceptance.md) distinguish
local, retrieved provider and deferred host evidence. Workers Logs can nest dotted
keys at `source.exception.evidence`; inspect that retained graph before treating a
lossy native Error copy as evidence of missing causes. Historical privacy checks
do not require generic defect messages or prove current provider enrichment policy.

## Cloudflare observation-first workflow

Use the current installed tooling, [Cloudflare local development](https://developers.cloudflare.com/workers/local-development/) and [binding-mode support](https://developers.cloudflare.com/workers/local-development/bindings-per-env/) to choose local workerd or selectively supported remote bindings. Remote bindings can mutate real resources; never assume `remote: true` works for Durable Objects, Containers or Workflows. Check the actual provider support matrix before use.

Inspect [local traces](https://developers.cloudflare.com/changelog/post/2026-08-04-local-tracing/) and [Local Explorer](https://developers.cloudflare.com/workers/local-development/local-explorer/) **before adding instrumentation**. Discover the running Explorer endpoint and OpenAPI schema instead of guessing paths; its read and mutation APIs must not be confused. Do not expose inspector ports publicly.

For deployed-only defects, verify actual Worker revision, observability settings and sampling, then use [Workers tracing](https://developers.cloudflare.com/workers/observability/traces/) and [source maps](https://developers.cloudflare.com/workers/observability/source-maps/) where enabled. Missing sampled traces do not prove an operation never happened. Existing `corepack pnpm diagnose "$OPERATION_ID" --env development --since 30m --limit 50 --json` provides bounded Platform error/operation correlation; it is **not** automatically an end-to-end trace of Auth, preview and generated App. Inspect each actual owning service.

For browser-only failures, capture a bounded, private trace of the **selected failing journey** with the pinned Playwright library [tracing API](https://playwright.dev/docs/api/class-tracing); it does not capture test assertions. Do not assume Playwright Test runner trace-on-retry settings apply to this Vitest cloud harness. Browser traces/HAR/screenshots may contain credentials, tokens, cookies and user data: use disposable synthetic identities, restrict access, review/redact before sharing and keep them outside committed artifacts. Use [Worker-test debugging](https://developers.cloudflare.com/workers/testing/vitest-integration/debugging/) for supported local breakpoints, not public debug ports or raised test deadlines.

Research material provider behavior against pinned runtime/source and current official docs. Distinguish documented guarantee, pinned behavior, provider observation and hypothesis. No dependency/compatibility upgrade merely because a current online example uses a newer version.

## App login: investigate the first failing operation

Distinguish three identities/paths:

```text
VibeEasy human login: browser → dashboard/Auth
App registration: browser → Working/Live App signup → Better Auth/D1
App sign-in: browser → Working/Live App ingress → Better Auth/D1
             → cookie → next session/protected request → UI
```

Inspect in order: exact **serving** App version and target; page and required JavaScript loading; real form submission; request arrival at correct handler; safe auth status/first failing D1 call; `Set-Cookie` presence/attributes (never value); browser acceptance; cookie presence on next appropriate request; server session resolution; protected data response; then client navigation/state. A timeout waiting for Notes does not identify the auth failure. If no request was sent, don't modify server auth. If the cookie was sent, inspect lookup before changing cookie flags. If the serving version is stale, don't patch unrelated source.

Build a **login-sized** reproduction using ordinary App signup, one disposable App target, a fresh browser context, login and one protected request. Keep checkpoint/release/physical reset only if they are required to reproduce the observed failure. The complete Task 310 journey remains mandatory for its own final acceptance. No forged sessions, signup-policy bypass, manually inserted password hashes or shared browser state.

## Resource, failure and evidence discipline

Do not start a replacement cloud run while the prior owned run or cleanup is unresolved. A timeout or `Promise.race` completion does not prove remote work stopped. Inspect unknown writes, checkpoint, password resets and releases **before** retrying. Never reset databases or destroy a Project just to remove symptoms; first capture failed-state evidence. Cleanup uses exact owned resource IDs and the existing dependency order.

Before changing a timeout, identify the expired clock, blocked invariant, first failure, actual latency, isolation/contended scheduling, pinned API and leak/readiness state. Unknown cause is not a reason to raise a deadline. No blanket sleeps, retries, test isolation disablement or security/coverage reduction.

Evidence is valid only for its effective code/diff, test assertions, config, runtime, dependency, schema, fixture and deployed inputs. Reuse existing unchanged evidence and owned local processes when safe; do not call stale acceptance a fresh pass. Follow [validation cadence and closeout](testing.md#validation-cadence-and-closeout): finish formatting/cleanup before the gate, rerun invalidated proof after a relevant change, and retain successful code evidence across verified evidence/status/queue-only edits. Neither a no-op formatter nor writing the gate's result justifies repeating the full gate. Documentation or executable instruction content consumed by a test is still that test's input; do not exempt all Markdown. A documentation-only change normally requires docs/static checks, not cloud provisioning, unless its selected task explicitly requires more.

## Mandatory debugging-residue cleanup

Before final validation and handoff, audit the **diff, worktree, runtime and owned external resources** for temporary investigation changes. Cleanup is a required completion condition, not optional polish:

- Remove temporary `console.log`/debug prints, verbose logging, trace/span probes, instrumentation flags, debugger statements, breakpoints, temporary routes/endpoints, disabled auth/CSP/rate limits, test-only bypasses, forced responses, hardcoded fixture credentials, sleeps/retries/timeouts, and diagnostic-only assertions. Keep a diagnostic permanently **only** if it has an explicit production purpose, correct redaction/bounds, an owning test and documentation.
- Remove scratch scripts, temporary tests/fixtures, screenshots, HAR/traces, SQL exports, copied payloads, dumps and diagnostic artifacts from tracked and untracked paths. Review `git status --short`, `git diff`, and ignored diagnostic locations **without indiscriminately deleting unrelated or user-owned files**. If a temporary regression test now provides valuable durable coverage, keep it as a proper named test, not a hidden debug harness.
- Close owned browsers/contexts, inspectors, port forwards, dev processes, test containers, temporary databases and provider resources. Use exact ownership receipts and existing safe teardown. Do not kill another agent's process, truncate a shared DB, delete a Project by prefix or blindly retry an uncertain provider deletion.
- Restore modified configuration, feature flags, local bindings, test selection, instrumentation sampling, debug environment overrides and generated artifacts unless the final change explicitly requires them. Do not commit secrets, raw request/response bodies, tokens or auth traces.
- Preserve relevant first-failure evidence in a **redacted, bounded** task note or private referenced artifact before removing scratch data. Do not erase an unresolved failure's only evidence or delete resources while operations are in flight; record and hand off anything that cannot safely be cleaned.
- Run focused regression **after** removing temporary diagnostics, then the required final gates on the cleaned candidate. A pass obtained only with a debug override is not acceptance. Confirm the final diff contains only intentional product/test/documentation changes.

Completion report must explicitly state: `Debug residues: removed / intentionally retained (reason and owner) / unresolved (resource ID and safe next action)`. Any unresolved owned cleanup blocks a clean completion claim. No blanket `git clean -fdx`, `docker system prune`, or destructive reset is permitted.

## Progress and handoff

After a costly experiment, report the last good/first bad boundary, confirmed/rejected hypotheses, new evidence, next cheapest discriminating experiment and cleanup status—not merely "changed code, rerunning everything." At a checkpoint, hand off exact repro, current effective revisions, evidence location, discarded/retained patches, tests passed with scope, remaining required acceptance and unresolved resources.

This follows [Google SRE effective troubleshooting](https://sre.google/sre-book/effective-troubleshooting/) and [Playwright best practices](https://playwright.dev/docs/best-practices). No new test runner, observability service, cache, cloud watcher or production deployment is authorized by this document.


## Workspace admission and source recovery

For `workspace.mutation_busy`, inspect the returned operation ID and optional execution ID. Do not automatically resubmit an unknown start. For a local reproduction, inspect ProjectSandbox's bounded `workspace-admission` record, `native-command:<executionId>` intent, the root supervisor's exact execution and protected process view, `source-continuity` and `last-destruction`. Correlate the owner token, epoch and physical generation privately; public errors expose only bounded operation/execution evidence. A terminal result does not establish local writer settlement. A dead matching namespace with an empty protected process view proves scoped local settlement, while external command effects remain unknown until their own owner is inspected.

If the native identity is live or uninspectable, leave conflicting admission busy and use the supported exact command inspection/cancellation path. A confirmed physical replacement revokes only the prior generation and records source continuity risk; it does not prove that uncheckpointed source survived. An attributed operator reset requires separate Project and loss-risk authority. No public reset endpoint or automatic checkpoint can clear uncertainty. Inspect retained archive and checkpoint metadata read-only before any source recovery.

For `workspace.source_continuity_unknown`, inspect the private non-waking
`source-continuity` record alongside recovery/destruction evidence and PostgreSQL's
exact current source/D1 pair. Its coverage identifies one verified ready checkpoint,
archive/SHA, runtime generation and captured potential-writer position; it is not
source history or proof that uncovered bytes were lost. Preserve sticky risk and the
exact-baseline requirement even if another operation already woke replacement
compute. Missing/corrupt records do not authorize bootstrap. Do not edit this record
or ordinary-checkpoint an older baseline to clear uncertainty. A separately
attributed operator decision remains necessary. For
`workspace.checkpoint_completion_unknown`, the checkpoint is already durable;
coverage/retirement/coordination uncertainty does not undo the saved pair or release
intent. Inspect exact persisted truth without replaying the save.

To reconstruct source-to-release lineage, read the Project's checkpoint sequence,
exact source-backup identity/Git SHA/archive digest and each deployment's selected
checkpoint plus immutable artifact provenance. Verify retained R2 copies against
their digests outside Project compute, then compare the relevant file blobs and
compiled payload bytes. Different archive/artifact identities can contain identical
source/application bytes; a successful release does not establish feature content.
Retained copies identify export/recovery candidates, never permission to replace
current Working source or pointers. Absent historical working/runtime evidence
leaves loss timing and causality unknown.
