# Task 389 — Authenticated Stream of the Latest Finalized Checkpoint

**Status:** Complete — 2026-10-11
**Priority:** P1 — prerequisite to dashboard source download.
**Depends on:** Completed DirectoryBackup/R2 checkpoint design, and source-coherence disposition from Task 386.
**Next:** [Task 390](390-browser-checkpoint-tar-to-zip.md).

## Task-size gate — mandatory

[x] One mergeable outcome: a human-only read-only API streams one exact finalized source archive from R2.
[x] Three tightly coupled owners: authorized Platform route, existing PostgreSQL checkpoint metadata, existing R2 source adapter.
[x] No source change, ZIP conversion, Sandbox boot, new Cloudflare product, or general file-export framework.
[x] Two implementation milestones, one read/stream/authorization failure model. If scope becomes larger, split before coding.

## Engineering-quality preflight

**A. Authoritative path:** Human same-origin dashboard request → existing BFF (added in Task 391) → independently verified cookie-only Better Auth human session at Platform (reuse `apps/platform/src/http/control-panel-project-creation.ts` and Task 387 pattern; reject bearer-only and mixed credentials) → `ProjectsService.getAuthorizedProject` (authorized archived read allowed) → `DevelopmentCheckpointLedger.currentForHydration` / `WorkspaceSourceService.currentCheckpoint` → current **ready** source backup row/`SourceBackupRecord` → existing `DEVELOPMENT_SOURCE_BACKUPS` R2 binding → HTTP `ReadableStream`. The user supplies only canonical Project ID, never checkpoint object key.

**B. Reuse:** `apps/platform/src/development-source-backups/record.ts` and `service.ts`, `apps/platform/src/sandbox/source-backups.ts` and `source-backup-store.ts`, `apps/platform/src/ide/development-checkpoints.ts`, `apps/platform/src/projects/service.ts`, `apps/platform/src/http/session-verifier.ts`. No alternate source-of-truth, GitHub provider, backup process, new bucket, or presigned R2 URLs.

**C. State/race/unknown:** Resolve a single current finalized checkpoint once; do not choose the newest staged/failed intent, R2 object, Live candidate, or unsaved checkout. No checkpoint → semantic not-available error, **not** original starter. A newer checkpoint finalized mid-stream does not change the selected immutable archive. If a prior pointer is corrupt/unknown or object missing, fail closed rather than returning an older checkpoint. The request never acquires a Project mutation lease, touches activity, starts a Sandbox, checkpoint, or deployment. Cancellation stops owned stream work, not shared objects.

**D. Trust/privacy:** Archives can contain user-committed secrets and `.git`; only the human's private authenticated dashboard may read the raw recovery artifact for subsequent browser filtering. No agent MCP tool, token/backup ID/R2 key in output, URL, logs, query string or telemetry; deny anonymous, Bearer and Cookie+Authorization even for the same user. Cookies alone are not authentication: verify Better Auth and Project membership server-side, independently of BFF and spoofable Origin. Response is `private, no-store` / `nosniff`. Send safe recorded compressed `size` and `SHA-256` metadata for browser verification, `Content-Type: application/octet-stream`; **never `Content-Encoding: zstd`**, since HTTP transparent decompression would invalidate the downloaded archive digest. This is a private dashboard transport, not a user-facing raw TAR download.

**E. External guarantee versus pinned code:** Cloudflare Sandbox `DirectoryBackup` 1.0 stores `<prefix><id>.tar.zst` with `format: tar+zstd/1`, size and SHA-256. The existing VibeEasy record's `development-source/v1/` prefix and R2 bucket ownership are authoritative. R2 Workers API returns a streamed body. Cloudflare Workers Streams allow pass-through without buffering the archive in the isolate (128 MB memory limit). R2 strongly consistent reads are **not** a substitute for integrity checks; Task 390 verifies the received bytes. Re-check `@cloudflare/sandbox@1.0.0`, pinned Wrangler/compatibility date and current SDK types before coding.
- https://developers.cloudflare.com/sandbox/reference/directory-backups/
- https://developers.cloudflare.com/r2/api/workers/workers-api-reference/
- https://developers.cloudflare.com/r2/reference/consistency/
- https://developers.cloudflare.com/workers/runtime-apis/streams/
- https://developers.cloudflare.com/workers/platform/limits/

