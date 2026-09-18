# VibeEasy Migration Guide

## Objective

Migrate the existing VibeEasy implementation to the newly locked architecture **without rewriting the working control plane**.

The target architecture is:

```text
Human / Agent
     │
 REST / MCP
     │
Go application services
     │
PostgreSQL
     │
Durable operations + explicit Go workflows
     │
Capability-oriented provider adapters
     │
     ├── Cloudflare Sandbox → checks / builds / previews
     ├── Workers for Platforms → deployed apps
     ├── R2 → durable object storage
     └── D1 → SQLite database for App Standard v1
```

The migration must preserve these rules:

```text
source is truth
preview is experimentation
artifact is reproducibility
deployment is reality
```

and:

```text
source edit != execution
```

Creating a revision must never automatically start, wake, or update a preview.

---

# 1. Do Not Rewrite the Existing Backend

Keep the existing:

```text
Go control plane
PostgreSQL
Bun
Goose
transactional outbox
SQS production transport
PostgreSQL dev queue
durable operations
fenced leases
explicit Go workflows
provider adapters
```

Do not migrate to:

```text
Node
Cloudflare Workflows
Durable Objects as control-plane state
D1 as control-plane state
```

as part of this work.

Cloudflare Workflows may remain an experiment, but it is **not** the execution architecture.

The existing deployment workflow should remain the model for durable multi-step operations.

Do not generalize it into a workflow DSL.

---

# 2. Implement Durable Source Workspaces First

Create:

```text
internal/source/
```

Suggested shape:

```text
internal/source/
├── model.go
├── database.go
├── service.go
├── storage.go
├── api.go
└── *_test.go
```

Do not introduce unnecessary repository/service interfaces.

The domain needs to represent:

```text
src_  source workspace
rev_  immutable source revision
```

## Database migration

Add something conceptually like:

```text
00011_create_source_workspaces_and_revisions.sql
```

with:

```text
source_workspaces

id
app_id
head_revision_id
created_at
updated_at
```

and:

```text
source_revisions

id
source_workspace_id
parent_revision_id
content_hash
storage_key
message
created_by
created_at
```

Important invariants:

```text
one source workspace per app initially

revision immutable after creation

head_revision_id identifies current editable head

parent_revision_id preserves history

revision always points to durable source content
```

Do not store editable source only inside a Sandbox.

---

# 3. Use Simple Durable Source Storage

Do not make Git the internal source engine.

The domain should expose:

```text
source.list
source.read
source.search
source.apply_changes
source.diff
source.history
```

independent of how revision contents are physically stored.

For MVP, use:

```text
PostgreSQL
→ source/revision metadata

durable object storage
→ immutable revision contents
```

R2 is a reasonable first object-storage implementation because it already belongs to the launch infrastructure.

This is a controlled provider boundary, not a promise that source storage can be switched instantly.

Git remains interoperability:

```text
clone
push
GitHub sync
export/import
```

not the domain model.

Cloudflare Artifacts should remain an experiment.

---

# 4. Implement `source.apply_changes` Atomically

The primary source mutation is an atomic changeset:

```json
{
  "base_revision_id": "rev_...",
  "message": "Add note completion state",
  "changes": [
    {
      "op": "write",
      "path": "src/components/Note.tsx",
      "content": "..."
    },
    {
      "op": "delete",
      "path": "src/old.ts"
    }
  ]
}
```

Flow:

```text
load source workspace
        ↓
authorize actor
        ↓
verify base_revision_id == head_revision_id
        ↓
materialize base revision
        ↓
apply changes in isolated temporary workspace
        ↓
validate paths / normalize archive
        ↓
calculate content hash
        ↓
persist immutable revision content
        ↓
BEGIN
  insert rev_
  conditionally advance source head
  insert audit/outbox state as required
COMMIT
```

If another actor moves the source head first:

```text
SOURCE_REVISION_CONFLICT
```

Do not silently merge.

Do not silently retry against the newer revision.

The agent must inspect/rebase its intended changes.

### Remote storage transaction rule

Do not hold the PostgreSQL transaction open while uploading revision content.

Persist the immutable object first.

Then use a conditional database transaction to install it as the new revision.

If the conditional transaction loses a race, the unreferenced object can later be garbage-collected.

---

# 5. Source Changes Must Have No Preview Side Effect

This is a hard invariant.

Bad:

```text
source.apply_changes
→ rev_43
→ automatically wake preview
→ synchronize files
```

Good:

```text
source.apply_changes
→ rev_43
→ done
```

The workspace may progress:

```text
rev_40
→ rev_41
→ rev_42
→ rev_43
```

while an existing preview continues executing:

```text
rev_40
```

Nothing is wrong with that.

The agent decides when the code is coherent enough to execute.

---

# 6. Implement the Preview Domain

Create:

```text
internal/previews/
```

Suggested shape:

```text
internal/previews/
├── model.go
├── database.go
├── service.go
├── workflow.go
├── runtime.go
├── api.go
└── *_test.go
```

Add:

```text
00012_create_previews.sql
```

Conceptual resource:

```text
previews

id
app_id
source_workspace_id

desired_revision_id
current_revision_id

status
last_error_code

access_policy

sync_generation

created_at
last_activity_at
expires_at
```

Statuses:

```text
starting
ready
syncing
error
stopping
stopped
```

Access policies:

```text
private
shareable
public
```

`private` is the default.

---

# 7. Preview Revision Selection Is Explicit

Expose:

```text
preview.start
preview.inspect
preview.set_revision
preview.reset
preview.restart
preview.stop
```

### `preview.start`

Conceptually:

```text
preview.start(
    app_id,
    revision_id,
    idempotency_key
)
```

creates/resumes the preview and explicitly selects a revision.

### `preview.set_revision`

Conceptually:

```text
preview.set_revision(
    preview_id,
    revision_id,
    idempotency_key
)
```

means:

> Execute this exact durable revision in this preview.

Flow:

```text
validate revision belongs to preview workspace
        ↓
create op_
        ↓
desired_revision_id = selected rev_
        ↓
outbox
        ↓
worker
        ↓
PreviewRuntime
        ↓
runtime ready
        ↓
current_revision_id = selected rev_
```

The workspace head is irrelevant.

If:

```text
workspace head = rev_48
preview desired = rev_44
preview current = rev_44
```

the preview is healthy.

---

# 8. Preserve Desired vs. Observed State

Keep:

```text
desired_revision_id
current_revision_id
```

But their meaning is:

```text
desired_revision_id
= revision explicitly selected for the preview

current_revision_id
= revision actually confirmed running
```

Not:

```text
desired_revision_id
= source workspace head
```

If the runtime is unavailable:

```text
desired = rev_44
current = rev_40
status = error / syncing
```

Source editing must remain fully operational.

When the runtime recovers, reconcile to:

```text
rev_44
```

even if source head has since reached:

```text
rev_50
```

---

# 9. Fence Preview Runtime Mutations

Database operation leases alone do not prevent a stale provider request from mutating an external Sandbox after its lease has expired.

Preview synchronization therefore needs its own stale-command protection.

Pass enough state through the runtime boundary to identify the requested transition:

```go
type SyncRevisionRequest struct {
    PreviewID              uuid.UUID
    ExpectedRevisionID     uuid.UUID
    TargetRevisionID       uuid.UUID
    Generation             int64
}
```

Exact type names are not important.

The invariant is.

An older synchronization attempt must never be able to overwrite a newer selected revision.

Conceptually:

```text
generation 10 → rev_42
generation 11 → rev_44
```

If generation 11 has become authoritative, a late generation 10 command must be rejected or rendered harmless.

Do not rely solely on:

```text
SQS ordering
worker lease expiration
request timing
```

for this guarantee.

---

# 10. Keep `PreviewRuntime` Domain-Oriented

The preview domain owns a narrow capability such as:

```go
type Runtime interface {
    Start(...)
    SyncRevision(...)
    Inspect(...)
    Reset(...)
    Restart(...)
    Stop(...)
}
```

Do not expose:

```text
Cloudflare container IDs
Sandbox SDK types
Durable Object IDs
provider URLs
provider errors
```

to `internal/previews`.

Provider-specific code belongs below:

```text
internal/providers/cloudflare/
```

---

# 11. Implement Cloudflare Sandbox as the First Preview Runtime

The initial implementation may use:

```text
Go control plane
     │
     │ authenticated HTTP
     ▼
VibeEasy Sandbox Bridge Worker
     │
     ▼
@cloudflare/sandbox
     │
     ▼
Cloudflare Sandbox
```

The TypeScript bridge must stay thin.

It may own:

```text
Sandbox SDK interaction
filesystem transfer
process start/stop
port exposure
provider-specific lifecycle
provider errors
provider IDs
```

It must not own:

```text
authorization
workspace ownership
idempotency
revision selection
preview state machine
operation state
business rules
billing
```

Those remain in Go.

---

# 12. Share Sandbox Mechanics, Not Domain Models

Checks, builds, and previews may eventually use the same provider machinery:

```text
Cloudflare Sandbox
```

But do not create a generic platform concept called:

```text
SandboxJob
```

and force everything through it.

They mean different things.

