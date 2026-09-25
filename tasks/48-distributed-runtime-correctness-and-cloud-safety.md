# Task 48 — Lock distributed runtime correctness and cloud safety

**Priority:** P0 — implement immediately after Task 47 and before Task 41

## Goal

Close the remaining correctness, safety, and reproducibility gaps exposed by the first real-cloud acceptance and the Task-47 runtime cleanup before later beta work depends on them.

Task 47 cleans up the immediate E2E/runtime/auth scaffolding. Task 48 goes one layer deeper and proves that VibeEasy's existing development foundation behaves correctly under:

```text
real browser credential rules
concurrent requests
slow operations
timeouts and lost responses
provider partial failure
container replacement
stale local dependency state
mixed deployments
cleanup failures
misconfigured destructive test targets
```

When this task is complete, the foundation should have explicit answers to:

```text
Can two callers mutate one app concurrently?                 → no accidental overlap
Can a lock expire while the old mutation is still running?   → no
Can a client timeout before the server/provider deadline?     → no ambiguous timeout inversion
Can a lost checkpoint response lose a Git push permanently?   → no; durable state is reconciled
Can package.json/pnpm-lock change while node_modules is stale? → detected and repaired
Can a browser really authenticate REST across service origins? → proven in Playwright
Can cloud acceptance accidentally target production?          → structurally refused
Can auth/platform be different releases/environments?         → readiness/preflight catches it
Can a failed cloud test delete all debugging evidence first?   → bounded evidence captured before cleanup
Can SDK package/image versions drift independently?            → regression check fails
```

This is the final broad **distributed-runtime foundation gate**. It is not a feature task and not a generic reliability framework.

---

# Why now / dependency

Run after Task 47 because Task 47 is currently replacing provisional lifecycle/auth/Sandbox mechanics.

Run before Task 41 because testing conventions should normalize the **correct** runtime boundaries rather than freeze accidental failure semantics into folder structure and helpers.

Run before Tasks 38/40/39 and all closed-beta product work because later work will add:

```text
more agent mutations
browser sessions
D1 state
production deployments
maintenance/reconciliation
control-panel browser auth
more provider resources
```

Those features will be much harder to make correct if operation deadlines, app serialization, browser auth, environment identity, and provider reconciliation remain ambiguous.

Target order:

```text
47 runtime/E2E hardening
→ 48 distributed correctness + cloud safety
→ 41 testing architecture
→ 38 / 40 / 39
→ closed-beta product work
```

---

# Required context

Read before editing:

```text
- AGENTS.md
- docs/architecture.md
- docs/code-architecture.md
- docs/testing.md
- docs/agent-interface.md
- docs/platform-infrastructure.md
- docs/local-development.md
- docs/external-dependency-research.md
- tasks/12-real-cloud-golden-e2e.md + latest cloud evidence
- tasks/46-separate-auth-worker.md
- tasks/43-centralized-secrets-and-configuration.md
- tasks/47-cloud-e2e-runtime-hardening.md + completion report
- tasks/41-testing-architecture-and-conventions.md only to avoid stealing structural cleanup scope
- tasks/38-agent-interface-foundation.md only to avoid duplicating public-schema cleanup
- tasks/40-architecture-enforcement-and-boundary-hardening.md only to avoid duplicating broad dependency/import cleanup
```

Fast-moving external behavior is involved. Follow `docs/external-dependency-research.md` before coding.

---

# Current implementation / starting map

Inspect current code after Task 47 lands.

At minimum:

```text
# auth + HTTP/MCP
apps/auth/src/index.ts
apps/auth/src/options.ts
apps/auth/wrangler*.jsonc
apps/platform/src/http/api.ts
apps/platform/src/http/context.ts
apps/platform/src/http/session-verifier.ts
apps/platform/src/mcp/server.ts

# workspace coordination/runtime
apps/platform/src/ide/runtime.ts
apps/platform/src/ide/service.ts
apps/platform/src/ide/coordinator-client.ts
apps/platform/src/sandbox/coordinator.ts
apps/platform/src/sandbox/coordinator-lease.ts
apps/platform/src/sandbox/runtime.ts
apps/platform/src/sandbox/ide-runtime.ts
apps/platform/src/sandbox/workspace.ts
apps/platform/src/sandbox/git.ts
apps/platform/src/sandbox/files.ts
apps/platform/src/sandbox/processes.ts
apps/platform/src/sandbox/errors.ts
apps/platform/src/sandbox/operations.ts
apps/platform/src/sandbox/proxy.ts
apps/platform/src/sandbox/preview-app.ts
apps/platform/src/sandbox/container.ts

# current provider mutation/reconciliation
apps/platform/src/apps/service.ts
apps/platform/src/github/client.ts

# DB lifecycle
packages/db/src/client.ts
packages/db/src/schema/**

# image/runtime reproducibility
apps/platform/Dockerfile
apps/platform/package.json
pnpm-lock.yaml
templates/starter/**

# real cloud acceptance
tests/cloud/golden.cloud.test.ts
tests/cloud/auth-boundary.cloud.test.ts
tests/cloud/oauth.ts
tests/cloud/mcp.ts
tests/cloud/browser.ts
tests/cloud/fixtures.ts
tests/cloud/config.ts
tests/cloud/preflight.ts
tests/cloud/providers/**
vitest.cloud.config.ts
scripts/cloud-test.mjs

# environment/deployment identity
config/**
apps/auth/scripts/**
apps/platform/scripts/**
scripts/deploy*.mjs
```

Paths are starting points. Preserve newer correct code.

---

# Review findings this task owns

## 1. Real-browser REST authentication is not yet proven

The current cloud auth flow can obtain a Better Auth cookie at the auth origin and then manually attach:

```http
Cookie: ...
```

to a server-side `fetch()` sent to the platform origin.

That proves the platform can validate the cookie **if somebody supplies it**.