**F. Configuration:** `@vibeeasy/contracts` owns canonical Project IDs, optional checkpoint-availability DTO and no-checkpoint error. `QuotaPolicy` in `@vibeeasy/config` owns compressed archive size cap shared with browser Task 390, selected from actual Project size evidence. `RuntimeConfig` owns any measured timeout; none is justified now. Avoid duplicating values or environment flags.

**G. Rule → owner → proof:** Real PostgreSQL Project membership `ProjectsService` → same-person archived positive, foreign/missing session and bearer/mixed negative **before R2**. Checkpoint ledger → ready current pointer, no checkpoint, newer staged and corrupt state. `SourceBackupRecord` + R2 getter → exact size/SHA/format, streaming without `arrayBuffer`. `ProjectResourceSchema`/`ProjectsService.publicProject` → optional `checkpoint_available` reflecting a current pointer for the dashboard, with absence/unknown preserved across rollout; do not claim archive integrity solely from that hint. No frontend Form, agent REST exposure or product preview change.

## Goal

Read and stream the **latest successfully finalized** Project development checkpoint's immutable `tar.zst` archive through human-session-only Platform API, without running or changing source.

## Why now

The user chose saved checkpoint source, not uncheckpointed working files. Existing backups already contain the desired bytes. Browser-side TAR/zstd-to-ZIP (Task 390) avoids conversion compute and a second R2 object. Checkpoint completion proves durability, **not CI-tested stability**.

## Required context and starting files

Read `AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/architecture.md`, `docs/code-architecture.md`, `docs/agent-interface.md`, `docs/configuration.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md` and this task. Inspect:
- `apps/platform/src/ide/development-checkpoints.ts` and `workspace-source.ts`
- `apps/platform/src/development-source-backups/record.ts` / `service.ts`
- `apps/platform/src/sandbox/source-backups.ts` / `source-backup-store.ts`
- `apps/platform/src/projects/service.ts` and `packages/contracts/src/projects.ts`/`errors.ts`
- `apps/platform/src/http/api.ts` / `control-panel-project-creation.ts` / `session-verifier.ts`
- Existing real PostgreSQL, workerd, R2 fixture and ownership patterns.

## Locked scope and open decisions

Expected: one thin authorized source archive read service/route, canonical status and metadata, streamed R2 body, optional small Project source-availability projection and focused tests. Choose the narrow human-only `/v1/control-panel` route owner unless current code proves an even smaller correct entry. No bearer-accessible alias.

Do not change: checkpoint capture/finalization, restore, idle retirement, Git commits, R2 storage keys/bucket, Sandbox dev server, production, Browser Run, source ZIP rendering or UI. Do not rewrite historical completed tasks. Follow Task 386 if it discovered a genuine checkpoint-coherence defect.

## Implementation playbook

### Milestone 1 — exact, authorized checkpoint metadata
Implement a human-cookie-only read and current `ready` checkpoint resolution. Reject no checkpoint, foreign/archived-without-membership, invalid session, Bearer/mixed, staged/unknown pointers. Optionally surface `checkpoint_available` from Project read model with no extra DB joins. Test real PostgreSQL and verify **zero R2/compute calls** on denied inputs.

### Milestone 2 — R2 stream and bounded response
Retrieve the exact immutable R2 object by internal record ID; verify `object.size` and expected `tar+zstd/1` before response. Return `object.body` stream with safe checksum/size headers and no-store; cancel underlying R2 work on client abort. A lost response is a read failure, not an unknown checkpoint mutation. No body-wide buffering. Task 390 compares browser-received SHA to metadata before producing ZIP.

