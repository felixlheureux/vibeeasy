# Task 95 — Exact Candidate Health and Recoverable R2 Production Activation

**Status:** Complete — 2026-10-05
**Priority:** P0
**Parent:** [32 — Automatic Production Release Workflow](32-production-deployment-workflow.md)
**Depends on:** [94 — Workers for Platforms Immutable Candidate Publisher](94-workers-for-platforms-staging-publisher.md)
**Successor:** [96 — Production Deployment Observation Surface](96-production-deployment-public-surface.md)

## Approved architecture change — 2026-10-05

The operator explicitly replaces PostgreSQL-on-request routing with a dedicated private R2 serving-plane pointer. PostgreSQL remains deployment/business truth; `projects.active_deployment_id` is control-plane-confirmed active state. R2 Project route metadata is actual production routing truth. WfP candidates are immutable execution resources. No Hyperdrive/PostgreSQL, Platform/Auth call, KV, extra routing Worker or per-request Durable Object enters dispatch.

PostgreSQL and R2 cannot commit atomically. Admission and finalization are separate short transactions surrounding a conditional provider mutation. Never pretend an admitted cutover rolled back when desired state changes.

## Task-size and engineering gate

- One outcome: directly health the exact candidate and safely activate/reconcile its Project route.
- One durable intent / conditional write / unknown-outcome model; three milestones.
- Reuse DeploymentService, Task-94 candidate provenance, canonical contracts and narrow provider ports.
- PostgreSQL owns latest desired intent, phase state, candidate ownership and durable activation intent.
- OpenTofu owns a dedicated private production-routing R2 bucket. Platform writes; dispatch reads only `head()` metadata.
- Route metadata contains version, canonical Project/deployment identity, exact script, artifact fingerprint and routing generation. Customer source/headers cannot choose routing.
- R2 reads/writes are strongly consistent through bindings; do not add route caching.
- Conditional writes use exact prior ETag or create-if-absent. Body bytes vary with activation identity: zero-byte metadata-only writes cannot supply a changing content ETag.
- Provider/network work never holds a DB transaction open.
- One bounded health budget with request/backoff bounds; bounded untrusted response, no secrets or caller headers.

## Required context

Read AGENTS.md, active architecture/configuration/testing/resource-naming/application-standard docs, Tasks 91/92/94, deployment service/schema, dispatch, current official WfP dispatch and R2 consistency/conditional API docs, and pinned runtime types.

## Authoritative path

```text
published exact candidate B, route A still serving
→ direct internal dispatch health B
→ inspect current route and reload PostgreSQL eligibility
→ transaction: persist exact activation intent and admit only current desired B
→ conditional R2 route A → B
→ exact head inspection after lost/ambiguous result
→ transaction: confirm route receipt + deployment succeeded + active pointer B
→ dispatch head(routeKey) → validated exact candidate → DISPATCHER.get(script)
```

If a newer desired release arrives before route admission, B cannot mutate the route. If desired changes during an admitted mutation, inspect and reconcile the external effect explicitly, including confirming B if it is serving while C is desired. New activation remains fenced by unresolved prior intent. Cancellation is cooperative, never rollback. Missing/corrupt active route or candidate is an integrity incident; no heuristic fallback. Preserve prior candidates.

## Milestones

1. Direct candidate health with exact publication provenance, canonical `/health` contract, bounds and failure proof.
2. Durable PostgreSQL activation intent, conditional R2 update/inspection, atomic business confirmation, tiny R2-only dispatcher and owned infrastructure/configuration.
3. Real PostgreSQL supersession/cancellation/response-loss races, actual R2 conditional metadata proof and configured real WfP/R2 cutover fixture with owned cleanup; full deterministic gates.

## Required failure/recovery proof

- B is health-tested directly while A serves; failed B health leaves A unchanged.
- Healthy desired B cuts over using exact candidate identity and route generation.
- C becomes desired during health or before admission: B cannot cut over.
- C becomes desired after admission: B's possible external effect is reconciled, never erased or blindly rolled back.
- Lost R2 response converges through exact head inspection; unexpected state is not overwritten.
- Route update succeeds but PostgreSQL confirmation fails: intent remains inspect-first and later confirms without republishing/re-health requirement.
- Lost PostgreSQL commit response returns settled success without stale callback moving routing.
- Conditional ETag fencing rejects delayed/duplicate old writes after later activation.
- Missing/malformed route, wrong Project/script provenance or missing active candidate fails closed.
- Already-deployed applications serve with no control-plane/database access.

## Acceptance criteria

- [x] Exact candidate health precedes route admission.
- [x] Only current desired deployment admits a new route mutation.
- [x] Durable multi-system intent and exact unknown-outcome reconciliation.
- [x] Confirmed deployment succeeded + PostgreSQL active pointer commit atomically.
- [x] Prior route survives failed/unadmitted superseded release.
- [x] Dispatch reads only dedicated R2 route metadata and exact WfP candidate.
- [x] OpenTofu/bindings/canonical contracts and active docs updated.
- [x] Real cutover fixture and full gates pass.