It does not prove a real browser will supply valid credentials across the deployed auth/platform origins under actual:

```text
Domain
SameSite
Secure
Origin/CORS
CSRF/trusted-origin
Safari/cross-site behavior where relevant
```

This is a potential false-positive in the Task-12/46 acceptance boundary.

Better Auth's current documentation explicitly warns that cross-subdomain cookies should only be enabled when necessary and that untrusted subdomains should not share the sensitive cookie domain.

The browser/control-plane session architecture must be proved now, before Task 33 builds UI assumptions on top of it.

## 2. Trusted control-plane origins and untrusted preview origins need an explicit cookie-domain invariant

Production currently has auth/API and Sandbox/preview concepts under VibeEasy-controlled hostnames.

Do not solve browser REST auth by setting a session cookie on a parent domain if that parent also contains untrusted generated-app/customer-app origins.

Lock this invariant:

```text
trusted auth/control-plane browser credentials
must not be automatically delivered to untrusted generated application origins
```

Task 27 will implement per-app preview origins. Task 48 only locks the registrable-domain/session boundary it must respect.

## 3. Real-cloud acceptance currently has insufficient destructive-target protection

Cloud acceptance receives credentials/coordinates that can:

```text
create/delete GitHub repositories
mutate PostgreSQL
start/destroy Sandbox containers
query Cloudflare provider state
```

Current config validation proves types and HTTPS shapes, but the test runner must structurally refuse production or mixed-environment targets.

A typo or copied production secret must not turn `pnpm test:cloud` into a production destructive test.

## 4. Development acceptance should exercise the same routing class as production

If production depends on stable VibeEasy-owned Custom Domains/routes while development acceptance runs only on `workers.dev`, the cloud suite can miss:

```text
same-zone routing differences
cookie/domain behavior
issuer/resource canonical URL drift
CORS/trusted-origin mistakes
Service Binding/public-origin mismatches
```

Real-cloud acceptance must exercise a topology representative of production protocol/routing behavior, even though it remains isolated from production data/resources.

## 5. ProjectCoordinator lease expiry can permit overlapping owners

Current coordinator design uses a time-limited active lease.

If an operation remains active after the lease expiration, another waiter may acquire a new lease while the old provider/Sandbox work can still be running.

The lease token is not a provider-side fencing token, so expiration alone cannot prevent stale work from continuing.

The correctness invariant is stronger than FIFO:

> Two admitted mutating operations for one app must never accidentally overlap merely because wall-clock lease time elapsed.

## 6. Coordinator wait behavior is unbounded and high-churn

The current client repeatedly polls acquisition using the coordinator-provided retry interval.

The foundation needs explicit answers for:

```text
maximum queue length
maximum acquisition wait
caller cancellation/deadline
retry/backoff/jitter
Durable Object overload errors
stale waiter cleanup
idle Durable Object storage cleanup
```

A busy app must return a bounded retryable result instead of consuming Worker/runtime budget indefinitely.

## 7. Coordinator Durable Object state can outlive useful work

The coordinator writes durable queue state. Cloudflare's current Durable Object guidance notes that Durable Object storage written in the past must be explicitly cleaned (`deleteAll()` when appropriate) if the object is intended to have no remaining durable state.

The queue must not accumulate permanent billed storage for every app/test after it becomes completely idle.

If alarms are used to prune stale waiters/leases, remember alarms are at-least-once and handlers must be idempotent.

## 8. Operation timeouts currently form an unsafe hierarchy

Current cloud MCP tool calls use a finite client timeout while some server/provider suboperations can have larger budgets (dependency materialization is one concrete example).

This creates:

```text
client gives up
→ server/provider may still be working
→ caller sees timeout
→ retry arrives
→ original side effect may still complete
```

Define one explicit hierarchy, conceptually:

```text
provider/suboperation timeout
    < application operation deadline
    < transport/client timeout
    < test harness timeout
```

with margin for response serialization/cleanup.

Do not rely on “the client probably waits long enough.”

## 9. Request cancellation is not rollback

Where current APIs provide `AbortSignal`/cancellation, propagate it when it safely saves work.

But preserve the distributed invariant:

```text
client disconnected / timeout / cancel requested
≠
provider mutation definitely did not happen
```

Unknown outcomes require inspection/reconciliation, not blind repetition.

## 10. Workspace operation retry policy must be semantic, not provider-generic

The runtime now has typed Sandbox error classification, which is good.

The next foundation step is to define recovery per operation:

```text
ensure/preparation
  safe to re-enter/reconcile

read/list
  safe to retry when work provably did not start

write exact bytes
  potentially idempotent for the same operation, but transport-loss semantics must be explicit

exec arbitrary command
  unknown outcome once admitted; never blindly replay

checkpoint
  durable Git state must be reconciled before retry/success
```

A single generic “retry provider errors” helper must not decide consequences for all operations.

## 11. `workspace.checkpoint` has a concrete partial-failure hole

Current flow conceptually does:

```text
dirty?
  yes → git add → commit → push
  no  → return local HEAD
```

Failure scenario:

```text
git commit succeeds
→ git push fails / transport result is lost before durable remote publication
→ request fails
→ retry sees clean working tree
→ retry skips push
→ returns local HEAD
```

The system can then report checkpoint success even though GitHub does not contain the checkpoint.

Checkpoint success must mean the intended durable remote branch state is verified.

The implementation should reconcile local HEAD vs remote development-branch HEAD and safely publish or report divergence.

Never force-push through an unexplained divergence.

## 12. Existing app/GitHub provisioning should be fault-injected at every side-effect boundary

`apps.create` already uses a deterministic app ID + repository identity and database idempotency record, which is a good base.

Before more provider workflows are copied from it, prove behavior for:

```text
DB app/claim created → GitHub create fails
GitHub repository created → response lost before DB repository record
DB repository record written → response lost
same idempotency key retried
same key with different input
concurrent duplicate request
```

