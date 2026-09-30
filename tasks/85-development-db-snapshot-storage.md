# Task 85 — Development DB Snapshot Storage

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: define/store an immutable durable logical development-D1 snapshot with safe platform-owned metadata/object storage, independent of checkpoint orchestration.

```text
- snapshot metadata state + Sandbox export artifact + private R2 adapter
- <=3 milestones
- one export/upload/integrity failure model
- no workspace.checkpoint orchestration yet
```

## Goal

Make VibeEasy able to create, stream, persist, retrieve, and verify a bounded logical local-D1 SQL snapshot for one Project through private platform-owned R2 with PostgreSQL metadata, without depending on Miniflare private files or exposing storage/provider credentials to generated applications.

## Why now / dependency

Depends on Task 84. Task 86 composes this capability with source checkpointing.

## Required context

Read:

```text
tasks/36-development-d1-preview-state.md
tasks/78-beta-quota-policy-foundation.md
tasks/84-local-d1-preview-runtime.md
tasks/TEMPLATE.md engineering-quality gate
docs/platform-infrastructure.md
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
current DB schema/migration conventions
current Sandbox transport/config + file APIs
current R2/platform bindings/config, if any
Tasks 135–138 / Task 137 cleanup decisions removing the old generic workspace-backup R2 subsystem
```

## Current upstream research — revalidate before implementation

Current supported Cloudflare paths:

```text
- `wrangler d1 export <binding-or-name> --local --output=<file>` exports local D1 logically as SQL;
- pinned Wrangler 4.136.0 and current 4.143.0 do not accept `--persist-to` on `d1 export`; export resolves its default persistence path from the Wrangler config location. The runtime-only compatibility config must prove that this default resolves to Task-84's explicit local D1 root. Do not change that canonical root merely to fit Wrangler's export CLI.
- local D1 import can use `wrangler d1 execute ... --local --file=<sql>`;
- raw Miniflare/SQLite files are not the supported D1 import/export contract;
- Sandbox SDK base `readFile(path, {encoding:"none"})` returns a ReadableStream under RPC transport and is the current large/binary-file direction;
- Sandbox SDK HTTP/WebSocket transports are deprecated in favor of RPC, and package/image compatibility must be checked before depending on streaming;
- R2 Worker binding `put()` accepts a ReadableStream and supports content checksums including SHA-256;
- R2 `head()`/`get()` expose object metadata/size/checksum/ETag;
- R2 ETag is not a universal content hash (multipart ETags have different semantics), so VibeEasy must own content identity/checksum separately.
```

Authoritative sources:

```text
https://developers.cloudflare.com/d1/wrangler-commands/
https://developers.cloudflare.com/d1/best-practices/import-export-data/
https://developers.cloudflare.com/sandbox/api/files/
https://developers.cloudflare.com/sandbox/guides/2026-deprecation/
https://developers.cloudflare.com/r2/api/workers/workers-api-reference/
pinned @cloudflare/sandbox + Wrangler source/types
```

## Current implementation / starting map

Task 84 owns the explicit Project-scoped local D1 persistence root associated with the physical Project workspace. This task should invoke supported `wrangler d1 export --local` to a runtime-owned temporary path, then transfer that artifact through the Sandbox file API.

Do **not** read/copy private Miniflare SQLite files and do not put R2 credentials inside the Sandbox/generated application.

## Locked decisions / invariants

