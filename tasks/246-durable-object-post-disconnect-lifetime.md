# Task 246 — Durable Object Post-Disconnect Lifetime and Tracing

**Priority:** P0
**Parent:** [242 — Project Operation Lifecycle Hardening](242-project-operation-lifecycle-hardening.md)
**Depends on:** [245 — Cancellable and Bounded Project Lease Admission](245-cancellable-bounded-project-admission.md)
**Successor:** [248 — Warm-Only Dashboard Preview Capability](248-warm-only-dashboard-preview.md), followed by 249 before automatic checkpointing.
**Status:** Complete — 2026-10-05; deterministic, native and development tracing proof passed.

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: opt Platform DO work into current post-disconnect pending-I/O lifetime behavior and prove it
[x] compatibility/runtime config + workerd/cloud proof only
[x] no queue/DB semantics redesign
[x] no compatibility-date bulk upgrade
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Platform currently uses:

~~~text
compatibility_date = 2026-09-21
compatibility_flags = [nodejs_compat]
ProjectCoordinator Durable Object RPC
ProjectSandbox Durable Object + Container
Service Binding / RPC between Workers/DOs
development observability enabled by generated Wrangler config
~~~

Target:

~~~text
same compatibility date
+ durable_object_io_tasks_prevent_eviction
+ enable_request_signal if Task 245 requires explicit opt-in under current date
+ tracing configuration/evidence using existing Cloudflare observability owner
~~~

Do not bump the compatibility date merely to inherit these behaviors.

## B. Known-good repository pattern

Use committed `apps/platform/wrangler.jsonc` for compatibility flags and `apps/platform/scripts/wrangler-config.ts` for environment-specific observability projection.

Do not edit generated Wrangler files as the source of truth.

## C. State, race, and retry model

This runtime behavior is a safety net for already-admitted asynchronous work:

~~~text
client disconnects after admission
→ pending DO RPC / Service Binding / waitUntil / timer / container monitor remains eligible to keep DO alive
→ VibeEasy effect settlement/reconciliation still decides correctness
~~~

It does not convert cancellation into rollback, does not make RPC exactly-once, and does not replace admitted-effect durability.

## D. Trust and data-boundary model

Tracing must use fixed safe operation/phase labels and existing IDs allowed by telemetry policy.

Never attach source, argv/env, OAuth tokens, customer output, DB values, or raw provider bodies to traces.

## E. External guarantees vs observations

Cloudflare 2026-10-01 changelog states pending Service Binding calls, DO RPC/fetch, container monitor, `waitUntil()` and timers can prevent Durable Object eviction after client disconnect; behavior is default at compatibility date 2026-10-01+ or opt-in with `durable_object_io_tasks_prevent_eviction`.

Cloudflare September 2026 tracing updates add automatic JavaScript RPC session spans across Worker/DO boundaries when tracing is enabled.

Re-check current docs/changelog before coding and record whether the named compatibility flags remain current.

## F. Configuration and constant ownership

Compatibility flags are committed provider/runtime configuration in Wrangler, not RuntimeConfig or environment variables.

Development tracing stays under the existing observability projection. Do not create a second tracing framework or secret.

## G. Applicable contract/developer rules

~~~text
compatibility behavior → apps/platform/wrangler.jsonc
generated deployment config → apps/platform/scripts/wrangler-config.ts
telemetry/tracing → existing Cloudflare observability configuration
testing → workerd runtime + explicit development trace proof when available
~~~

## Goal

Enable Cloudflare's current post-disconnect Durable Object I/O lifetime behavior explicitly on VibeEasy's pinned compatibility date and prove it complements, rather than replaces, Project effect settlement.

## Why now / dependency

After Task 245, waiting callers can cancel safely. Once an operation is admitted, the opposite property is needed: caller disconnect must not cause the DO to disappear before correctness-critical RPC/native settlement has a chance to finish.

This is the final prerequisite before automatic checkpointing tasks 234–236.

## Required context

