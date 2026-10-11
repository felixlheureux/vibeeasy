# Task 392 — Hosted Acceptance of the Dashboard Checkpoint ZIP Download

**Status:** Queued — 2026-10-11
**Priority:** P1
**Depends on:** [389](389-checkpoint-archive-stream-endpoint.md) → [390](390-browser-checkpoint-tar-to-zip.md) → [391](391-dashboard-source-download-button.md).
**Followed by:** late Task 37 and existing release gates.

## Task-size gate

One acceptance/audit outcome: real hosted current-checkpoint R2 stream → client ZIP download is correct and secure. Reuse existing hosted fixture, no new test framework or large product implementation; discovered defects become narrow new tasks.

## Engineering-quality gate

**Authoritative path:** Real human Better Auth dashboard session → exact same-origin BFF → Platform human-only authorized current **ready** development checkpoint pointer/backup row (PostgreSQL) → private R2 original `tar+zstd/1` bytes, recorded X-VibeEasy-Source-Size/SHA and exact commit → browser validated/decompressed TAR → source-only ZIP. Compare ZIP independently with exact committed Git source SHA, not with the converter's own interpretation.

**State/retry/concurrency:** No checkpoint = unavailable; after a ready checkpoint A, dirty unsaved B must not enter ZIP; when C finalizes, next download C. A request pins one immutable source even across concurrent finalization. Cold/retired Sandbox doesn't wake. Incomplete/unknown staged checkpoint cannot supersede ready pointer; invalid/corrupt source has no fallback. Download is read-only without checkpoint, activity or release.

**Trust/auth:** Valid dashboard cookie + Project membership and archived owner positive; Bearer-only, mixed credentials, revoked human, foreign Project, unauthorized origin negative before R2. No public presigned link, raw source/preview token or R2 key in telemetry. ZIP excludes internal `.git/` and development/production DB snapshots, preserves committed binary/hidden files and safe symlinks, rejects malicious entries/zip bombs.

**Cloudflare research:** DirectoryBackup 1.0 uses R2 `tar.zst` with integrity metadata; Cloudflare R2 stream response / Workers memory limits require actual hosted proof rather than an in-memory fake. Browser native zstd support varies so pinned JS fallback must execute in real target browsers. Official:
- https://developers.cloudflare.com/sandbox/reference/directory-backups/
- https://developers.cloudflare.com/r2/api/workers/workers-api-reference/
- https://developers.cloudflare.com/workers/runtime-apis/streams/
- https://developers.cloudflare.com/workers/platform/limits/
- https://developer.mozilla.org/en-US/docs/Web/API/DecompressionStream/DecompressionStream

**Config/ownership:** Reuse Tasks 389–390 shared compressed/expanded/file-count quotas, no arbitrary timeout bump. Exact disposable Project, checkpoint, R2 object, browser context and local download paths have verified owned cleanup receipts.

**Applicable rule → owner → proof:** PostgreSQL + source backup → real exact SHA and R2 bytes; dashboard BFF/Auth → owner/cookie vs Bearer/mixed; frontend → actual browser ZIP save and independent extraction; native cold recovery → no Sandbox wake; cleanup/testing docs → focused cloud run, no bypasses.

## Goal

Certify that the human dashboard **Download source code** action produces a valid clean ZIP of exactly the latest finalized checkpoint using actual Cloudflare R2 and supported target browsers.

## Required context / starting map

Read `AGENTS.md`, `docs/README.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md`, `docs/resource-naming.md`, Tasks 389–391 and their completion notes. Inspect existing `tests/cloud` project creation/Auth, checkpoint, R2/source recovery, dashboard browser and cleanup fixtures before adding a narrow selectable case.

## Scope and implementation playbook

### Milestone 1 — hosted happy path

With an owned disposable Project, verify no-checkpoint disabled state; create a real checkpoint containing known text, binary, executable mode, hidden committed source and a safe link. Confirm PostgreSQL current ready pointer and source SHA. Click dashboard button and capture native browser ZIP; independently extract and compare expected files, no `.git` or runtime/D1 state. Browser test cannot pass merely because button clicked.

### Milestone 2 — stale/cold/security boundaries

Write dirty uncheckpointed source B and prove still-download-A, then complete C and prove next click C; pin an in-flight download if race is feasible. Retire disposable Sandbox without source restore and prove same current ZIP without runtime boot. Test archived-owner read, bearer/mixed/other-account denial, missing/corrupt object and bounded archive malformed entry through owned injected fixture, without destroying any user source.

### Milestone 3 — final acceptance and cleanup

Verify source byte count/hash, archive size and unzip safety, browser target compatibility and memory/CPU cap. Run focused newly selected Cloudflare test and fresh full deterministic `corepack pnpm check` for final matching deployed revision. Exact owned cleanup before reporting; preserve bounded redacted first-failure evidence. Any outstanding provider/credential blocker is *pending*, not pass.

## Failure / recovery cases

No checkpoint, staged unknown, missing object, corrupt digest, excessive expanded bytes, path collision/escape, rejected session/Bearer/mixed, download canceled, browser unsupported native decoder and sandbox cold. Never silently return a template or older unselected checkpoint.

## Verification ladder

Focused real PostgreSQL/workerd/client tests → explicit development cloud preflight and selected `tests/cloud` journey → fresh complete repository gate. Do not use a guessed test filename or interpret no selected cases as green. No production deploy/reset or unrelated cloud gate replay.

## Documentation impact / acceptance criteria

Document only observed working source-download flow in `docs/control-panel-frontend.md`/architecture and archive limitations in actual task report.

- [ ] Real dashboard click downloads correct ZIP from current ready R2 source with independently verified contents.
- [ ] Dirty changes excluded; newer ready checkpoint reflected on subsequent download; cold/no-checkpoint/staged behavior correct.
- [ ] Auth/foreign/bearer/mixed protections and archive integrity/path/bounds verified on true owning paths.
- [ ] No Sandbox wake, source mutation, R2 ZIP shadow object, release or private URL leak.
- [ ] Matching deployed development revision, focused hosted result, fresh deterministic result, and exact cleanup reported.

## Stop condition / completion report

Stop when actual provider/backed ZIP behavior passes in relevant browser(s) and owned resources are reconciled. Otherwise retain first failure and a narrow fix task without changing timeout/test assertions. Report selected SHA, contents, browser/Cloudflare versions, resource/size bounds, negatives, tests, cleanup and remaining blockers.