Fix actual reconciliation gaps found by those tests without redesigning Task-25 project lifecycle semantics.

## 13. Prepared-workspace dependency validity is too coarse

The warm marker currently records that “dependencies are prepared” but not the dependency input identity.

If an agent changes:

```text
package.json
pnpm-lock.yaml
pnpm-workspace.yaml
```

`node_modules` can remain present and the prepared marker can still claim dependencies are valid.

The next `workspace.ensure` can then run the app against stale dependencies.

Prepared state must bind dependency validity to a deterministic dependency-input fingerprint (or an equivalent robust current-pinned mechanism), not directory existence/a boolean.

## 14. Prepared source identity also needs intentional semantics

A physical-generation marker should state what it proves.

At minimum distinguish:

```text
repository identity
branch identity
source hydration/prepared state
dependency-input fingerprint
runtime/image/toolchain compatibility version
```

Do not accidentally treat “this container was prepared once” as proof that every future mutation still satisfies all preparation invariants.

## 15. Workspace runtime state is not yet fully truthful

Current inspection mostly infers readiness from the expected dev-server process.

Absence of that process can mean materially different things:

```text
no physical container
container exists but was never prepared
container exists and dev server exited/crashed
workspace is preparing
workspace source exists but preview server is stopped
```

The public API need not expose all provider/internal states, but the internal model/telemetry/recovery logic must distinguish enough states to make the correct decision.

Do not claim `ready` from process existence alone if the port/HTTP application is unhealthy.

## 16. Dev-server readiness should prove useful HTTP readiness, not only an open port

A process can bind port 5173 and still return an error or incorrect app.

Use the smallest robust readiness criterion supported by the starter/runtime contract.

Do not bake a test-only DOM marker into production readiness.

## 17. Per-request `setKeepAlive(true)` has crash-leak risk

Current Sandbox keepAlive state is persistent across Sandbox Durable Object hibernation according to Cloudflare documentation.

A `try/finally` normally resets it, but an abruptly terminated Worker invocation is exactly the class of failure where application `finally` cannot be treated as a distributed guarantee.

Research whether active supervised processes already keep the container alive sufficiently for VibeEasy's use case. Prefer avoiding persistent keepAlive mutation per ordinary request if it is unnecessary.

If dynamic keepAlive remains required, add a provider-backed fail-safe so one interrupted request cannot pin a container forever.

## 18. Health and readiness are currently conflated

A route returning:

```json
{ "status": "ok" }
```

only proves the Worker can execute JavaScript.

Define distinct concepts:

```text
liveness  → this Worker process/runtime can answer
readiness → critical configured dependencies/protocol peers required for serving are compatible/reachable
identity  → service + environment + release/version, no secrets
```

Readiness must stay bounded and must not wake customer Sandboxes or make expensive GitHub mutations.

## 19. Mixed auth/platform releases should be detectable

Auth and platform deploy separately.

The cloud acceptance/preflight should know which safe release/environment each service reports and reject accidental:

```text
auth development + platform production
auth commit A + incompatible platform commit B
stale service binding target
wrong canonical issuer/resource origin
```

Do not create distributed version negotiation machinery. A safe release/environment identity is enough for this stage.

## 20. Hyperdrive/database connection ownership should be intentional

Current DB adapter constructs a `pg.Pool({ max: 1 })` and request paths explicitly end it.

Cloudflare currently recommends `node-postgres` for Hyperdrive and documents request-scoped clients because Hyperdrive owns the underlying connection pool.

Research the pinned Drizzle/node-postgres constraints and choose one simple request-scoped policy:

```text
one request/unit-of-work DB handle
clear ownership
close/release in one composition boundary
no application service manually deciding pool lifetime
```

Do not introduce a repository-wide DB abstraction/framework.

## 21. Sandbox npm package and container image must stay on the exact compatible line

The current Worker package and Dockerfile are intentionally pinned to the same Sandbox preview release.

Cloudflare explicitly requires package/image alignment and warns that mismatches can break features.

Add a deterministic repository check so a future dependency bump cannot update one without the other.

Also keep Node/pnpm/starter bootstrap inputs explicit enough that a runtime rebuild is reproducible from the repository lockfiles/config.

## 22. Failure diagnostics must be captured before destructive cleanup

A real-cloud test failure followed by perfect cleanup can erase the state needed to understand the failure.

Before teardown, capture a **bounded, redacted** failure bundle sufficient to diagnose:

```text
run id
service environment/release identity
request/operation/error IDs when available
logical app/workspace public IDs where safe
workspace internal status (not public response)
current provider generation identity only in test artifact/internal evidence
bounded dev-server logs
Git status/local HEAD/remote branch HEAD when checkpoint-related
which cleanup stages succeeded/failed
startup phase timings when relevant
```

Never capture:

```text
access tokens
session cookies
OAuth codes/verifiers
GitHub installation tokens/private keys
Sandbox access secret
DB URL/password
arbitrary unbounded customer source/log output
```

Cleanup must still run after evidence capture unless a human explicitly invokes a separately documented debug mode with bounded lifetime/cost safeguards.

---

# Locked decisions / invariants

These are not open for re-litigation during implementation:

```text
1. Task 47's explicit Sandbox destroy/lifecycle capability stays; do not regress to idle-wait cleanup.
2. Real-cloud acceptance remains destructive only against an explicitly identified non-production environment.
3. `test:cloud` must fail closed when environment identity is missing, mixed, or production.
4. Production credentials/resources are never a valid fallback for missing test/development configuration.
5. Real-browser REST authentication must be proved without manually constructing a Cookie header in the browser acceptance.
6. Sensitive human auth credentials/cookies must not be delivered automatically to untrusted generated-app origins.
7. Do not solve origin/session problems by broadening cookie scope across an unsafe parent domain.
8. MCP bearer-token verification remains local through issuer/JWKS as established by Tasks 46/47.
9. One app's mutating workspace operations must not overlap accidentally.
10. Lease expiration alone is not fencing.
11. Every queued/acquired operation has a bounded wait/deadline.
12. Provider overload/backpressure is surfaced; do not retry overload storms blindly.
13. Client/transport timeout must exceed the server/application deadline it is waiting for.
14. Unknown outcome never means safe automatic replay for an arbitrary mutation.
15. Checkpoint success means remote durable Git state is verified.
16. Provider reconciliation prefers observing stable deterministic identity over creating a second resource.
17. Dependency preparation validity is tied to dependency inputs, not merely `node_modules` existence.
18. Container-local prepared state may accelerate work but is never authoritative durable product state.
19. Public agent DTOs remain provider-neutral; provider generation/lease/fencing/debug IDs remain internal.
20. Runtime health/readiness checks must not wake customer compute.
21. Sandbox Worker package/container image stay on the same exact compatible release line.
22. Failure evidence is bounded/redacted and captured before cleanup.
23. Keep the modular monolith. No generic workflow engine, lock service, DI framework, or provider framework is introduced.
```

---

# Implementation decisions still open

Choose the smallest current-supported mechanism after research:

```text
- browser REST session transport after auth/platform separation
- exact trusted vs untrusted registrable-domain layout
- exact development/test custom-domain hostnames
- coordinator lease renewal vs non-expiring admitted-operation ownership + bounded request deadline
- whether a monotonic fencing epoch is necessary in addition to ownership renewal
- waiter notification/polling strategy
- whether Durable Object alarms are needed for stale queue cleanup
- exact operation deadline values
- exact dependency fingerprint inputs
- exact internal workspace state enum
- request-scoped pg Client vs minimal Pool shape compatible with current Drizzle/Hyperdrive
- exact safe readiness payload fields
- exact local format/location for cloud failure evidence
```

Do not leave these implicit after completion; document chosen semantics in code/tests/active docs where durable.

---

# Scope

This task includes:

```text
- browser-real human REST auth proof and session-origin decision
- trusted/untrusted domain cookie safety invariant
- production-like non-production routing for cloud acceptance
- destructive cloud-target preflight guards
- coordinator ownership/lease/deadline/backpressure correctness
- coordinator durable-state lifecycle cleanup
- application/provider/transport timeout hierarchy
- operation-specific retry/unknown-outcome/reconciliation policy
- checkpoint remote-Git reconciliation
- fault injection for current app/GitHub idempotency
- prepared dependency/source fingerprint correctness
- internal workspace state/readiness truthfulness
- keepAlive leak audit/fix
- DB/Hyperdrive request-lifetime simplification
- liveness/readiness/environment/release identity
- Sandbox package/image alignment regression check
- bounded pre-cleanup cloud failure diagnostics
- focused concurrency/lost-response/partial-failure acceptance
```

### Expected to change

```text
apps/platform/src/ide/coordinator-client.ts
apps/platform/src/sandbox/coordinator.ts
apps/platform/src/sandbox/coordinator-lease.ts
apps/platform/src/sandbox/runtime.ts
apps/platform/src/sandbox/ide-runtime.ts
apps/platform/src/sandbox/workspace.ts
apps/platform/src/sandbox/git.ts
apps/platform/src/sandbox/processes.ts
apps/platform/src/http/api.ts
apps/platform/src/http/session-verifier.ts
apps/auth/src/index.ts
apps/auth/src/options.ts only if current browser-session mechanism requires it
packages/db/src/client.ts
apps/platform/Dockerfile / package metadata checks
tests/cloud/**
focused platform/auth tests
config/**
deploy/preflight scripts needed for service environment/release identity
```

### May change if required

```text
apps/platform/src/apps/service.ts
apps/platform/src/github/client.ts
packages/db/schema only if a tiny durable environment identity/reconciliation primitive is truly required
Task-27 assumptions/docs if trusted-vs-untrusted hostname ownership changes
active architecture/testing/infrastructure docs
```

### Do not change in this task

```text
- Task 25 project/archive product semantics
- Task 27 per-app preview implementation beyond locking its domain/security invariant
- Task 28 Browser Run product feature
- Task 36 D1 checkpoint implementation
- Task 32 production deployment workflow
- Task 37 final agent-interface ergonomics
- Task 41 folder/suffix/test taxonomy cleanup
- broad Task-38 public schema redesign
- broad Task-40 dependency-boundary cleanup
```

---

# External research questions

Before coding, verify current pinned behavior from official sources/types.

## Better Auth / browser sessions

```text
1. What is the current secure supported pattern for a browser authenticated on a dedicated auth origin to call a separate API/resource Worker?
2. If cross-subdomain cookies are used, what exact Domain/SameSite/Secure/trustedOrigins rules apply?
3. What CSRF/origin protection is enforced for cookie-authenticated API requests?
4. What Safari/ITP limitation applies if auth and the browser application are cross-site rather than same-site?
5. Can the desired session flow avoid broad parent-domain cookies without creating a second identity system?
```

Official starting points:

```text
https://better-auth.com/docs/concepts/cookies
https://better-auth.com/docs/guides/dynamic-base-url
```

## Cloudflare Worker routing / Service Bindings

```text
1. Confirm the production-like development/test Custom Domain/route topology supported today.
2. Confirm Service Binding RPC lifecycle and error behavior used by Task 47's internal workspace operations.
3. Confirm local/remote binding behavior where relevant to cloud operator tooling.
```

Official starting points:

```text
https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/
https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/rpc/
https://developers.cloudflare.com/workers/local-development/bindings-per-env/
```

## Durable Objects coordination

```text
1. Confirm current storage transaction/concurrency semantics for ProjectCoordinator.
2. Confirm retryable vs overloaded Durable Object errors and recommended backoff.
3. Confirm alarm at-least-once behavior if alarms are used for stale waiter cleanup.
4. Confirm the current recommended way to delete all durable state when the coordinator is empty.
```