```text
CHECK
short-lived validation
no durable deployable result required

BUILD
short-lived execution
exact immutable rev_
produces art_

PREVIEW
longer-lived development runtime
explicit selected rev_
disposable development data
```

Reuse low-level provider mechanics only.

---

# 13. Add the Build Domain

Create:

```text
internal/builds/
```

and:

```text
00013_create_builds.sql
```

A build represents:

```text
bld_
→ exact rev_
→ isolated execution
→ art_
```

Suggested core state:

```text
id
app_id
source_revision_id
status
operation_id
created_at
started_at
completed_at
error_code
```

The normal remote build flow becomes:

```text
builds.create(rev_43)
        ↓
bld_
        ↓
isolated Sandbox runner
        ↓
pnpm install --frozen-lockfile
        ↓
build/package
        ↓
validated artifact
        ↓
art_
```

Do not make the agent manually:

```text
tar
base64
upload
finalize
```

as the normal remote workflow.

Those lower-level artifact APIs can remain useful internally/debugging.

---

# 14. Preserve Existing Artifact and Deployment Work

Do not replace the working `internal/artifacts` or `internal/deployments` slices.

Integrate the new provenance chain into them:

```text
dep_
 ↓
art_
 ↓
bld_
 ↓
rev_
```

Existing artifacts may temporarily exist without a build association for backwards compatibility.

For managed remote builds, require the complete provenance chain.

The existing deployment workflow remains responsible for:

```text
artifact validation
resource resolution
migration execution
WfP deployment
health verification
operation state
provider reconciliation
```

Do not move these business rules into the Sandbox bridge.

---

# 15. Keep Current Deployment Safety Semantics Honest

App Standard v1 currently has:

```text
upload Worker
        ↓
Worker becomes live
        ↓
GET /health
        ↓
record verification/failure
```

That is post-deployment verification.

Do not pretend it is candidate-before-activation deployment.

The later safe-release model is:

```text
build exact rev_
        ↓
candidate runtime
        ↓
compatible migrations
        ↓
private candidate probe
        ↓
activate
        ↓
retain previous target
```

But do not implement routing storage yet.

---

# 16. Leave Release-Routing Technology Undecided

Define guarantees first.

The safe-release contract must eventually answer:

```text
What happens to new requests during activation?

Can existing requests finish on the previous deployment?

How quickly must routing converge?

What happens if activation fails?

What state is authoritative if the control plane crashes?

How is an ambiguous provider result reconciled?

What exactly does rollback change?
```

Only after those are answered and tested should the implementation choose between:

```text
Durable Objects
KV
dispatcher configuration
another Cloudflare primitive
future VibeEasy routing infrastructure
```

Do not introduce a per-request Durable Object lookup simply because it is available.

Do not promise immediate global switching using eventually consistent infrastructure unless measured behavior satisfies the contract.

---

# 17. Keep Database Identity Separate From Database Implementation

The application model should distinguish:

```text
logical resource
engine
provider
```

Example:

```text
logical resource:
primary_database

engine:
sqlite

provider:
D1
```

Future:

```text
logical resource:
primary_database

engine:
postgres

provider:
managed provider selected by VibeEasy
```

For Standard v1, continue using D1/SQLite.

Do not implement PostgreSQL yet unless a real app requires it.

But keep database code localized:

```text
src/db/
src/server/services/
migrations/
```

Avoid:

```text
env.DB.prepare(...)
```

spread throughout route handlers.

SQLite → PostgreSQL is a real migration, not a provider configuration flip.

---

# 18. Do Not Build a Generic Database API

Do not create:

```text
DatabaseProvider.Query(...)
UniversalSQLDatabase
GenericRepository
```

to hide SQLite/PostgreSQL differences.

The agent must know whether the application uses:

```text
SQLite
```

or:

```text
PostgreSQL
```

because those engines have different:

```text
types
SQL dialects
transactions
locking
concurrency
migrations
features
```

Only physical hosting details should remain hidden.

---

# 19. Update REST and MCP Through the Same Services

Implement source/preview/build operations once in application services.

Then expose them through:

```text
REST
MCP
dashboard where useful
```

Do not write separate MCP business behavior.

Target MCP surface:

```text
source.list
source.read
source.search
source.apply_changes
source.diff
source.history

preview.start
preview.inspect
preview.set_revision
preview.reset
preview.restart
preview.stop

builds.create

operations.get
logs.search
```

All mutations use the existing idempotency mechanism.

Long-running operations return:

```text
op_
```

immediately.

---

# 20. Recommended Implementation Order

Implement vertical slices in this order:

```text
1. source workspace tables
2. source revision storage
3. source application service
4. source REST/MCP tools

5. preview tables
6. preview service + explicit revision selection
7. preview workflow/reconciliation
8. PreviewRuntime fake
9. preview integration tests

10. Cloudflare Sandbox bridge
11. Cloudflare PreviewRuntime adapter

12. builds table/domain
13. BuildRuntime on Sandbox
14. build → artifact provenance

15. TestBoard remote source workflow
16. TestBoard explicit preview
17. TestBoard build
18. existing WfP sandbox deployment
```

Do not start with Cloudflare Sandbox.

First prove the domain against a deterministic fake runtime.

That prevents provider behavior from shaping the domain contract accidentally.

---

# 21. Critical Tests

## Source concurrency

```text
head = rev_10

agent A base = rev_10
agent B base = rev_10

A commits rev_11

B attempts commit
→ SOURCE_REVISION_CONFLICT
```

Exactly one advances the head.

---

## Source does not execute

```text
preview current = rev_10

create rev_11
create rev_12
create rev_13

EXPECT:
preview remains rev_10
runtime receives zero calls
```

---

## Explicit preview selection

```text
preview.set_revision(rev_12)

EXPECT:
desired = rev_12
operation created
runtime receives rev_12
current becomes rev_12 only after readiness succeeds
```

---

## Preview remains pinned

```text
preview current = rev_12

source creates rev_13

EXPECT:
preview current = rev_12
preview desired = rev_12
```

---

## Preview failure does not affect source

```text
preview.set_revision(rev_14)

runtime unavailable

EXPECT:
rev_14 remains durable
source remains writable
preview reports explicit failure/recovery state
```

---

## Stale synchronization

```text
sync generation 10 → rev_15 stalls

sync generation 11 → rev_16 succeeds

generation 10 wakes up

EXPECT:
rev_16 remains running
generation 10 cannot overwrite it
```

---

## Provenance

For managed deployment:

```text
dep_ → art_ → bld_ → rev_
```

must be queryable and immutable.

---

## Worker recovery

Kill the worker:

```text
after operation creation
during preview synchronization
during build
after provider success but before checkpoint
```

Recovery must preserve correct state and avoid duplicate unsafe mutations.

---

# 22. TestBoard Acceptance Path

The migration is successful when an external agent can complete this flow:

```text
create/import TestBoard source
        ↓
src_ + initial rev_
        ↓
source.read / source.search
        ↓
source.apply_changes
        ↓
rev_2
        ↓
preview.start(rev_2)
        ↓
prv_ displays rev_2
        ↓
source.apply_changes
        ↓
rev_3
        ↓
preview remains rev_2
        ↓
preview.set_revision(rev_3)
        ↓
HMR/runtime updates
        ↓
agent verifies app
        ↓
builds.create(rev_3)
        ↓
bld_
        ↓
art_
        ↓
existing deployment workflow
        ↓
dep_
        ↓
GET /health succeeds
```

Then prove:

```text
dep_ → art_ → bld_ → rev_3
```

and verify persisted application data survives deployment.

---

# 23. Explicit Non-Goals

Do not use this migration to:

```text
rewrite the control plane
switch Go to Node
adopt Cloudflare Workflows
remove PostgreSQL
remove SQS
build Kubernetes
build a custom sandbox fleet
adopt Cloudflare Artifacts as required infrastructure
implement managed PostgreSQL
implement universal database portability
choose release-routing storage
implement zero-downtime deployment prematurely
build a generic workflow engine
build a generic cloud abstraction
```

Each can be evaluated later against an actual requirement.

---

# 24. Definition of Done

This migration is complete when:

```text
source is durable outside execution runtimes

source revisions are immutable

source.apply_changes uses optimistic concurrency

source edits never trigger compute

previews run only explicitly selected revisions

previews remain pinned while source continues changing

preview runtime failures cannot corrupt source

stale preview synchronization is fenced

builds reference exact revisions

artifacts reference builds

deployments remain traceable to revisions

Go/PostgreSQL remain authoritative control-plane state

Cloudflare provider details remain localized

D1 is treated as SQLite implementation, not the definition of “database”

release-routing technology remains intentionally undecided

TestBoard works through the full remote agent flow
```

At that point the platform has the architecture we want:

```text
                     durable source

                         src_
                           │
                     immutable rev_
                      /           \
                     /             \
                    ▼               ▼
             explicit preview      build
                    │                │
                   prv_             bld_
                                     │
                                     ▼
                                    art_
                                     │
                                     ▼
                                    dep_
```

with:

```text
VibeEasy
= durable product semantics

Cloudflare
= launch-time execution and hosting infrastructure
```

That is the migration target.