~~~text
AGENTS.md
docs/configuration.md
docs/testing.md
docs/architecture.md
apps/platform/wrangler.jsonc
apps/platform/scripts/wrangler-config.ts
apps/platform/src/sandbox/coordinator.ts
apps/platform/src/sandbox/project-sandbox.ts
apps/platform/src/ide/coordinator-client.ts
apps/platform/src/observability.ts
~~~

External:

~~~text
https://developers.cloudflare.com/changelog/post/2026-10-01-pending-io-keep-alive/
https://developers.cloudflare.com/changelog/post/2026-09-17-javascript-rpc-session-spans/
https://developers.cloudflare.com/changelog/post/2025-05-22-handle-request-cancellation/
~~~

## Current implementation / starting map

Platform compatibility date predates the October 1 default behavior. Development already enables Cloudflare observability/logging through generated config but no task has proven RPC-session trace visibility for the ProjectCoordinator/ProjectSandbox chain.

## Locked decisions / invariants

~~~text
- add explicit compatibility flag instead of broad date bump
- include enable_request_signal only if required by Task 245/current runtime docs
- runtime lifetime is not correctness authority
- admitted-effect ledger/reconciliation remains authoritative
- no custom tracing SDK/framework
- no secret/customer data in spans
- no production rollout
~~~

## Implementation decisions still open

~~~text
- whether current Wrangler accepts both flags under 2026-09-21 without another compatibility dependency
- exact existing observability/tracing fields needed to surface automatic RPC spans in development
- exact local workerd fixture capable of demonstrating post-disconnect lifetime versus cloud-only evidence
~~~

## Scope

### Expected to change

~~~text
apps/platform/wrangler.jsonc
apps/platform/scripts/wrangler-config.ts if tracing projection changes
Wrangler/config tests
workerd runtime tests
docs/configuration.md
docs/testing.md
~~~

### May change if required

~~~text
apps/platform/src/observability.ts only for fixed safe phase/span naming
cloud diagnostic script/tests for trace evidence
~~~

### Do not change in this task

~~~text
ProjectCoordinator state machine
DB composition
lease/admission timing
automatic checkpoint logic
compatibility_date
production deployment
~~~

## External research questions

1. Reconfirm the exact current flag name and compatibility-date semantics.
2. Reconfirm which pending I/O classes prevent eviction.
3. Reconfirm current automatic RPC tracing prerequisites/config.
4. Determine whether local workerd can prove the behavior or whether one explicit development acceptance is required.

# Engineering proof obligations

~~~text
queued caller disconnect before admission
→ Task 245 cancellation behavior, not this flag

caller disconnect after admitted DO/native operation
→ pending internal work remains alive long enough to reach normal settlement path

no pending work
→ flag does not invent durability or block ordinary eviction forever

tracing enabled in development
→ ProjectCoordinator / ProjectSandbox RPC session spans observable with safe labels
~~~

# Implementation playbook

## Milestone 1 — compatibility/config update

Add the explicit lifetime flag and, if still required by current runtime, the request-signal flag to the canonical committed Wrangler config. Regenerate/typecheck configs.

## Milestone 2 — workerd lifecycle regression

Create a controlled admitted RPC that outlives the initiating request and prove settlement/fence behavior remains correct after caller cancellation/disconnect.

## Milestone 3 — development tracing/lifetime proof

Using existing development observability, verify safe RPC session spans and current deployed compatibility flags. No production deployment.

# Cross-cutting implementation rules

~~~text
- no compatibility-date jump
- no custom tracing framework
- no runtime flag treated as exactly-once guarantee
- no secret/customer data in traces
- no timeout increase
~~~

# Failure / recovery cases to implement

~~~text
caller disconnect before admission
caller disconnect after admission
pending RPC settles successfully
pending RPC fails/unknown
DO can still evict when no pending work
tracing unavailable/misconfigured
~~~

# Tests