Official starting points:

```text
https://developers.cloudflare.com/durable-objects/best-practices/error-handling/
https://developers.cloudflare.com/durable-objects/api/alarms/
https://developers.cloudflare.com/durable-objects/best-practices/access-durable-objects-storage/
```

## Sandbox lifecycle/processes

```text
1. Confirm whether active supervised processes keep compute alive sufficiently without persistent dynamic keepAlive for ordinary VibeEasy requests.
2. Confirm listProcesses/getProcess remain observational and do not start a stopped container.
3. Confirm current unknown-outcome semantics for admitted operations.
4. Confirm package/image version compatibility requirements.
```

Official starting points:

```text
https://developers.cloudflare.com/sandbox/1-0-preview/lifecycle/
https://developers.cloudflare.com/sandbox/1-0-preview/processes/
https://developers.cloudflare.com/sandbox/1-0-preview/api/errors/
https://developers.cloudflare.com/sandbox/guides/deploy/
```

## Hyperdrive / node-postgres

```text
1. Confirm request-scoped node-postgres Client/Pool guidance with Hyperdrive.
2. Confirm current minimum node-postgres version and Drizzle compatibility.
3. Confirm which connection object lifecycle best matches Workers + Hyperdrive without isolate-global connection assumptions.
```

Official starting points:

```text
https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-drivers-and-libraries/node-postgres/
https://developers.cloudflare.com/hyperdrive/concepts/connection-pooling/
```

## MCP client deadlines/cancellation

Inspect the pinned MCP TypeScript SDK's actual request timeout/cancellation semantics. Establish whether timeout aborts only the client wait or propagates any meaningful cancellation to the server. Do not assume cancellation implies provider rollback.

Record concise implementation consequences before editing.

---

# Implementation playbook

## Milestone 1 — Make destructive cloud acceptance fail closed

### Deliverable

`pnpm test:cloud` cannot run destructive operations until the target proves it is the intended non-production acceptance environment.

### Required guard layers

Use multiple independent checks; do not trust one string comparison.

At minimum:

```text
- explicit selected environment required; no silent production fallback
- auth URL exactly matches selected committed acceptance environment
- platform URL exactly matches selected committed acceptance environment
- auth/platform readiness identity reports the expected non-production environment
- auth/platform report compatible expected release/deployment identity
- configured database/provider coordinates match the selected non-production environment contract
- test provider credentials are the test/development projection from Task 43, never production fallback
- production hostnames/environment identity cause an immediate hard failure before fixture creation
```

Remove arbitrary URL override behavior if it undermines this invariant. If override support is operationally necessary, require an explicit allowlisted acceptance target contract rather than free-form URLs.

### Validate before continuing

Deterministic tests must prove attempts to target production/mixed environments fail **before** any mutation helper is invoked.

**Gate:** no provider create/delete/start/destroy call can occur before destructive-target validation succeeds.

---

## Milestone 2 — Prove real-browser human REST authentication and lock the domain trust boundary

### Deliverable

A Playwright browser performs the actual deployed human authentication/session flow and then successfully calls an authenticated platform REST route using normal browser credential behavior.

No test code manually writes a `Cookie` header for this proof.

### Implementation direction

```text
1. Research the supported Better Auth/session architecture for separate auth + API Workers.
2. Decide the trusted control-plane cookie/session boundary.
3. Explicitly classify preview/generated-app hostnames as untrusted relative to auth credentials.
4. If cross-subdomain cookies are genuinely required, ensure untrusted preview/customer origins are outside that cookie domain.
5. Configure exact trusted origins/CORS/CSRF behavior rather than wildcarding origins.
6. Add Playwright proof for sign-in → authenticated REST.
7. Add negative browser tests for an untrusted preview origin attempting credentialed control-plane access where practical.
```

Do not introduce a second authentication system just for REST.

### Gate

The existing manual-cookie server-side smoke may remain as a narrow verifier unit if useful, but it cannot be the acceptance evidence for browser session correctness.

---

## Milestone 3 — Establish one bounded operation/deadline contract

### Deliverable

Define a small internal operation-budget contract for the current development operations.

For every operation answer:

```text
queue/acquire budget
provider/suboperation budget
application deadline
transport/client budget
unknown-outcome behavior
safe retry/reconcile behavior
```

At minimum cover:

```text
workspace.ensure
workspace.read
workspace.write
workspace.list
workspace.exec
workspace.checkpoint
apps.create current provider provisioning
```

### Required invariant

Conceptually:

```text
queue budget
+ provider/application work budget
+ response margin
< transport/client timeout
< cloud-test timeout
```

No provider suboperation may intentionally run longer than the caller's application/transport contract without durable asynchronous operation state.

Do not turn current workspace calls into a generic task system; if an operation genuinely cannot fit a synchronous bounded request, report that as a future durable-operation requirement rather than hiding it behind enormous timeouts.

### Validate before continuing

Add deterministic tests that compare declared budgets and fail if a future lower-layer timeout exceeds its caller budget.

**Gate:** remove the current timeout inversion(s).

---

## Milestone 4 — Make ProjectCoordinator ownership safe under delay, failure, and contention

### Deliverable

One app's mutating workspace operation has exactly one valid owner until the operation settles or the system has safely established that the old owner can no longer mutate.

### Required properties

```text
- bounded acquire wait
- bounded queue length / explicit busy-backoff behavior
- no accidental overlap when wall-clock lease duration expires
- cancellation/deadline-aware waiting
- no tight 500ms durable-write polling loop under contention if current code causes one
- release failure is detected/telemetry-visible
- retryable vs overloaded Durable Object errors handled according to current guidance
- stale waiters are pruned
- idle queue durable storage is fully cleaned when no durable state is needed
```