## Failure/recovery and tests

No current checkpoint, newer staged intent, missing/mismatched R2 metadata, canceled stream, snapshot finalized during stream, cold/retired Project, archived authorized Project and mixed/forged authorization all have explicit negative/positive cases. Never replay checkpoint capture or silently choose template/older object.

Focused selected real PostgreSQL and workerd/R2 tests first; final `corepack pnpm check:architecture`, `corepack pnpm docs:check` and fresh `corepack pnpm check` on the clean final candidate. Real hosted acceptance is Task 392; mocked R2 is not Cloudflare proof.

## Documentation impact / acceptance criteria

Update `docs/architecture.md` for an actually implemented human-only source-export read and `docs/configuration.md` for a new measured product bound, if introduced.

- [x] Human membership and finalized-current pointer select an exact immutable archive without Sandbox wake or checkpoint/release effects.
- [x] Anonymous, Bearer-only, mixed, foreign and corrupt/no-checkpoint deny before R2; archived owner remains authorized.
- [x] R2 body passes as bounded private stream with expected digest, size and format and without unwanted `Content-Encoding`, keys or tokens.
- [x] Current checkpoint transitions are coherent, no older/template fallback; cancel/cleanup verified.
- [x] Real PostgreSQL/selected workerd, focused checks and fresh deterministic gate results recorded.

## Stop condition / completion report

Stop with a **correct raw source transport only**; not a dashboard ZIP or other export format. Report: pinned Cloudflare research, current pointer selection, human/bearer and archived proof, exact stream/headers/abort, byte bounds, tests, owned cleanup/debug residues, Task 390 handoff.

## Implementation and verification evidence — 2026-10-11

Docs impact: architecture.md, configuration.md, agent-interface.md and testing.md.
The existing source selectors now explicitly distinguish read-only immutable
selection from lease-owned mutable operations. No checkpoint protocol changed.