Use actual workerd/DO RPC behavior for local proof. If the exact eviction behavior cannot be forced reliably locally, keep deterministic settlement assertions local and add one narrow development acceptance rather than using sleeps as proof.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform types:check
corepack pnpm test:worker
corepack pnpm test:native:db
corepack pnpm config:scan
corepack pnpm check
git diff --check
~~~

# Documentation impact

Document the explicit compatibility flags and the distinction between pre-admission request cancellation and post-admission internal settlement lifetime.

# Acceptance criteria

- [x] `durable_object_io_tasks_prevent_eviction` is enabled at the canonical Platform config owner;
- [x] request-signal compatibility is enabled only if current runtime requires it;
- [x] compatibility date is not broadly bumped;
- [x] caller disconnect after admission does not prematurely strand the tested internal settlement path;
- [x] durable effect/recycle semantics remain authoritative;
- [x] development RPC session tracing is observable without custom tracing plumbing;
- [x] trace data obeys safe telemetry boundaries;
- [x] workerd/native/config/full gates pass.

# Stop condition

Stop when the runtime lifetime safety net is explicitly enabled and proven.

Then close parent 242 and resume Task 248 in the current queue; automatic checkpointing resumes at Task 234 after parent 247 closes.

# Non-goals

~~~text
- No compatibility-date migration
- No queue/DB redesign
- No custom tracing vendor
- No automatic checkpointing
- No production rollout
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Cloudflare runtime research:
Compatibility flags:
Post-disconnect settlement proof:
Tracing proof:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~

## Completion evidence — 2026-10-05

Implemented:
- Canonical Platform Wrangler config now enables `durable_object_io_tasks_prevent_eviction` alongside the already-required `enable_request_signal`; compatibility date remains `2026-09-21`.
- The existing development deployment generator explicitly enables automatic traces at full sampling and redacts request URL queries. No tracing SDK, span payloads, new secret, environment knob or production rollout was introduced.
- Platform/local root tooling now pins Wrangler `4.147.0`, Miniflare `5.20261001.0-alpha` and Vitest plugin `1.3.6`, using workerd `1.20261001.1`. Regenerated runtime types and lockfile are committed-source changes. Auth's separately pinned test runtime and the Sandbox SDK/image remain unchanged.

Engineering evidence:
- Reused committed Wrangler config, environment-specific observability projection, the production Project lease helper and actual coordinator storage/RPC. No coordinator, queue, DB, lease-clock or native operation algorithm changed.
- Test-only runner/receiver DOs hold a controlled outbound RPC behind a finite barrier. After direct HTTP socket reset, successful work settles the admitted effect, advances source generation and releases the lease; settled application failure releases cleanly; provider rejection leaves the durable effect and refuses release. The Worker adds no `waitUntil` for the admitted operation. Existing queued HTTP/MCP disconnect tests still pass.
- Fixture deadlines/heartbeat handles are cleared by their owners. The unchanged native lifecycle suite proves idle compute can stop, explicit DO eviction preserves live container files/finite holds, attributed destruction works, and replacement waits for physical shutdown. Explicit eviction is a test action, not proof of natural hosted eviction timing.
- Pending-I/O lifetime complements durable admitted effects and reconciliation. Disconnect is not rollback, expiry is not settlement, and the flag is not exactly-once or durable job execution.