```text
- canonical durable snapshot format is a logical SQL export from the supported local D1 interface; optional deterministic compression is allowed;
- snapshot artifact is immutable after successful upload;
- application-computed SHA-256 is the canonical content integrity identity; R2 ETag is provider metadata only;
- prefer content-addressed/immutable object keys containing Project identity + snapshot checksum or an immutable snapshot UUID/checksum, never a mutable "latest.sql" object as the only durable copy;
- object keys/provider bucket details stay internal;
- snapshot object lives in private platform-owned R2;
- this is a **development-D1 snapshot** capability, not a workspace filesystem backup capability: do not reuse/reintroduce `BACKUP_BUCKET`, `project_workspace_snapshots`, template publication, prepared-source snapshots, or source-tree restore semantics removed by Tasks 135–138;
- generated application/Sandbox never receives long-lived R2 credentials; the Platform Worker uses a dedicated R2 binding and streams file bytes across the existing Sandbox RPC boundary;
- use streaming transfer when supported; do not buffer the entire snapshot in the 128 MiB Worker just to upload/download it;
- Task-78 size/time bounds are checked before/during transfer using export file size + streaming/deadline controls;
- customer SQL/data never enters telemetry, error messages, logs, or public results;
- PostgreSQL metadata records immutable object identity, Project ownership, content checksum, byte size, format/schema version, state, timestamps, and later source association fields needed by Task 86;
- `ready` means object existence + expected size/checksum/integrity have been verified, not merely that R2 `put()` was invoked;
- unknown upload outcomes are reconciled by checking the immutable expected object key/metadata/checksum before retrying;
- failed/unknown replacement never deletes the previous known-good snapshot;
- cleanup of orphan/staged snapshots belongs to Task 106; this task marks state clearly enough for cleanup.
```

## Implementation decisions still open

```text
- exact snapshot metadata table/columns/states (`staging`, `ready`, `failed` etc.);
- content-addressed key shape;
- deterministic compression (none or gzip) and whether checksum covers uncompressed logical SQL or stored compressed bytes; choose one and version it;
- whether SHA-256 is calculated inside Sandbox during export and independently/stream-verified by platform, or via one bounded platform stream transform;
- exact RPC streaming prerequisite for the pinned `@cloudflare/sandbox` release and whether current `SandboxInstance` already uses the required transport;
- exact dedicated development-DB snapshot bucket/binding/config names, owned through the existing OpenTofu/config pipeline without reviving removed workspace-backup credentials;
- exact temporary file location and cleanup.
```

## Scope

### Expected to change

```text
DB schema/migrations for Project-owned development snapshot metadata
narrow snapshot/object-store application port + R2 adapter
Sandbox/local-D1 export artifact helper
streaming Sandbox→R2 transfer helper
focused integrity/unknown-outcome integration tests
dedicated development-DB snapshot R2 binding/config/OpenTofu resource if not already present; this must remain separate from the removed generic workspace-backup bucket
```

### Do not change in this task

```text
workspace.checkpoint public semantics
workspace.ensure restore orchestration
production D1
retention scheduler/purge policy
customer-facing R2 capability
```

## External research questions

Before coding verify against pinned dependencies:

```text
1. Does pinned Wrangler 4.136.0 support local logical export against the exact Task-84 explicit persist root/config as intended?
   Prove this with execute using `--persist-to`, export through the runtime-only config/default-path adapter, import/export round-trip, and Project A/B isolation.
2. Does the pinned `@cloudflare/sandbox` runtime path already satisfy the RPC requirement for `readFile(...,{ encoding: "none" })` / streaming writes, returning a `ReadableStream` plus exact size? If not, split any repo-wide transport migration rather than hiding it here.
3. What R2 Worker-binding SHA-256 option/result is available and how do `put()` / `head()` / `get()` expose the checksum for reconciliation?
4. Does R2 `put` with a stream require FixedLengthStream/content length for this binding/version, and how can Task-78 size bounds be enforced before/during transfer?
5. What errors represent definitive precondition failure vs unknown network/provider outcome?
```

**Split gate:** if repo-wide Sandbox RPC migration is required and is not already complete/small, split it rather than hiding a transport migration inside snapshot storage.

## Engineering proof obligations

Prove:

```text
- export command targets Task-84 local DB for exactly one Project and emits logical SQL;
- export artifact size is checked against hard limit before upload when exact file size is available;
- platform streams artifact to R2 without base64/full ArrayBuffer buffering;
- object is immutable/content-addressed and retry of identical bytes converges on the same identity;
- SHA-256 mismatch, size mismatch, missing object, or wrong format version prevents `ready`;
- upload returns error after possible commit → reconciliation `head/get` can recognize the exact expected object and complete safely;
- upload definitely failed → metadata does not become ready;
- metadata write fails after R2 success → object remains recoverable/orphan-marked; retry does not overwrite another ready object;
- download path verifies metadata/size/checksum before exposing the import stream/artifact to Task 87;
- customer SQL bytes never enter telemetry/errors and R2 credentials never enter Sandbox;
- temp export file/stream readers are cleaned on success/failure.
```