## Verification

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:worker
corepack pnpm test:provider:wfp
corepack pnpm check
git diff --check
```

No public history/control UI, manual Deploy mutation, rollback engine, provider IDs in public DTOs, D1 migration changes or upload-algorithm changes. Task 98 owns full hosted release acceptance. Stop when automatic release can safely become active.

## Completion report

Implemented the user-approved serving-plane separation. Dispatch performs only canonical hostname parsing, private R2 `head()` metadata validation and exact WfP candidate invocation. Shared contracts own candidate naming, route identity and generation. The architecture checker rejects dispatch database/control-plane imports and unrelated bindings. OpenTofu owns the private, destruction-protected routing bucket; both Worker generators project the canonical binding.

Candidate health verifies Task-94 immutable publication provenance, then uses internal dispatch for a credential-free, read-only `/health` GET. The application-standard JSON contract, 1 KiB byte bound, request/body deadline, total deadline, backoff and late-response cancellation are enforced. Health cannot change routing.

`deployment_activations` and migration `0008` persist exact admission, prior ETag/deployment, monotonic generation, applied receipt and confirmation. Project/deployment locks recheck desired/cancel/archive eligibility before admission. Conditional R2 mutation runs outside transactions. Existing intent always inspects first; absent, old or conflicting post-admission routing remains unknown and fenced. Exact serving observation permits the service to atomically confirm activation, deployment success and the PostgreSQL active pointer, even if desired/cancel changes after admission. A lost committed response cannot demote success or move the pointer backwards.

### Passed verification

- `corepack pnpm check`: **26/26 tasks, 1,461 tests**, including 370 real PostgreSQL integration tests, 63 Platform workerd tests, all typechecks/builds and repository static gates. Existing lint warnings remain warnings.
- Focused activation/service/actual-Workflow proof: **35 tests**. Ten activation cases cover A/B health, failed health, real C supersession during health/before admission, desired/cancel changes after admission, lost R2 response, unrepeated unknown PUT, real SQL confirmation rejection and an actual committed transaction whose response is lost.
- Actual local R2 binding: create-if-absent, metadata/body round-trip, changing ETags and rejection of delayed stale conditional writes.
- `corepack pnpm test:provider:wfp`: **1/1**, final real-provider execution 45.36 seconds. Disposable real D1/migrations, immutable A/B candidates, R2 bucket and a test-only bridge using actual health/R2/dispatch code prove direct candidate health while A serves, conditional cutover, distinct ETags, stale CAS rejection, lost R2 response followed by SQL confirmation without another write, and 502 for never-published exact B while A exists. The temporary bridge is fixture infrastructure, not a production routing service.
- `corepack pnpm exec tsc -p tsconfig.cloud.json`, `tofu fmt -check -recursive infra` and `git diff --check` passed.
- Fixture cleanup verifies namespace/D1 identities, candidate tag/ETag and bridge ownership, clears the exact Project route, then removes bridge, bucket, candidates, namespace and D1. Final successful proof removed its receipt directory. Earlier failed attempts retain private receipts; their resources were independently verified absent.

### Research and corrections

Documented guarantees: [R2 consistency](https://developers.cloudflare.com/r2/reference/consistency/) covers binding reads and metadata; [R2 Workers API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/) defines conditional PUT and ETags; [WfP dynamic dispatch](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/dynamic-dispatch/) defines exact namespace candidate dispatch. Pinned Workers types, Wrangler 4.147.0 and Miniflare 5.20261001.0-alpha were inspected. Actual workerd and real Cloudflare observations prove this implementation's conditional metadata/ETag behavior; they do not claim every global location was sampled.

Deliberate correction to the supplied zero-byte suggestion: canonical nonempty activation-specific body bytes make content ETags change. Dispatch still reads metadata only. The immutable candidate is retained after cutover; cancellation never implies rollback.

Earlier checks exposed a raw-config export extension, the migration-count assertion and formatting; these were corrected before the final green gate. Provider attempts exposed HTTP 204 empty-body handling and a settings-result shape in the fixture, both corrected. One attempt received an oversized external response and failed its bound; the bound was preserved and HTTP error classification moved before body reading. WfP deletion API absence did **not** immediately prove serving absence: deleted B continued serving throughout a ten-second observation. No timeout was increased. Missing-candidate rejection is therefore proved with a never-published exact B before publication, while API deletion separately verifies cleanup. Historical failure evidence remains in private local logs; no immediate WfP deletion-propagation guarantee is claimed.

AGENTS.md, active architecture/application/configuration/infrastructure/naming/testing docs, parent Task 32, successor Tasks 96–98 and the queue now use R2 serving truth versus PostgreSQL confirmed business state. Task 96 is next. No hosted control-plane/dispatch release, persistent database migration or OpenTofu apply was performed; rollout must provision the routing bucket, apply migration `0008` and publish both bindings/code together. Full hosted checkpoint-to-production acceptance remains Task 98.
