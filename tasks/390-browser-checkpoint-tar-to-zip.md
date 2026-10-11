# Task 390 — Browser Conversion of Verified Checkpoint TAR to ZIP

**Status:** Complete — 2026-10-11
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

- [x] Valid genuine checkpoint TAR produces a ZIP preserving committed source content, binaries, modes/safe symlinks.
- [x] `.git/` and recovery files omitted without omitting ordinary hidden source.
- [x] SHA, compressed/expanded/per-entry/count and unsafe TAR negatives fail before a ZIP is returned.
- [x] Pinned, CSP-compatible browser implementation works without assuming universal native zstd.
- [x] Bounded memory/CPU and cancellation verified; focused/complete checks and residue cleanup recorded.

## Stop condition / completion report

Stop at the reusable browser conversion module and focused tests. Report pinned packages, actual fixture fidelity, browser compatibility, measured limits, errors, focused/fresh gates, cleanup and Task 391 handoff.

## Implementation notes — 2026-10-11

Docs impact: control-panel-frontend.md, configuration.md and testing.md.
Authoritative source remains Task 389's selected immutable stream. Conversion
owns no durable state or mutations; one caller-owned signal cancels the read and
terminates its dedicated worker. Source/archive content remains untrusted data.

Fixture experiment question: does the pinned actual DirectoryBackup producer's
PAX TAR, binary data, executable and safe link round-trip through browser codecs?
Research now identifies Sandbox 1.0.0 commit
`f9e972a14123bef3b93e9bb337bab6e83419fe7e` and its Rust PAX producer. A handcrafted
TAR cannot establish actual upstream layout. Scope: one synthetic, independently
selected native backup fixture using the existing offline Docker image, workerd
and local R2; no hosted resources, no image build or recovery/deployment journey.
Existing lease/container/image/backup teardown owns cleanup; temporary capture
probe is removed after preserving the bounded synthetic fixture. Target costs:
one local Sandbox container and disposable R2 object. Native proof does not
establish hosted R2/browser behavior (Task 392).

First native capture passed (1/1 selected, exact cleanup 3 owned creations,
zero residue), but workerd's console output did not forward fixture bytes.
The next fixture-only run changes the observation mechanism to an owned bounded
loopback sink, preserving the same capture and teardown. Earlier archive has
already been deleted by teardown; inspecting it cannot recover the bytes.

Focused initial proof: 40/40 converter/lifetime assertions passed; actual native
capture 1/1 passed with 3 owned creations/zero residue. Chromium runs under the
unchanged dashboard CSP passed without native DecompressionStream. Genuine
checkpoint conversion was 43–75 ms; 28 MiB source conversion was 219–231 ms,
with live page heartbeats and sampled Worker heap+backing storage 97–101 MB.
Narrow viewport + renderer 4x CPU is measured local proof, not a physical phone.

Review found path-prefix maps could magnify deeply nested path memory. The
candidate now uses a bounded trie with implicit nodes charged to the same entry
cap, plus a 4 KiB path allocation. The full zip.js root unnecessarily bundled
unused inline WASM/worker support (208,753 bytes); its supported core-only export
is selected before final browser/build proof. Neither codec workers/WASM nor
native zstd are required by stored ZIP entries. Follow-up scope: focused bounds,
actual compiled browser and fresh gate; no new native/cloud capture is needed.