# Implementation playbook

## Milestone 1 — durable metadata + immutable object-store boundary

### Deliverable

PostgreSQL models Project-owned snapshot identity/state/integrity while one narrow platform-owned R2 port stores immutable objects.

### Implementation direction

Keep R2 types in the adapter. Application code receives a narrow development-snapshot store capability such as put-if-absent/head/get-owned; do not create a generic object-storage framework. The new bucket/binding is long-lived platform infrastructure, but snapshot object identity/ownership is Project application state. Prefer content-addressed keys so same snapshot retry is naturally convergent. Do not use one mutable object key as the authoritative latest pointer; Postgres metadata chooses the ready snapshot.

### Validate before continuing

Schema/integration tests prove Project ownership, state transitions, immutable identity, and no public/provider leakage.

## Milestone 2 — logical export + streaming upload/reconciliation

### Deliverable

Task-84 local DB can be exported within deadline/size bounds and streamed to immutable R2 storage with SHA-256 verification.

### Implementation direction

Use a runtime temp path outside `/workspace/project` source. Calculate exact file size/checksum safely. Prefer Sandbox RPC stream → R2 stream; do not load SQL into a JS string. On ambiguous R2 write failure, reconcile the expected immutable object key/checksum before deciding to retry/fail.

### Validate before continuing

Failure injection covers oversize, export timeout, stream failure, R2 failure before commit, R2 success + thrown response, checksum mismatch, and metadata failure after object success.

**Gate:** no object may be marked ready from an unverified/ambiguous upload.

## Milestone 3 — verified private download/import artifact primitive

### Deliverable

A ready snapshot can be looked up by internal ID/Project ownership, streamed from R2, verified, and written/exposed to Sandbox for later local import without credential leakage.

### Implementation direction

Use R2 metadata/size/checksum plus streaming. Do not return SQL bytes to REST/MCP. Task 87 owns actual restore ordering/import.

### Validate before continuing

Corrupt/missing/wrong-size object fails before Task-87 import seam receives it.

# Prohibited shortcuts specific to this task

```text
- copying `.wrangler/state`/SQLite files;
- buffering full SQL/base64 in the Worker;
- using R2 ETag as the VibeEasy content checksum;
- mutable `latest.sql` overwrite as only durable snapshot;
- mark ready immediately after calling `put()` without integrity verification;
- retry unknown R2 writes by overwriting/deleting blindly;
- place R2 API credentials inside Sandbox/generated application;
- reuse the removed workspace-backup bucket/binding/schema merely because both features use R2;
- log export SQL or include it in thrown provider errors.
```

# Failure / recovery cases to implement

```text
oversized export
export timeout/failure
Sandbox stream/read failure
R2 definite upload failure
R2 unknown outcome after object commit
metadata persisted but object missing
object persisted but metadata finalization fails
checksum/size/format mismatch
verified download interrupted
```

# Tests

```text
supported logical export artifact
bounded streaming Sandbox→R2 and R2→Sandbox
content-addressed retry convergence
SHA-256/size verification
unknown upload outcome reconciliation
customer SQL absent from telemetry/errors
partial failure never becomes ready
```

# Verification ladder

```bash
# focused DB/R2 adapter/application integration tests
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check

# configured real R2 + Sandbox streaming fixture when required
```

# Documentation impact

Update architecture/platform-infrastructure/local-development docs for private Project-owned development-snapshot storage, format/version/checksum ownership, and R2 binding only.

# Acceptance criteria

- [x] logical SQL is the durable local-D1 snapshot format;
- [x] snapshot objects are immutable/private and owned by one Project, identified by VibeEasy-owned SHA-256 integrity metadata;
- [x] transfer is streamed/bounded rather than whole-object buffered;
- [x] unknown R2 outcomes are reconciled safely;
- [x] `ready` requires verified object integrity;
- [x] customer DB contents/credentials never leak;
- [x] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when Project development snapshots can be safely stored/retrieved independently; do not change checkpoint/restore semantics yet.

# Non-goals

```text
- No checkpoint orchestration.
- No retention cleanup scheduler.
- No customer-facing R2 capability.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- snapshot format/content identity:
- streaming transfer path:
- unknown-upload reconciliation:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
