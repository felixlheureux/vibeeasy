# Task 390 — Browser Conversion of Verified Checkpoint TAR to ZIP

**Status:** Queued — 2026-10-11
**Priority:** P1
**Depends on:** [389](389-checkpoint-archive-stream-endpoint.md).
**Next:** [391](391-dashboard-source-download-button.md).

## Task-size gate

One bounded browser conversion module and its focused tests; no API or UI. Two milestones; split if an unexpectedly complex archive codec is required.

## Engineering-quality gate

**Authoritative boundary:** Task 389 sends the R2 **tar+zstd/1** archive for the current finalized checkpoint with expected byte size and SHA-256. Browser verifies exact received bytes before accepting a ZIP. Existing `@vibeeasy/config` product quotas own compressed, expanded and per-entry/count safety limits.

**Known-good:** Use small, pinned, browser-compatible decompression/TAR/ZIP libraries rather than custom codecs; investigate `fzstd` streaming decoder, `it-tar` and `@zip.js/zip.js` against exact pinned Vite/TS/browser configuration. Native `DecompressionStream("zstd")` is not guaranteed across browsers; feature-detect and test. Inspect exact SDK backup TAR entries and metadata. The browser implementation must not use external scripts/CDN or weaken CSP.

**Integrity/race:** The source checkpoint is selected by the server. Conversion cannot add later unsaved edits. Check expected compressed length and SHA-256 and validate TAR layout before presenting an output. Conversion is read-only and cancellation must discard partial output; never upload ZIP or trigger checkpoint.

**Trust:** Archive files can include `.git/`, symlinks, PAX/GNU extended names, binary assets, hidden committed files and dangerous path entries. Exclude `.git/` and recovery-only metadata but not legitimate `.gitignore` or tracked user files merely because their filename resembles a secret. Reject absolute and traversal paths, collisions, hardlinks/symlinks escaping root, devices and expansion bombs. Preserve safe executable modes/symlinks when supported, otherwise fail explicitly rather than producing an inaccurate ZIP.

**Cloudflare/browser research:** Cloudflare DirectoryBackup 1.0 stores `tar.zst` rather than ZIP; R2 and Workers streaming deliver the original bytes. MDN DecompressionStream support must be checked for Firefox/Chromium/WebKit at pinned target. Relevant sources:
- https://developers.cloudflare.com/sandbox/reference/directory-backups/
- https://developer.mozilla.org/en-US/docs/Web/API/DecompressionStream/DecompressionStream
- https://github.com/101arrowz/fzstd
- https://www.npmjs.com/package/it-tar
- https://gildas-lormeau.github.io/zip.js/

**Applicable rule → owner → proof:** Vite browser-safe package imports → actual build/CSP/browser tests; source containment → malicious archive fixtures; quota config → measured compressed/expanded bounds; ZIP fidelity → independent extracted ZIP compared with expected committed text/binary files. No UI/Form/Query/Platform mutation.

## Goal

Convert a verified immutable finalized-checkpoint `tar.zst` into a portable source-only ZIP **entirely client-side**, within explicit browser memory and archive safety limits.

## Required context / starting map

Read `AGENTS.md`, `apps/control-panel/AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/code-architecture.md`, `docs/control-panel-frontend.md`, `docs/configuration.md`, `docs/testing.md`, `docs/external-dependency-research.md` and Task 389. Inspect `apps/control-panel/package.json`, browser bundling, `apps/platform/src/sandbox/source-backups.ts`, `project-sandbox.ts` and native synthetic checkpoint fixtures.

## Scope / implementation decisions

Implement a small browser converter accepting a bounded archive and expected size/SHA, returning a ZIP Blob. No server ZIP, R2 ZIP object, extra Worker deployment or agent export tool. Prefer a simple size-limited memory implementation initially rather than a streaming-to-disk framework. **Measure realistic peak memory and CPU**, especially on phones; if needed use one same-origin Vite Web Worker to avoid freezing UI. No giant unbounded `arrayBuffer` before size checks. If the measured safe ceiling makes normal project ZIP impossible, report the blocker and revisit the mechanism rather than increasing limits blindly.

## Implementation playbook

### Milestone 1 — pinned real TAR fixture proof

Pick minimal dependable package versions and convert an actual synthetic Cloudflare DirectoryBackup including binary data, nested directories, long PAX filename, safe symlink, `.git/`, tracked dotfile and ignored cache. Extract ZIP independently and compare bytes/modes. Record bundle size and target browser behavior.

### Milestone 2 — corruption, bounds and cleanup

Verify compressed SHA/length and enforce expanded bytes, per-entry and count ceilings during processing. Reject truncated/malformed TAR, path traversal, duplicates and unsafe links before offering Blob. Abort/cancel frees intermediate buffers, object URLs and workers. Add targeted negatives without redundant third-party primitive tests.

## Failure / recovery cases

Wrong digest, missing/oversized archive, corrupt zstd/TAR, unsafe link/path, decompression bomb, browser without native zstd, cancellation and memory pressure must show a safe failure; **never** return a partial ZIP.

## Verification ladder

Focused converter tests and one actual target-browser codec check, then `corepack pnpm --filter @vibeeasy/control-panel test`, browser typecheck, architecture/docs checks and final fresh `corepack pnpm check` when ready. Task 392 owns real R2 hosted acceptance.

## Documentation impact / acceptance criteria

Update current frontend docs only for actual implemented limits/codec.

- [ ] Valid genuine checkpoint TAR produces a ZIP preserving committed source content, binaries, modes/safe symlinks.
- [ ] `.git/` and recovery files omitted without omitting ordinary hidden source.
- [ ] SHA, compressed/expanded/per-entry/count and unsafe TAR negatives fail before a ZIP is returned.
- [ ] Pinned, CSP-compatible browser implementation works without assuming universal native zstd.
- [ ] Bounded memory/CPU and cancellation verified; focused/complete checks and residue cleanup recorded.

## Stop condition / completion report

Stop at the reusable browser conversion module and focused tests. Report pinned packages, actual fixture fidelity, browser compatibility, measured limits, errors, focused/fresh gates, cleanup and Task 391 handoff.