Choose the simplest correct protocol after research.

Possible tools include lease renewal/heartbeat, monotonic ownership generation/fencing where it can actually be enforced, or a different bounded ownership protocol. Do not add a generic lock service.

### Required tests

Simulate:

```text
operation duration beyond previous lease TTL
caller dies/stops renewing
lease release response lost
three+ concurrent callers
waiter cancellation/deadline
waiter expiration
Durable Object eviction/reload
retryable DO exception
overloaded DO exception
idle queue cleanup
```

The key assertion is not only FIFO. Assert that **two active mutators never overlap**.

---

## Milestone 5 — Make retry/reconciliation operation-specific

### Deliverable

Create a small explicit recovery policy at the workspace/provider boundary rather than treating all typed provider failures alike.

Conceptual matrix:

| Operation | Before-admission failure | Unknown after admission | Recovery |
| --- | --- | --- | --- |
| ensure/prepare | retry with backoff | inspect/re-enter idempotently | converge to prepared/ready |
| read/list | retry | safe re-read when no mutation | re-read |
| exact write | retry if not admitted | inspect/reapply only under the operation's exact idempotent semantics | never infer failure from timeout alone |
| exec | retry only if provably not admitted | **unknown** | inspect/report; never blind replay |
| checkpoint | retry if not admitted | inspect local + remote Git | reconcile publication |
| app repository ensure | retry if not admitted | inspect deterministic repo identity + DB record | converge without duplicate resource |

Do not expose this internal matrix as provider jargon in public schemas; Task 38/40 own final public tool metadata.

### Gate

No catch-all provider retry helper may replay arbitrary mutations solely because an error is marked `retryable`.

---

## Milestone 6 — Make checkpoint a true durable-state reconciliation operation

### Deliverable

`workspace.checkpoint` succeeds only after the remote development branch is confirmed to represent the intended checkpoint.

### Implementation direction

The exact Git commands may differ, but behavior must cover:

```text
working tree dirty
→ create at most one logical checkpoint commit
→ determine local HEAD
→ inspect remote vibeeasy/dev HEAD
→ if remote already equals intended HEAD: success
→ if remote is safely behind intended local HEAD: publish
→ verify remote result
→ if remote diverged unexpectedly: explicit conflict/reconciliation error; never force silently
```

### Required fault cases

Prove:

```text
commit fails before mutation
commit succeeds / push fails
push succeeds / response lost
push transport result unknown
retry after each failure point
remote already has intended SHA
remote diverged to an unexpected SHA
```

A retry after `commit succeeded / push failed` must not skip publication merely because `git status` is clean.

---

## Milestone 7 — Fault-inject current app/GitHub provisioning before copying the pattern

### Deliverable

Use focused deterministic/integration fault injection to prove `apps.create` + `RepositoryProvisioner.ensureRepository` converges across current side-effect boundaries.

Required cases:

```text
idempotency/app DB transaction succeeds → GitHub ensure fails
GitHub repository is created → provider response is lost
GitHub ensure succeeds → DB repository-record transaction fails
final response is lost after DB completion
same key/same request retried
same key/different request rejected
concurrent same-key requests
```

Keep deterministic external identity (`project-<internal app uuid>`) unless current code proves a better already-established invariant.

Do not redesign Task-25 lifecycle/UI semantics here. Fix only correctness/reconciliation defects found in the existing create path.

---

## Milestone 8 — Make prepared workspace validity content-aware

### Deliverable

The cheap warm path remains, but its marker proves the right things.

At minimum include/derive deterministic identity for:

```text
repository + branch
source/preparation schema version
dependency input fingerprint
runtime/bootstrap compatibility version
```

For Node starter apps, dependency fingerprint should include the relevant current package-manager inputs such as:

```text
pnpm-lock.yaml
package.json
pnpm-workspace.yaml when semantically relevant
```

If an agent changes dependency inputs, the next operation that requires installed dependencies must rematerialize them even if `node_modules` exists.

Avoid hashing the entire workspace on every operation. Compute the smallest dependency-specific fingerprint.

### Also validate

```text
package input unchanged → warm fast path
package.json changed → dependency state invalid
lockfile changed → dependency state invalid
new physical generation → marker absent → full prepare
runtime compatibility version changed → marker invalid
```

---

## Milestone 9 — Make workspace readiness and runtime lifecycle truthful

### Deliverable

Internal state/recovery logic distinguishes enough runtime states to avoid conflating:

```text
no running physical container
prepared container without dev server
dev server starting
ready HTTP app
dev server exited/crashed
provider/runtime temporarily unavailable
```

The public contract may continue to expose a smaller stable status set until Task 38 owns schema cleanup.

### Readiness

Dev-server readiness must prove the configured app server is usefully responsive, not only that a TCP port opened.

Use a generic runtime HTTP criterion, not the E2E marker.

### KeepAlive

Research current Sandbox process lifecycle and remove per-request persistent `setKeepAlive(true)` if active supervised processes/operation lifetime already provide the needed guarantee.

If dynamic keepAlive remains:

```text
- prove no request failure can pin it indefinitely;
- add a fail-safe/reset strategy at a provider-owned boundary;
- keep lifecycle policy centralized rather than toggled ad hoc by callers.
```

### Error provenance

Do not turn platform/provider observation failures into fake customer application output. For example, a failure reading runtime logs must remain a platform/runtime error signal rather than synthetic app `stderr`.

---

## Milestone 10 — Separate liveness, readiness, and service identity

### Deliverable

Auth and platform expose bounded safe operational probes with explicit semantics.

Conceptually:

```text
/health
  liveness only

/ready
  critical service readiness/compatibility

safe response metadata
  service
  environment
  release
```

Exact path/payload may follow current conventions.

### Requirements