Research: checked current official [DirectoryBackup reference](https://developers.cloudflare.com/sandbox/reference/directory-backups/),
[R2 Workers API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/),
[R2 consistency](https://developers.cloudflare.com/r2/reference/consistency/),
[Workers streams](https://developers.cloudflare.com/workers/runtime-apis/streams/),
[Workers limits](https://developers.cloudflare.com/workers/platform/limits/),
[Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/)
and [Sandbox 1.0 changelog](https://developers.cloudflare.com/changelog/post/2026-09-30-sandbox-sdk-1-0/).
Pinned Sandbox 1.0.0 `index.d.mts` confirms compressed size/SHA/format;
generated R2 types and Wrangler 4.147.0 / compatibility 2026-09-21 confirm
streamed body acquisition. R2 get has no AbortSignal option: reject pre-abort,
settle acquisition, cancel its body on post-acquisition abort, then forward
abort/downstream cancellation to the owned reader. No SDK/runtime upgrade.

Implemented `/v1/control-panel/projects/:projectId/source-archive`, composed
through ProjectSourceArchiveService and the existing ledger/source selector/store.
PostgreSQL scope closes before R2 access. Exact immutable selection remains stable
through newer finalization; authorized archived/cold Projects read without activity,
lease, compute, checkpoint or deployment effects. No checkpoint has canonical
`source.checkpoint_not_available`; invalid history has read-safe `source.unavailable`.
Optional `checkpoint_available` is only a pointer hint. Shared compressed-byte policy
is `QuotaPolicy.workspace.maxSourceArchiveBytes` (16 MiB); Task 386's observed
181,320 bytes informed the conservative initial allocation, which is not a browser
expansion guarantee. Too-large records reject before R2. Response metadata is
Content-Length plus lowercase `X-VibeEasy-Source-SHA256`, octet-stream/private/no-store/nosniff,
with no Content-Encoding, key, backup ID or token. Backpressure retains at most the
current upstream chunk, and actual overrun/short reads fail. Task 390 owns received
SHA verification, expanded-byte bounds and browser filtering/conversion.

First-failure evidence: initial local PostgreSQL/workerd attempts could not access
Docker/loopback under the filesystem/network sandbox; approved local execution
passed unchanged. Expanded actual-Worker negative proof then found that Hono's
canonical error response replaced headers prepared before `next()`. Archive-only
middleware now applies private/nosniff headers after error mapping. The unchanged
negative proof passed (2/2 workerd tests). No timeout, retry or coverage changes.
A focused formatter check also found one chained-insert formatting difference;
Biome corrected it before acceptance.

Focused results: PostgreSQL archive route/ledger 4/4, transport unit 4/4,
local workerd/R2 plus actual Worker credentials 2/2, shared Project/error contracts
17/17, Platform TypeScript passed. Architecture and documentation checks passed.

Final-gate question: does the clean source-transport candidate preserve every
existing deterministic owner and shared Project/error/config consumer? New evidence
is passing focused actual database/runtime/transport/security proof. A cheaper
focused run cannot establish compatibility across all repository owners; required
fresh `corepack pnpm check` targets only local repository/PostgreSQL/workerd/native
fixtures, with existing exact teardown. Hosted acceptance/deployment is Task 392.

First full gate stopped at the exact workspace-policy defaults assertion:
`maxSourceArchiveBytes: 16777216` was the only unexpected field. Existing defaults
and product checks were unchanged; the owning assertion now includes the added
cap while retaining exact equality for all existing fields. Focused policy 6/6
and Biome passed. First-gate output is retained privately at
`/private/tmp/vibeeasy-389-first-gate.log` (13 successful / 18 admitted tasks,
zero cached; 1m7.316s). This is failed evidence, not a full pass.
The corrected candidate requires a fresh gate because the first run stopped
before downstream owners; target/cleanup remain the same local fixtures.

Second fresh gate stopped on the real PostgreSQL public Project field allowlist:
only the approved `checkpoint_available` field was unexpected; 490/491 PostgreSQL
assertions and all preceding owners passed. The exact allowlist now includes that
field, retaining every prior allowed field, and explicitly verifies false on a
new Project. Focused capability-upgrade + archive PostgreSQL 5/5 passed. Evidence:
`/private/tmp/vibeeasy-389-second-gate.log`, 28 successful / 30 admitted tasks,
zero cached; 4m26.698s. Remaining static checks passed before repeating acceptance;
no rule, trust boundary, timeout or assertion strength was relaxed. Each repeat
has distinct confirmed evidence, rather than speculative product corrections.

Final clean candidate: fresh `corepack pnpm check` passed **32/32 tasks, zero
cached**, 5m16.932s; Platform PostgreSQL 491/491, workerd 71/71, and all existing
repository owners passed. Complete static checks and tooling types also passed
independently before that fresh gate. Gate output:
`/private/tmp/vibeeasy-389-check.log`. Existing informational/lint warnings remain
unchanged; no failure or required check was waived.

Debug residues: no temporary product logs, probes, routes, bypasses, configuration,
scratch source or raw archives remain. Owned isolated PostgreSQL/testcontainers,
stream readers and exact local R2 objects settled through fixture teardown. No
hosted resources were created or changed. The three private validation logs above
are intentionally retained as Task-389 acceptance/first-failure evidence. Worktree
and tracked/untracked diff audit contains only the intended implementation,
regressions, documentation and queue changes; no unrelated work was removed.

Handoff: **Task 390** consumes the private raw transport, shared compressed-byte
cap and recorded Content-Length/SHA header. It must verify received SHA and own
expansion/memory/path/link filtering before producing ZIP. Task 391 adds the BFF
and human UI. Real hosted Cloudflare R2/browser proof remains Task 392; no deployment
or hosted acceptance is claimed here.
