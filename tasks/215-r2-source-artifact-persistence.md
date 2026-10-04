# Task 215 — Immutable R2 Source Artifact Persistence

**Priority:** P0  
**Parent:** [214](214-r2-source-durability-github-removal.md)  
**Predecessor:** finish the currently in-flight Task 211/212/213 sequence first. Do not resize those tasks.

## Task-size gate — must pass before implementation

One outcome only:

~~~text
add a durable source-artifact metadata/store/service capability
for immutable Git bundle bytes in R2
without changing checkpoint, hydration or Project creation callers yet
~~~

Before coding verify:

~~~text
[ ] one DB/storage domain
[ ] no checkpoint orchestration migration
[ ] no workspace restore migration
[ ] no GitHub removal in this task
[ ] <=3 implementation milestones
[ ] reviewable as one focused PR
~~~

If callers must change to make the store work, stop and move that work to Tasks 216–219.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Read and record the existing development DB snapshot path:

~~~text
DevelopmentDbSnapshotService
→ DevelopmentDbSnapshotStore
→ R2DevelopmentDbSnapshotStore
→ immutable R2 object
→ development_db_snapshots PostgreSQL row
~~~

Starting files:

~~~text
apps/platform/src/development-db-snapshots/service.ts
apps/platform/src/development-db-snapshots/r2-store.ts
apps/platform/src/development-db-snapshots/types.ts
apps/platform/src/development-db-snapshots/stream.ts
apps/platform/src/sandbox/development-db-snapshot-service.ts
packages/db/src/schema/development-db-snapshots.ts
apps/platform/tests/integration/development-db-snapshots.integration.test.ts
apps/platform/tests/runtime/development-db-snapshot-r2.runtime.test.ts
~~~

The new source-artifact capability must reuse this repository pattern. Do not create a generic artifact framework.

## B. Known-good pattern to reuse

Preserve the DB snapshot design properties:

~~~text
immutable content-addressed object
conditional PUT
SHA-256 + size + format metadata
HEAD reconciliation after an ambiguous PUT response
ready status only after exact provider verification
no provider call inside a PostgreSQL transaction
private provider causes
bounded streaming
~~~

Source artifacts and DB snapshots remain separate domain types/services.

## C. State, race and retry model

Authoritative state:

~~~text
R2 object
→ immutable bundle bytes

PostgreSQL source artifact row
→ Project ownership + exact expected object metadata + ready state
~~~

Required behavior:

~~~text
same Project + same artifact repeated
→ converge

PUT commits but response is lost
→ HEAD exact key and verify; do not blind retry

existing object has wrong size/checksum/format
→ fail integrity check; never mark ready

ready DB row but missing/mismatched object
→ restore verification fails closed

two Projects happen to have identical bytes
→ no authorization/ownership leak
~~~

## D. Trust/data boundary

Bundle bytes are customer source.

Never put in telemetry/errors:

~~~text
bundle bytes
source file names
source text
Git object contents
~~~

R2 object keys and internal artifact IDs remain private provider/storage details.

## E. External guarantees to verify

Before implementation recheck official Cloudflare R2 documentation for:

~~~text
strong read-after-write/metadata consistency
conditional PUT / If-None-Match behavior
caller supplied SHA-256 verification
HEAD returned checksum/custom metadata
GET stream semantics
~~~

Completion report must name the official docs used.

## F. Configuration and constant ownership

Source artifact maximum size is a product resource/safety allocation. Reuse an existing quota only if its semantics truly match; otherwise add one canonical quota owner in @vibeeasy/config.

Format version and object prefix are source-artifact implementation invariants, not environment variables.

Initial object namespace should be explicit and versioned, for example:

~~~text
development-source/v1/<project-id>/<artifact-sha256>.bundle
~~~

Exact naming may differ if the same invariants are preserved.

## G. Applicable repository rules

Applicable owners/proof:

~~~text
durable DB/provider state
→ service + Testcontainers integration + Workers R2 runtime test

configuration
→ existing typed config/binding owner; no raw process.env

errors/telemetry
→ safe VibeEasy errors; source body remains private
~~~

No public API/UI change.

---

## Goal

Persist and verify immutable self-contained Git bundle source artifacts in R2 with PostgreSQL metadata and lost-response reconciliation, without changing workspace checkpoint or restore behavior.

## Why now / dependency

Task 214 removes GitHub from the Project durability path. Tasks 216 and 217 need a proven source-object storage primitive first.

## Required context

Read:

~~~text
tasks/214-r2-source-durability-github-removal.md
docs/code-architecture.md
docs/configuration.md
docs/testing.md
apps/platform/src/development-db-snapshots/**
packages/db/src/schema/development-db-snapshots.ts
packages/db/src/schema/development-checkpoints.ts
apps/platform/scripts/wrangler-config.ts
apps/platform/wrangler.jsonc
~~~

## Current implementation / starting map

R2 currently stores development DB SQL snapshots. Source durability remains GitHub-backed and there is no R2 source-artifact table/store/service.

This task adds that capability only.

## Locked decisions / invariants

~~~text
- source artifact format v1 = self-contained full Git bundle
- R2 object immutable after exact verification
- SHA-256 = storage integrity identity
- Git commit SHA = local history metadata
- checkpoint UUID = product durability identity
- ready row requires exact R2 object verification
- no GitHub dependency
- no provider call inside DB transaction
- no generic artifact abstraction
- no public R2 selector/key
~~~

## Implementation decisions still open

~~~text
- exact table/index names
- exact idempotent uniqueness constraint
- whether object key includes Project ID + digest
- whether source size gets a dedicated quota or reuses an existing semantically correct quota
~~~

## Scope

Includes:

~~~text
source artifact DB schema + migration
source artifact types
R2 store
service create/verify/retrieve
narrow composition helper if needed
integration/runtime tests
~~~

### Expected to change

~~~text
packages/db/src/schema/development-source-artifacts.ts
packages/db/src/schema/index.ts
packages/db/migrations/<new>.sql
apps/platform/src/development-source-artifacts/types.ts
apps/platform/src/development-source-artifacts/r2-store.ts
apps/platform/src/development-source-artifacts/service.ts
focused tests
~~~

### May change if required

~~~text
packages/config/src/policy.ts
packages/config/tests/policy.test.ts
docs/code-architecture.md
docs/configuration.md
~~~

### Do not change

~~~text
workspace checkpoint orchestration
GitManager
ProjectsService
template schema
GitHub client/config
Task 193 cloud acceptance
~~~

## External research questions

1. What exact conditional create mechanism is supported by the pinned R2 Workers API?
2. How does the pinned type surface expose SHA-256 and custom metadata?
3. Is HEAD immediately authoritative after successful PUT?
4. What failure result indicates conditional conflict versus provider uncertainty?

Record answers before coding.

---

# Engineering proof obligations

~~~text
happy path
→ bundle stream becomes ready row + exact R2 object

duplicate
→ same artifact converges

lost response
→ committed PUT + thrown response reconciles through HEAD

integrity
→ wrong size/hash/format never becomes ready

bounds
→ oversized input fails before ready

restart
→ DB + R2 alone can verify/retrieve artifact

trust
→ no public/internal selector leak

cleanup
→ failed attempt cannot delete a previous ready object
~~~

---

# Implementation playbook

## Milestone 1 — schema + immutable R2 store

Add a table representing at least:

~~~text
id
project_id
object_key
artifact_sha256
size_bytes
format_version
git_commit_sha
status
created_at
ready_at
~~~

Add constraints for 64-hex SHA-256, 40-hex Git commit, positive size/version and valid readyAt/status relationship.

Implement narrow store operations:

~~~text
putIfAbsent
head
get
sameObject
~~~

Validate schema and store before continuing.

## Milestone 2 — source artifact service

Implement create/verify/retrieve with bounded stream input.

Create returns ready only after exact HEAD verification.

On PUT exception, inspect exact object before deciding whether outcome is reconciled or unknown.

GET/restore staging must validate metadata and object before exposing bytes to the runtime.

## Milestone 3 — real R2 runtime proof

Use the existing Workers Vitest/R2 binding to prove:

~~~text
conditional immutable write
checksum verification
HEAD
GET stream
duplicate convergence
~~~

No public internet.

---

# Cross-cutting implementation rules

~~~text
- keep checkpoint orchestration out of this service
- no GitHub imports
- no DB transaction spanning R2
- no source bytes in logs/errors
- no generic object-repository framework
~~~

# Failure / recovery cases

~~~text
DB metadata insert succeeds, R2 PUT fails
R2 PUT commits, response lost
object already exists identical
object already exists conflicting
HEAD fails after possible PUT
ready metadata exists but object missing
stream exceeds quota
~~~

# Tests

Run focused schema/service/integration/runtime tests, then:

~~~bash
corepack pnpm check:architecture
corepack pnpm check
~~~

A skipped R2 runtime test is not a pass.

# Documentation impact

Document the internal source-artifact capability only. Do not yet state workspace checkpoints use it.

# Acceptance criteria

- [ ] immutable source-artifact schema exists with integrity constraints;
- [ ] R2 source store uses conditional write + SHA-256 verification;
- [ ] committed-but-response-lost upload is reconciled by exact HEAD;
- [ ] ready state requires exact provider verification;
- [ ] retrieval rejects missing/mismatched object;
- [ ] source bounds are enforced while producing/storing;
- [ ] no checkpoint/hydration/GitHub behavior changed;
- [ ] focused PostgreSQL + real R2 tests pass;
- [ ] full deterministic repository gate passes.

# Stop condition

Stop when source artifact storage is independently durable and retrievable.

# Non-goals

~~~text
no Git bundle production
no workspace restore
no Project creation changes
no GitHub cleanup
no retention/GC
~~~

# Completion report

Report exactly:

~~~text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable rules and proof:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