Cloudflare runtime research:
- [October 1 pending-I/O changelog](https://developers.cloudflare.com/changelog/post/2026-10-01-pending-io-keep-alive/) and current compatibility docs confirm the exact flag, October 1 default-date boundary and protection for DO RPC/fetch, Service Bindings, container monitor, `waitUntil` and timers. Protection is bounded to 15 minutes per pending operation and incurs duration usage; no full-window latency/eviction measurement is claimed.
- [Incoming cancellation](https://developers.cloudflare.com/changelog/post/2025-05-22-handle-request-cancellation/) still requires explicit `enable_request_signal` at the pinned date.
- [RPC session spans](https://developers.cloudflare.com/changelog/post/2026-09-17-javascript-rpc-session-spans/), [trace attributes](https://developers.cloudflare.com/workers/observability/traces/spans-and-attributes/) and the installed Wrangler schema confirm explicit `observability.traces.enabled`, automatic method/session spans and URL-query redaction. RPC attributes describe methods/operations/target kinds/caller spans, not arguments/results.
- The original pinned September workerd rejected the required flag during type generation with `No such compatibility flag: durable_object_io_tasks_prevent_eviction`. October 1 tooling accepted it without changing the Worker compatibility date. This is observed pinned-runtime evidence, not merely a documentation assumption.

Development publication and tracing proof:
- Published Platform only to development with the existing deployment script; version `1cc86bf6-2e98-484e-8d28-e314c0d46b5a`. No Auth/preview/production publication or database reset. Provider inspection confirms both lifecycle flags, the unchanged date, tracing/log sampling of 1, persistence enabled and query redaction enabled.
- Fresh owned account/Project used actual DCR/S256 browser OAuth, MCP creation/ensure and human-session REST execution. Run `cloud-8b2a2aa3`, Project `prj_01m46aba3ket6rjc4my1qq17qz`, request `req_01m46acky5fefac34af6mhby1g`.
- Hosted trace `91fe2ca72e2e1dfadc722f491d2bc088` contains 100 spans, duration 1,082 ms and no trace errors. Observed `jsRpcSession`, `jsRpcCall`, `jsrpc`, both Project DO entrypoints and methods including `acquire`, `admitEffect`, `perform`, `settleEffect`, `sourceGeneration` and `release`.
- RPC attribute keys are exactly `method`, `operation`, `target_kind` and `caller_span_id`. Private comparisons found no OAuth token, human password/session cookie, output canary or URL-query canary in the exact trace records. Only safe identifiers/labels/counts were reported; no raw trace payload or credentials were retained in repository artifacts.
- Cloud inspection used a temporary diagnostic harness and the existing receipt-owned acceptance/cleanup fixtures, with bounded queries against the documented telemetry API. The initial harness incorrectly used an MCP OAuth token on a human-session REST endpoint and looked for `X-Request-Id`; its failure and cleanup were preserved. Correcting it to the established session cookie and `Request-Id` produced the successful proof above. This was a harness correction, not a product change or command replay after unknown execution.
- Corrected cloud harness exited zero; physical compute, Project/Workspace/account/admission records and temporary operator fixtures were cleaned by the established owners. Native fixtures verified zero residue. No hosted idle-eviction-window or arbitrary external failure exactly-once guarantee is claimed.

Validation:
- Platform runtime type generation and `types:check` passed with October 1 workerd; full gate also passed Platform/tooling typechecks.
- Focused socket-disconnect fixture: 5/5 passed.
- `corepack pnpm test:worker`: all seven scheduled tasks passed (38 Platform Worker, 8 CLI and 1 starter tests).
- `corepack pnpm test:native:db`: 6/6 passed; 14 owned creations, zero residue.
- Focused unchanged native ProjectSandbox lifecycle: 4/4 passed; 9 owned creations, zero residue.
- `corepack pnpm config:scan`: zero errors.
- `corepack pnpm check`: all 26 tasks passed uncached, 1,116 tests; typechecks, dashboard build, live starter D1, architecture, lint, docs/config and Sandbox parity checks passed. No timeout increases, retries or worker-cap changes.
- Final task/docs link and diff checks passed after recording this evidence.

Docs impact: updated `docs/architecture.md`, `docs/configuration.md` and `docs/testing.md` for lifetime/config ownership, tracing redaction and the precise proof boundaries; reconciled task/queue successor ordering.

Deviations: a narrow October 1 Platform tooling update was necessary because the old local runtime rejected the required flag. The user confirmed October 1 runtime selection. The current queue inserts Tasks 248–249 before Task 234, superseding this task's original direct successor wording. Hosted acceptance uses a temporary narrow probe rather than a new general tracing/diagnostic framework.

Follow-ups intentionally not done: automatic checkpointing, preview/status UX, custom tracing, full-window natural eviction measurement, production rollout and unrelated Auth/MCP fixture warning remediation.
