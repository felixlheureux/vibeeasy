# Task 144 — Browser quota ledger lifecycle hardening

**Priority:** P0

## Task-size gate

One dominant outcome:

> Keep the Task-80 user-scoped SQLite Durable Object architecture, but make its lifecycle/config semantics truthful and mechanically atomic before Browser Session Quota is considered complete.

This is a required closeout child of Task 80. Do not replace the quota ledger with PostgreSQL or a generic quota framework.

## Why this task exists

Task 80 chose a sound coordination model:

```text
Task 71 / ProjectCoordinator
→ exactly one logical Browser Run session per Project

Task 80 / BrowserQuotaLedger
→ one user-scoped Durable Object
→ embedded SQLite
→ enforces the cross-Project per-user active Browser Run cap
```

That storage choice is intentional:

- Browser Run ownership is ephemeral provider/runtime coordination, not durable VibeEasy business state.
- PostgreSQL remains authoritative for durable product state such as Projects and Deployments.
- A user-scoped Durable Object is the atomic coordination unit for cross-Project Browser Run capacity.
- Cloudflare recommends SQLite-backed Durable Objects for new namespaces; new DO namespaces increasingly require the SQLite backend.

The remaining issues are lifecycle/config correctness, not the choice of SQLite.

## Required context

Read:

```text
tasks/30-closed-beta-quotas-and-guardrails.md
tasks/71-browser-session-and-open-close.md
tasks/78-beta-quota-policy-foundation.md
tasks/79-project-creation-quota.md
tasks/80-browser-session-quota.md
tasks/81-deployment-concurrency-quota.md
docs/architecture.md
docs/code-architecture.md
docs/testing.md
docs/configuration.md
apps/platform/src/browser/quota.ts
apps/platform/src/browser/service.ts
apps/platform/src/browser/cloudflare-runtime.ts
apps/platform/src/sandbox/coordinator.ts
packages/config/src/policy.ts
apps/platform/wrangler.jsonc
```

Re-check current official Cloudflare docs before implementation:

```text
https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/
https://developers.cloudflare.com/durable-objects/best-practices/access-durable-objects-storage/
https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/
https://developers.cloudflare.com/browser-run/limits/
https://developers.cloudflare.com/browser-run/reference/browser-binding-api/
```

## Locked architecture

Do not reopen these decisions:

```text
Durable business state
→ PostgreSQL

Per-Project browser session identity/lifecycle
→ ProjectCoordinator Durable Object

Cross-Project per-user active browser quota
→ one BrowserQuotaLedger Durable Object per authenticated user

BrowserQuotaLedger persistence
→ SQLite-backed Durable Object storage

Provider runtime
→ Cloudflare Browser Run
```

Do not introduce:

```text
PostgreSQL browser_slots table
global singleton quota DO
process-global counter
provider history as ownership truth
generic reusable quota service/framework
billing/entitlement concepts
```

## Current implementation to preserve

The existing ledger shape is good:

```text
browser_slots
  project_id   PRIMARY KEY
  generation   NOT NULL
  session_id   NULL until provider acquire is published
  claimed_at   NOT NULL
```

Keep:

- one row per Project claim inside the user-scoped ledger;
- generation-fenced publish/release;
- reserve before provider acquire;
- provider acquire success before local publication;
- provider close/reconciliation on publication failure;
- no random healthy-session eviction;
- only definitely dead sessions free capacity;
- unknown liveness fails closed.

## Required correction 1 — derive abandoned-claim expiry from canonical Browser Run timing

### Current problem

Task 80 currently has a hard-coded:

```ts
const ABANDONED_CLAIM_MS = 20 * 60_000;
```

The comment derives this from an assumed provider maximum inactivity window.

That is not an acceptable correctness invariant:

- current Browser Run documentation has changed over time;
- current Browser Binding API permits keep-alive values up to 1,200,000 ms;
- VibeEasy already owns `RuntimeConfig.browser.sessionIdleTimeoutMs`;
- a pending claim must never be reclaimed while the unknown provider acquisition could still represent a live Browser Run session.

### Required design

Pending claim retention must derive from the canonical configured browser timing, not a duplicated provider constant.

Preferred shape:

```text
abandonedClaimTtlMs
=
RuntimeConfig.browser.sessionIdleTimeoutMs
+ bounded internal reconciliation grace
```

The grace is a code/runtime policy for uncertain acquire/publication latency, not a copy of a Cloudflare plan limit.

Do not add another raw environment variable solely for this timeout unless there is a demonstrated operator need.

If the exact provider contract means an unknown successful acquire can outlive `sessionIdleTimeoutMs`, model that explicitly and document the source.

### Safety invariant

```text
claim may be auto-reclaimed
ONLY after no provider session created by that claim can still be alive
under the configured VibeEasy Browser Run lifecycle contract
```

If that cannot be proven from time alone, do not time-reclaim a published/possibly-published session; require liveness reconciliation.

## Required correction 2 — lock the actual quota scope in Task 80/docs

Task 80 still describes quota scope and guard ownership as open decisions even though implementation chose them.

Make the contract explicit:

```text
per Project:
  exactly one logical Browser Run session
  enforced structurally by Task 71 + ProjectCoordinator

per user:
  maxActiveSessionsPerUser
  enforced by BrowserQuotaLedger(userId)

provider/account:
  Cloudflare ceiling/rate limit
  separate from VibeEasy product quota
```

The BrowserQuotaLedger is intentionally user-scoped, not workspace-scoped.

If product requirements later become workspace/team based, that is a product-model change and a separate task.

## Required correction 3 — make maxActiveSessionsPerProject truthful

### Current problem

Task 78 currently exposes:

```text
maxActiveSessionsPerProject
maxActiveSessionsPerUser
```

but the browser architecture supports exactly one logical session per Project.

A deploy-time value of:

```text
maxActiveSessionsPerProject = 2
```

would be accepted by policy while having no effect.

That is misleading configuration.

### Preferred fix

Remove `maxActiveSessionsPerProject` as an operator-tunable quota and treat:

```text
one active logical session per Project
```

as an immutable architecture/product invariant.

Then retain only the real tunable product safety limit:

```text
maxActiveSessionsPerUser
```

Update:

```text
QuotaPolicySchema
DEFAULT_QUOTA_POLICY
POLICY_ENV_KEYS
generated/deploy config
docs/configuration.md
tests
Task-78/Task-80 active documentation where needed
```

If removal would create excessive compatibility churn, the temporary acceptable alternative is:

```text
validate maxActiveSessionsPerProject === 1
```

and explicitly document it as non-tunable until a future multi-session Project design exists.

Do not leave a numeric knob that claims to control unsupported behavior.

## Required correction 4 — make the SQLite quota critical section explicit

### Current behavior

`claim()` performs synchronously:

```text
DELETE expired pending claims
SELECT count(*)
INSERT new claim
```

inside one Durable Object method with no intervening `await`.

Cloudflare's SQLite DO storage model already provides strong consistency and automatic transactional behavior for synchronous storage sequences without intervening awaits.

Even so, this sequence is the actual hard quota invariant.

### Required implementation

Wrap the claim critical section in:

```ts
this.ctx.storage.transactionSync(() => {
  // reclaim eligible pending claims
  // count current slots
  // insert generation-fenced claim
});
```

Reasons:

- makes atomicity obvious to reviewers;
- protects against future refactors that insert additional logic;
- maps directly to Cloudflare's supported SQLite transaction primitive;
- rollback is explicit if the callback throws.

Do not use raw SQL `BEGIN TRANSACTION`; Cloudflare explicitly requires the Storage transaction APIs.

Keep the transaction synchronous and provider-free.

## Required correction 5 — preserve dead vs unknown liveness semantics

The current Cloudflare Browser Runtime behavior is correct and must remain:

```text
Browser Run 404 / 410
→ definitely dead
→ alive() returns false
→ ledger generation may be released

provider timeout / transport / unexpected provider error
→ liveness unknown
→ throw canonical provider/runtime error
→ do NOT release quota
```

At capacity:

```text
known dead
→ release exact generation

known alive
→ count remains

unknown
→ fail closed
→ count remains
```

Do not change `alive()` into a boolean catch-all.

## Required correction 6 — failure compensation remains generation-fenced

Preserve and prove:

```text
claim succeeds
provider acquire is definitively rejected (for example, 429)
→ release exact pending generation

provider acquire outcome is unknown
→ retain exact generation until reconciliation proves no live session

provider acquire succeeds
quota publish fails
provider close succeeds
→ release exact generation

provider acquire succeeds
local publication fails
provider close fails/unknown
→ retain ledger ownership
→ do not free capacity until liveness proves dead

old close/release races a replacement
→ old generation cannot delete replacement generation
```

No database/provider transaction spans are allowed.

## SQLite/DO rationale to document

Update active architecture docs so SQLite is not mistaken for another product database.

Use wording equivalent to:

```text
BrowserQuotaLedger uses the private SQLite storage embedded in a user-scoped
Durable Object. It is ephemeral distributed coordination state, not VibeEasy's
durable business database. PostgreSQL remains the source of truth for durable
Project/deployment/business state.
```

This distinction should be explicit in `docs/code-architecture.md` and/or `docs/architecture.md`.

## Tests

### Runtime/DO tests

Prove:

```text
12 parallel claims at user limit 2
→ exactly 2 succeed

DO eviction/restart
→ claims persist

wrong generation release
→ no effect

matching generation release
→ capacity freed

pending claim before expiry
→ retained

pending claim after derived expiry
→ reclaimed

expiry calculation changes with RuntimeConfig browser session timing
→ no hidden fixed provider constant

claim transaction throws
→ no partial cleanup/count/insert state
```

### Service tests

Prove:

```text
healthy same-Project reuse
→ no quota claim
→ no provider acquire

full ledger + one definitively dead session
→ releases dead generation
→ claim succeeds

full ledger + liveness unknown
→ no release
→ no new provider acquire

product cap reached
→ browser.quota_exceeded
→ zero provider acquire

provider 429
→ provider.rate_limited
→ product ledger remains correct

acquire/publication/close compensation
→ no false free slot
```

### Config tests

Prove either:

```text
preferred:
maxActiveSessionsPerProject removed from tunable policy

or temporary:
any value other than 1 fails policy validation
```

## Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm config:scan
corepack pnpm check:architecture
corepack pnpm check
```

Then run the explicit Browser Run boundary smoke if provider credentials are available.

## Prohibited shortcuts

Do not:

```text
- replace BrowserQuotaLedger with PostgreSQL;
- store browser quota in the Project row;
- add a global quota DO;
- rely on provider history as VibeEasy quota truth;
- free capacity on any provider error;
- copy a provider maximum timeout into another magic constant;
- make one-session-per-Project look operator-configurable;
- hold a transaction across Browser Run API calls;
- add alarms/cleanup scheduling here unless time-only pending-claim recovery cannot be proven safe;
- broaden this into Task 105 maintenance cleanup.
```

## Acceptance criteria

- [x] user-scoped SQLite BrowserQuotaLedger remains the quota owner;
- [x] pending-claim expiry derives from canonical browser lifecycle timing plus explicit bounded grace;
- [x] no fixed provider maximum is duplicated as quota correctness logic;
- [x] quota scope is locked as one logical session/Project + configured sessions/User;
- [x] per-Project session multiplicity is no longer a misleading tunable number;
- [x] claim cleanup/count/insert runs in an explicit synchronous SQLite storage transaction;
- [x] definitely-dead vs unknown provider liveness remains fail-closed;
- [x] acquisition/publication/close compensation remains generation-fenced;
- [x] PostgreSQL remains uninvolved in ephemeral browser quota accounting;
- [x] focused config/runtime/service tests pass;
- [x] `corepack pnpm check` is green.

## Stop condition

Stop when Task 80's chosen architecture is truthful, explicit, and safe under timing/config/provider uncertainty.

Do not add generic quota abstractions, scheduled cleanup, billing, or workspace/team quota redesign.

## Completion report

Report exactly:

```text
SQLite DO architecture retained:
Quota scope:
Pending-claim TTL derivation:
Per-Project policy cleanup:
transactionSync proof:
Dead-vs-unknown liveness proof:
Generation fencing proof:
Config changes:
Focused tests:
Full checks:
Cloud/provider evidence:
Docs updated:
Deviations:
Follow-ups intentionally deferred:
```