```text
- no secrets/provider credentials
- no customer IDs
- no wake-up of Sandbox compute
- no GitHub mutation
- bounded DB/auth-peer check if included
- cloud preflight verifies auth + platform belong to the expected environment/release
- mixed environment/release is rejected before destructive tests
```

If exact same release SHA is too strict during a compatible rolling deploy, define the smallest compatibility identity that still prevents accidental mixed-target acceptance. Do not build a version-negotiation framework.

---

## Milestone 11 — Simplify DB/Hyperdrive request lifetime

### Deliverable

One documented composition boundary owns each request/unit-of-work database handle.

Research current Drizzle + `pg` + Hyperdrive behavior and choose the simpler supported model.

Prefer conceptually:

```text
request begins
→ create request-scoped DB client/handle
→ application services share it
→ close/release once
```

Cloudflare currently documents that Hyperdrive itself owns underlying connection pooling and shows request-scoped node-postgres clients.

Do not preserve a local `Pool` abstraction merely because Node servers commonly use one if it adds no value in Workers.

### Required tests

Prove:

```text
successful request closes/releases handle
thrown service error closes/releases handle
auth handler closes/releases handle
MCP handler closes/releases handle
no service closes a shared handle it does not own
```

Do not redesign all repository persistence abstractions.

---

## Milestone 12 — Enforce Sandbox package/image/bootstrap compatibility

### Deliverable

Add a deterministic check that fails when:

```text
apps/platform/package.json @cloudflare/sandbox version
!=
Dockerfile cloudflare/sandbox container binary/image version
```

according to Cloudflare's current compatible release-line rules.

Also verify the container's important bootstrap inputs are repository-pinned/reproducible:

```text
Node major/exact image policy
pnpm version
starter lockfile prefetch inputs
Sandbox runtime binary version
```

Do not introduce an image build system. A small repository check is sufficient.

---

## Milestone 13 — Capture failure evidence before teardown

### Deliverable

`CloudAcceptanceWorld` (or the post-Task-47 equivalent) captures bounded/redacted diagnostic evidence before it destroys resources on failure.

Keep the golden test readable; evidence collection belongs to fixture/provider support.

### Evidence examples

```text
run ID
safe service/environment/release identity
Request-Id / Operation-Id / Error-Id surfaced by failed responses
app/workspace public identity where safe
current logical workspace status
provider generation ID only in private test artifact/log
bounded process/dev-server status/log tail
Git local HEAD / remote dev-branch HEAD / dirty flag for checkpoint failures
phase timings
cleanup stage outcomes
```

### Security gate

Add tests/redaction rules preventing known credential types from entering the evidence output.

Cleanup still executes after capture.

---

## Milestone 14 — Prove concurrency and failure semantics at real-cloud boundary

### Deliverable

Keep Task 12's golden path, then add the **smallest** real-cloud acceptance that proves the distributed invariants which local fakes cannot prove.

At minimum consider:

```text
multiple concurrent `workspace.ensure` calls for one app converge to one usable dev server
bounded contention does not create overlapping mutation
explicit Sandbox destruction + immediate ensure obeys backoff/recovery contract
browser-real REST auth works on deployed origins
service preflight rejects mixed/production identity
checkpoint remote branch equals reported checkpoint SHA
```

Do not create a giant chaos suite. Provider fault injection that can be deterministic belongs in local/integration tiers; real cloud proves only provider/runtime semantics unavailable locally.

---

# Cross-cutting implementation rules

```text
- correctness before convenience: no false-positive acceptance shortcuts
- observe/reconcile durable state before replaying uncertain mutations
- no force push as reconciliation
- no timeout increase used as a substitute for a deadline model
- no infinite waiting on per-app coordination
- no generic retry wrapper for all side effects
- no test-only public control endpoint
- no parent-domain auth cookie shared with untrusted generated-app origins
- no free-form cloud-test target override that can silently become production
- no provider IDs added to public agent responses
- no hidden test retention mode that leaves resources running indefinitely
- no new generic workflow/lock/provider framework
```

---

# Failure / recovery cases to implement

Required important cases:

```text
browser signed in at auth but platform credential transport misconfigured
untrusted preview origin attempts credentialed control-plane access
cloud test points at production hostname
cloud test mixes auth dev + platform prod
cloud test DB coordinate mismatches selected environment
operation waits behind lock beyond queue deadline
lease owner exceeds old lease duration
owner request dies while provider work may continue
Durable Object overloaded vs retryable transport error
release response lost
pnpm install exceeds application budget
MCP/client timeout fires near server deadline
write/exec/checkpoint provider transport result unknown
checkpoint commit succeeds but push fails
checkpoint push succeeds but response is lost
GitHub repository creation succeeds but provider response is lost
dependency file changes with existing node_modules
prepared marker from incompatible runtime version
container exists but dev server exited
port opens but HTTP app is not ready
request dies after setting keepAlive
DB query throws before request cleanup
Sandbox package/image version mismatch
primary cloud failure + cleanup failure
```

---

# Tests

Add the smallest test at the lowest-cost faithful boundary.

Required deterministic/focused coverage:

```text
- destructive cloud preflight rejects production/mixed targets before mutation
- browser session configuration/trusted-origin rules where deterministic
- operation deadline hierarchy contract
- coordinator no-overlap under lease-duration overrun
- bounded queue/backpressure/cancellation
- coordinator storage cleanup when idle
- operation-specific Sandbox failure mapping
- checkpoint local/remote reconciliation fault matrix
- apps.create/GitHub provisioning fault matrix
- dependency fingerprint invalidation
- prepared-runtime version invalidation
- internal workspace readiness-state transitions
- keepAlive fail-safe/removal semantics
- DB handle ownership/closure
- Sandbox package/image version alignment
- diagnostics redaction
```

Required browser/real-cloud evidence:

```text
- actual Playwright browser auth → authenticated platform REST
- same deployed OAuth/MCP flow remains green
- production/mixed target is refused by preflight
- concurrent same-app ensure converges safely
- explicit destroy → immediate recovery succeeds without overlap
- reported checkpoint SHA equals real remote GitHub branch SHA
- failure/cleanup path produces bounded evidence when intentionally exercised
```

`corepack pnpm check` must remain independent of external SaaS.

---

# Verification ladder

Run narrow deterministic tests first according to the actual post-Task-47 script names.

Conceptually:

```bash
# coordinator/deadline/reconciliation/runtime focused tests
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm --filter @vibeeasy/platform test:integration

# auth/browser config focused tests
corepack pnpm --filter @vibeeasy/auth test

# repository architecture/config/version checks
corepack pnpm config:scan
# plus exact new alignment/deadline checks if separate

# full deterministic gate
corepack pnpm check
```

Then explicitly configured real cloud:

```bash
corepack pnpm test:cloud
```

A skipped cloud/browser/provider assertion is not a Task-48 pass.

---

# Documentation impact

Update only durable active contracts that actually change, likely:

```text
- docs/architecture.md
- docs/code-architecture.md
- docs/platform-infrastructure.md
- docs/local-development.md
- docs/testing.md
- docs/agent-interface.md only if current public retry/outcome semantics must be clarified before Task 38
```

Document durable rules, not temporary benchmark numbers.

Important durable rules likely include:

```text
trusted vs untrusted origin/cookie boundary
operation deadline ownership
app mutation serialization invariant
checkpoint durability definition
cloud acceptance environment safety
liveness vs readiness semantics
request-scoped DB ownership
Sandbox package/image lockstep
```

---

# Acceptance criteria

Task 48 is complete only when all applicable statements are observably true:

- [ ] real browser authentication can reach an authenticated platform REST route without a test manually injecting the session cookie;
- [ ] the human-auth credential/session design cannot automatically expose the sensitive credential to untrusted generated-app origins;
- [ ] acceptance uses a production-representative routing/origin class while remaining isolated from production data/resources;
- [ ] `test:cloud` fails before any mutation when pointed at production, a mixed environment, or an unidentified target;
- [ ] auth/platform acceptance services expose safe environment/release identity sufficient to detect mixed targets;
- [ ] liveness and readiness have distinct documented semantics;
- [ ] no readiness probe wakes customer Sandbox compute or mutates GitHub;
- [ ] one app cannot have two admitted mutating workspace operations overlap because an old lease expired;
- [ ] coordination waiting/queueing is bounded and overload/backpressure is explicit;
- [ ] stale coordinator waiters/state are cleaned and idle Durable Object storage does not leak indefinitely;
- [ ] operation/provider/application/client/test timeout hierarchy is explicit and mechanically checked;
- [ ] no current lower-layer operation intentionally outlives the transport waiting for it;
- [ ] operation retry/recovery semantics are explicit per consequence, not generic provider retry;
- [ ] arbitrary `workspace.exec` is never blindly replayed after an unknown outcome;
- [ ] checkpoint success means the intended SHA is verified on the remote development branch;
- [ ] checkpoint retry after commit-success/push-failure publishes or explicitly reports conflict rather than returning an unpublished local SHA;
- [ ] checkpoint lost-response retry does not create a duplicate logical commit;
- [ ] current app/GitHub create path is proven against partial failure/lost-response/concurrent retry without duplicate provider resources;
- [ ] dependency input changes invalidate prepared dependency state even when `node_modules` exists;
- [ ] prepared marker compatibility includes an explicit runtime/preparation schema version;
- [ ] internal workspace state distinguishes enough runtime conditions for correct recovery;
- [ ] ready workspace means the dev server is usefully HTTP-ready, not merely process/port-present;
- [ ] per-request keepAlive cannot remain permanently pinned after an interrupted Worker request, or dynamic keepAlive has been removed where unnecessary;
- [ ] provider/platform errors are not disguised as customer app stdout/stderr;
- [ ] DB/Hyperdrive handle lifetime is request/unit-of-work scoped, simple, and closed/released by its owner;
- [ ] Sandbox npm package and container image version compatibility is checked deterministically;
- [x] cloud failure evidence is captured before cleanup, bounded, and redacted;
- [x] cleanup still runs after evidence capture;
- [ ] focused tests pass;
- [ ] `corepack pnpm check` passes;
- [ ] complete configured real-cloud acceptance passes on the hardened foundation;
- [ ] docs impact is handled;
- [ ] no unrelated feature work or framework-heavy refactor is included.

---

# Stop condition

Stop when the current VibeEasy development foundation is safe under concurrency, timeout, lost-response, browser-origin, provider-partial-failure, and destructive-test misconfiguration scenarios and all acceptance criteria are proven.

Do not turn Task 48 into:

```text
a production deployment workflow
a generic distributed job system
a general lock service
a new test framework
a browser-observation product feature
a D1 persistence implementation
a final public agent API redesign
```

If a future product operation requires durable asynchronous orchestration beyond the bounded synchronous model proven here, record that requirement for the owning later task rather than inventing it preemptively.

---

# Non-goals

```text
- No weakening of Task 12/47 cloud fidelity.
- No broad cross-subdomain cookie on a domain containing untrusted generated apps.
- No production cloud-test mode.
- No force-push checkpoint recovery.
- No retry-everything provider policy.
- No unlimited coordinator wait/queue.
- No provider IDs in public results for debugging.
- No implementation of Task 27 per-app origins beyond its required trust-domain invariant.
- No Task 25 project lifecycle redesign.
- No Task 36 D1 snapshot implementation.
- No Task 32 deployment orchestrator.
- No Task 41 folder/test naming cleanup.
- No generic DI/repository/provider/workflow framework.
```

---

# Completion report

Report exactly:

```text
Implemented:
Research:
Concurrency/deadline invariants:
Browser auth/domain evidence:
Provider reconciliation evidence:
Cloud safety evidence:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