Research: current official [DirectoryBackup](https://developers.cloudflare.com/sandbox/reference/directory-backups/),
[MDN native decompression formats](https://developer.mozilla.org/en-US/docs/Web/API/DecompressionStream/DecompressionStream),
[fzstd source/changelog](https://github.com/101arrowz/fzstd),
[it-tar source/changelog](https://github.com/alanshaw/it-tar),
[zip.js API/releases](https://github.com/gildas-lormeau/zip.js/releases),
[Vite Workers](https://vite.dev/guide/features.html#web-workers),
[CSP worker fallback](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/worker-src)
and [CDP heap sampling](https://chromedevtools.github.io/devtools-protocol/tot/Runtime/#method-getHeapUsage)
were checked against installed source/types. Pinned producer's
[capture.rs](https://github.com/cloudflare/sandbox-sdk/blob/f9e972a14123bef3b93e9bb337bab6e83419fe7e/crates/sandbox-tools/src/directory_backup/capture.rs)
confirms root-relative PAX, exact modes and link handling. Native zstd availability
is not assumed: JS fzstd is always used, tested with native API disabled.

Dependency install initially encountered restricted network and an ignored
iso-constants build. Its published browser constants need no installation script;
`allowBuilds.iso-constants: false` is explicit. Installer resolution drift was
removed before verification: existing importers/package versions remain intact;
only the three pinned codecs and their new transitive records were added.
Frozen install passed. No dependency/runtime/browser upgrade was introduced.

Clean candidate focused proof: 43/43 conversion/lifetime tests passed. Final
compiled Chromium checkpoint/28 MiB conversion, wrong-SHA and abort passed in
both viewport contexts under unchanged CSP with no native decoder, external
requests or auxiliary workers. Core-only Worker is 179,880 bytes; main fixture
entry 3,670 bytes. Final 28 MiB timing 377–428 ms with 33–36 memory samples and
peak sampled Worker heap+backing storage 98,634,009–101,712,917 bytes. Page
heartbeats continued; one Worker terminated per attempt. Chromium/Vite test
build/listener/context/CDP teardown completed. Actual hardware limits and
Firefox/WebKit remain unmeasured; no hosted R2 proof is claimed.

Final-gate question: does the cleaned candidate preserve all shared quota,
browser, Worker, database and repository owners with the new isolated Node test
owner and pinned codecs? New evidence: focused real archive/fidelity/negative
proof, actual compiled CSP/browser/cancellation, browser/tooling typechecks and
architecture/docs checks. A cheaper focused run cannot establish compatibility
across all existing consumers. Required fresh `corepack pnpm check` targets local
deterministic PostgreSQL/workerd/native fixtures only, with existing owned
teardown, no SaaS credentials or hosted changes. Expected cost: the repository's
normal two-task bounded gate. Temporary capture probes and owned sink are gone;
retained fixture is deliberate regression input, not debug residue.


## Completion and Task 391 handoff

Fresh final `corepack pnpm check` passed **32/32 tasks, zero cached**, 5m36.79s.
This includes dashboard **339/339**, Platform PostgreSQL **491/491**, Platform
unit **608/608**, workerd **71/71**, all existing test/type/build owners and full
static checks. Focused converter/lifetime **43/43**, shared config **33/33**,
browser/tooling/test typecheck, architecture and docs checks passed separately.
No required acceptance was waived, coverage weakened or timeout increased.
Final gate evidence: `/private/tmp/vibeeasy-390-check.log`.

Debug residues: removed temporary native capture test, loopback sink, copied
archive, upstream research/scratch files and original-file scratch copy. Genuine
synthetic checkpoint plus its provenance README are intentionally retained as a
regression fixture. Both native runs verified three owned creations and zero
residue; R2 object deletion, lease/compute/image teardown and browser/listener/CDP
settlement completed. No hosted resources were created or changed. Private native
capture logs, initial/final browser measurement logs, dashboard test and full-gate
logs are intentionally retained as Task-390 evidence, with restricted permissions.
Tracked/untracked diff contains only converter/config/dependency/test/docs/queue
changes. No unrelated resources or files were removed; no unresolved residue.

Task 391 imports `checkpointArchiveToZip(body, { size, sha256 }, signal)` from
`features/projects/source-download/archive.ts` and handles `SourceDownloadError`
through its fixed local code/message set. Pass the authenticated BFF body and
Task-389 Content-Length/SHA metadata, retain one UI-owned download, and abort on
account/Project departure. The caller owns final Blob URL creation/save/revocation;
conversion creates no URL, upload, checkpoint, mutation or Query cache entry.
Limits: 16 MiB compressed, 32 MiB TAR/window, 8 MiB per entry, 4,096 raw entries/
source tree nodes and 4,096 UTF-8 path/link bytes. Unsupported source/archive
features fail explicitly; only completed source-only ZIPs are returned. The BFF,
header action and real hosted R2/dashboard proof remain Tasks 391–392.
