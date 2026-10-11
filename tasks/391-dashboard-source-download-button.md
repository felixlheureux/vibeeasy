# Task 391 — Download Source Code Button in the Project Dashboard

**Status:** Complete — 2026-10-11
**Priority:** P1
**Depends on:** [389](389-checkpoint-archive-stream-endpoint.md) and [390](390-browser-checkpoint-tar-to-zip.md).
**Next:** [392](392-checkpoint-download-hosted-acceptance.md).

## Task-size gate

One UI action in the existing Project header and explicit BFF binary stream mapping, plus focused tests; two milestones, one user-initiated read/download failure model. No new page, generic export service or Project mutation.

## Engineering-quality gate

**Current authoritative path:** `apps/control-panel/src/features/projects/components/project-selection.tsx` owns the Project name/Refresh header. `apps/control-panel/src/worker.ts` is the same-origin BFF and explicit API route map; Task 389 owns the human-only backend stream. Task 390 owns zstd/TAR/ZIP conversion; `useAccountScope`/project Query own account and Project scope. No blob in Query cache.

**Known-good:** Reuse shadcn Button, existing error treatment and Dashboard session BFF; no TanStack Form (this is a fieldless read/download action). `ProjectResourceSchema` can expose optional `checkpoint_available` from 389; missing on an older deployed server is **unknown**, not false or true.

**State/races/retry:** User explicitly clicks; fetch current finalized archive with no auto checkpoint/deploy/ensure. If another checkpoint finalizes during conversion, the received exact metadata still identifies a single archive. No finalized checkpoint → disabled with "Save a checkpoint before downloading". Allow archived owned Project. Cancel/route departure/account switch must abort/discard late results and free Blob/object URL. Prevent simultaneous duplicate conversion and don't claim success until an actual ZIP is produced.

**Trust:** Private source may contain user-committed secrets. Human-only cookie at both BFF and Platform, never Bearer/mixed, direct R2 key or public URL. Stream bytes through BFF without buffering in Worker. No logs/telemetry of source, tokens, hashes tied to user, ZIP bytes or raw archive. Preserve `private, no-store` and safe type/length/SHA metadata for converter.

**Research/Cloudflare:** R2 Object body/Workers Streams permit pass-through without full Worker memory buffering. Browser converter uses bounded `ReadableStream` consumption and `URL.createObjectURL` for standard ZIP save; test actual Firefox/Chromium behavior and revoke at a safe time, not before download starts.
- https://developers.cloudflare.com/workers/runtime-apis/streams/
- https://developers.cloudflare.com/workers/platform/limits/
- https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static

**Applicable rule → owner → proof:** shadcn/design-system → accessible responsive 44px button; REST/BFF → human cookie-only bounded binary stream; Query/scope → abort on identity/route change; error boundary → safe no-checkpoint/corrupt/oversize state; real Chromium → ZIP downloaded, not just mocked API. No new Form, production, preview or browser-Run behavior.

## Goal

Give humans a **Download source code** button in the existing dashboard Project header that saves the **latest successfully finalized checkpoint** as a clean locally built ZIP.

## Required context / starting map

Read `AGENTS.md`, `apps/control-panel/AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/design-system.md`, `docs/control-panel-frontend.md`, `docs/testing.md`, `docs/debugging.md`, Tasks 389–390. Inspect `apps/control-panel/src/features/projects/components/project-selection.tsx`, `features/projects/api.ts`, `queries.ts`, `apps/control-panel/src/worker.ts` and `worker.test.ts`, `apps/control-panel/src/lib/api/client.ts`, Task 390 converter, `packages/contracts/src/projects.ts`, current local Chromium Project header fixture.

## Locked decisions and scope

Exact button label **Download source code**. Helper: **Latest saved checkpoint — unsaved changes are not included.** Place next to Refresh Project without new tab/modal or GitHub workflow. When no checkpoint, disabled/readable explanation, **not** starter ZIP; unknown availability cannot assert an available download. Archive is converted and downloaded client-side; no raw `.tar.zst` end-user download, server ZIP or backup-creation fallback.

Expected changes: BFF exact Project archive path/response forwarding, existing Project feature API/header, a small converter invocation, relevant UI/BFF tests/docs. Do not change backend checkpoint selection, Cloudflare DNS/R2 bucket, browser preview, deployment, application source or Task 390 conversion internals.

## Implementation playbook

### Milestone 1 — authenticated binary BFF transport

Map only the specific same-origin archive download endpoint, validate canonical Project ID and Origin/Sec-Fetch for cookie reads, forward only human Cookie through service binding. Forward only whitelisted Content-Type/Length/checksum/no-store headers and body stream, not R2 object keys or raw upstream provider headers. Abort forwards cancellation. Deny Bearer/mixed/foreign; safe binary errors, no full-body `arrayBuffer` in Worker.

### Milestone 2 — button and ZIP download

Enable only when authoritative Project metadata confirms checkpoint; show loading/conversion and accessible error state, prevent duplicates, use Task 390 SHA-verified converter, create local ZIP Blob download with stable Project name and abbreviated source commit, and clean up on success/cancel/route switch. Keep all zip bytes outside React Query, localStorage or Zustand. Test long names, archived Project, keyboard/touch, phone width and source error paths in compiled/local Chromium.

## Failure / recovery cases

No checkpoint; legacy unknown status; 401/403/foreign; corrupt/missing R2; oversized bytes; canceled conversion; source checksum mismatch; archived owned Project; account/Project switching mid-download. Neither errors nor download attempt should wake Sandbox or checkpoint.

## Verification ladder

Run selected component and Worker tests, actual local Auth/Platform/PostgreSQL Chromium download, then `corepack pnpm --filter @vibeeasy/control-panel test`, `corepack pnpm check:architecture`, `corepack pnpm docs:check`, fresh complete `corepack pnpm check`. Task 392 owns hosted R2/browser proof.

## Documentation impact / acceptance criteria

Update `docs/control-panel-frontend.md` for real implementation and limits.

- [x] Accessible responsive button near Refresh Project; truthful checkpoint absence/unknown/archived states and explanatory text.
- [x] Owner's dashboard loads the exact server-selected archive through private BFF and downloads a SHA-verified source-only ZIP via browser.
- [x] No archive buffered in backend Worker or cached in client Query; client memory strictly bounded.
- [x] No checkpoint/ensure, source mutation, preview link or Live deployment side effect.
- [x] Cancel, auth error, corrupt/oversize, account/route change handled with focused and real browser tests; complete gate clean.

## Stop condition / completion report

Stop once dashboard UI/BFF and browser-produced ZIP are proven locally, preserving Task 392 hosted acceptance. Report UI states, transport, ZIP proof, browser tests, security/cleanup and final deterministic evidence.

## Implementation notes — 2026-10-11

Docs impact: control-panel-frontend.md + testing.md. Authoritative path remains
ProjectsService/immutable checkpoint ledger → source archive route → exact BFF
mapping → central browser transport → Task-390 converter. PostgreSQL selects
one immutable source; the UI owns one cancellable attempt and no durable state.
Account-generation checks and route-keyed teardown fence late results. Source is
untrusted/private; existing codec quotas own all archive allocations. No retries,
compute, source writes, checkpoint or deployment calls are introduced.

The filename requires the received exact checkpoint commit, absent from Task 389's
original headers. The existing selected checkpoint's commit is now returned as
X-VibeEasy-Source-Commit; no second metadata read or selection change. Cookie-only
BFF reads require matching Origin or browser Sec-Fetch-Site same-origin and reject
Authorization even when empty. Upstream errors are cancelled/replaced with fixed
canonical problems; successful bodies pass through with a header allowlist.

Research: pinned dashboard Worker compatibility date 2026-09-28, Workers types
5.20260921.1, Vite/React/Playwright from the unchanged lockfile; current official
[Workers streams](https://developers.cloudflare.com/workers/runtime-apis/streams/),
[Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/),
[MDN Blob URL creation](https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static)
and [release](https://developer.mozilla.org/en-US/docs/Web/API/URL/revokeObjectURL_static)
checked. Pass-through streaming is documented; next-task Blob release requires
actual browser download proof, rather than treating anchor.click as completion.

Focused BFF/button proof initially passed 68/68. Worker tooling types then found
Headers.keys is absent from its installed type surface; assertions now use the
supported forEach API, preserving exact allowlists. No product workaround.

Local experiment: does ordinary human Auth → dashboard BFF → Platform/PostgreSQL
checkpoint selection produce a real browser ZIP through the compiled codec?
Selected local journey uses a genuine retained synthetic archive with exact owned
local R2/DB metadata fixtures; no hosted resources, Sandbox or production release.
Component mocks cannot establish stream/browser/CSP/download behavior. Existing
local launcher/smoke own process, identity and DB teardown; exact R2 cleanup must
precede Project deletion. First startup failed before service access with EPERM
inspecting loopback; retry uses authorized local execution, no timeout change.

First real-local journey established ordinary login, dashboard creation, finalized
DB fixture and enabled header. Playwright's 30s download-event clock expired; no
ZIP event was observed. Exact R2 deletion and identity/Project cleanup completed.
Evidence: /private/tmp/vibeeasy-391-browser-local.log. The failure does not identify
an anchor, converter or transport defect. Next focused run adds safe archive
status/commit and UI completion assertions before waiting on the download event,
with unchanged timeout and exact fixtures. Hypothesis: the transport/converter
fails before Blob save; 200 + prepared feedback would falsify it and isolate save.

Second local run confirmed 200 archive response and correct selected commit;
conversion showed the fixed integrity failure before Blob save. This rejects an
anchor/revocation hypothesis. Evidence: private second-run log. Exact R2/DB
cleanup completed. Stop repeating the download-event method: next inspection
compares BFF recorded length/SHA and actual bytes before invoking conversion.
Hypothesis: forwarding changes length metadata or bytes; exact length/digest match
would falsify it and isolate browser transfer/Worker framing. Only synthetic safe
assertions, never raw source diagnostics; unchanged clocks and fixture ownership.

Focused raw inspection confirmed missing Content-Length at the actual browser
boundary (expected 17,738, absent). The current official Workers Response docs
confirm manually supplied Content-Length is not authoritative for generic streams.
The corrected transport carries recorded X-VibeEasy-Source-Size alongside SHA and
commit; Content-Length remains optional HTTP framing and, when present, must
agree. The converter API/limits are unchanged. This is a supported metadata fix,
not buffering or a provider-specific FixedLengthStream added to the BFF.
Next local run tests the causal correction with unchanged fixtures/clocks and
independent received-byte comparison. Previous failures are retained privately.

After the recorded-size correction, exact local body length/digest assertions
passed. The first codec load then triggered Vite's logged late dependency
optimization and page reload (3:40:08 PM), tearing down the private attempt as
required. This is a different confirmed development-only boundary. Current Vite
optimizeDeps.include supports eager optimization of imports not found by the
initial scan; the three pinned Worker codecs are now explicit. No converter,
CSP, timeout, source or provider behavior change. Docs impact additionally includes
architecture.md (actual size/commit headers) and local-development.md (dev-only
codec discovery). Next run uses settled restarted Vite and unchanged local proof.

Corrected real-local transport/conversion/save passed three actual download events
and independent ZIP extraction at 1440/375/320px. Terminal navigation assertion
used a hidden desktop Guide link at mobile width, expiring its 30s action clock.
Only fixture navigation is corrected to open the real mobile menu first; no
product change. Exact R2/DB cleanup completed. The fresh local run checks this
terminal assertion with the same verified download path.

Compiled experiment: normal dashboard build then Chromium and Firefox against
actual emitted product assets/CSP with bounded synthetic HTTP archive/identity
fixtures. Question: does final Blob revocation preserve real save behavior, and
do archived/long-name/absence/unknown/errors/cancel/route states work across both
browsers and light/dark/reflow? Local real services cannot substitute for emitted
Worker bundling or Firefox. Target costs: one normal build, two owned browser
processes, temporary loopback server/ZIP directory; finally teardown removes all.
No hosted/provider resource or deployment. Separate HTTP fixture proof does not
claim backend auth/persistence. Required panel suite is the affected owner after
74/74 focused tests passed; no complete gate until these proofs settle.

Real-local clean journey passed with exact R2 deletion and fixture identity/Project
cleanup. Compiled Chromium passed light/dark, 1440/375/320px, ZIP extraction and
negative/cancel/route tests. Firefox failed before page creation with “Could not
find profile folder”; isolated launch with canonical /private/tmp reproduced.
Current upstream [Playwright issue 42768](https://github.com/microsoft/playwright/issues/42768)
and Mozilla bug 2062988 describe macOS 27 TCC app-data startup failure; this host
is Darwin 27. No permission/sandbox bypass, binary patch or dependency upgrade.
Reassess method: use the official pinned Linux Playwright container for Firefox,
with an owned loopback browser endpoint and client loopback forwarding. Current
host cannot establish Firefox behavior. Container/process teardown is exact-owned;
no platform Sandbox or hosted Project resources, and no mutable host browser data.

Affected dashboard suite: 369/371 passed; two existing preview tests forbade the
word Checkpoint across the whole document, now legitimately in the source header.
Retain whole-document secret/capability/provider-ID rejection; operational-word
rejection remains on the actual Working boundary. This scopes the assertion to
its owner while retaining every preview sandbox/referrer/storage/request assertion.
Focused unchanged consumer tests will precede final affected/full acceptance.

Focused preview admission regression passed 2/2 with all privacy assertions
retained. Tooling found TypeScript narrowing across an async route callback in the
browser harness; its owned deferred release now uses a typed mutable object.
No product behavior change. Final save cleanup also clears a prior release timer
before another attempt and releases any URL on save failure; no debug override.

Cleanup before acceptance: local launcher will stop only its owned Auth/Platform/
dashboard/log-reader children; shared PostgreSQL remains user-owned. All local
journey R2 objects were deleted before Project/identity teardown. No provider
Sandboxes, deployments or hosted resources were created. Preserve unrelated
human changes to tasks/_notes.md. Browser screenshots, if captured, contain only
synthetic fixture names and live privately outside the worktree.

The local stack settled via the launcher’s normal signal cleanup (exit 130 after
owned child shutdown). PostgreSQL is retained as the existing shared developer
service. Product candidate is clean; current focused types and affected dashboard
suite rerun after the assertion correction. Official Playwright 1.63.0-noble image
pull is in progress for isolated Firefox proof; no repeated host launch.

Linux Firefox experiment owns container `vibeeasy-task391-firefox-20261011` using
official `mcr.microsoft.com/playwright:v1.63.0-noble` and matching npm Playwright
1.63.0. Only a randomly assigned 127.0.0.1 port is published; runs as pwuser with
normal Docker security. Current official Playwright Docker/connect docs checked.
The harness’s optional --firefox-ws accepts only a loopback WebSocket endpoint;
client exposes loopback for the owned temporary product listener. It is explicit,
not a silent skip or a host-privacy/security workaround. Exact container removal
and private test-artifact cleanup are required; immutable downloaded image cache
may remain as an ordinary dependency cache, without test/source state.


Final local proofs: ordinary real Auth/BFF/Platform/PostgreSQL/local R2 journey
passed, with three browser ZIP downloads and independent Python text/binary/hidden
source/mode/.git-exclusion checks. Compiled final Chromium and Linux Firefox both
passed light/dark at 1440/375/320px; Chromium’s 375px action uses real browser touch
input, other saves use keyboard Enter. Actual ZIP events/extraction, long/archived
identity, unknown/no-checkpoint, checksum/size/auth errors, cancel, route departure
and BroadcastChannel account replacement all passed with exactly three success
downloads per context and no partial/late downloads. Desktop/mobile rendered
screens were inspected: adjacent desktop actions, readable wrapping helper/name,
stacked mobile controls and no horizontal overflow. Temporary screenshot capture
code/files were removed before the accepted clean browser run. Existing limits
and all converter internals remain unchanged.

Final focused clean regressions passed 74/74; checkpoint PostgreSQL selection
passed 4/4 with distinct old/new commit headers across finalization. Affected panel
suite passed 371/371, browser/Worker/tooling types and architecture/docs checks
passed. Cosmetic shared Alert/status and wrapping action-row refinements are also
covered by final focused/compiled acceptance; fresh gate will cover all owners.
Native Firefox remained blocked by macOS app-data access; matching official Linux
image digest is sha256:eff16c30e6f3f4af0a03fa4b706120d5e9b0891c344a27d64559aff5900a4a27.
No host privacy settings, browser binary, trust/CSP, timeout or dependency pin changed.

Fresh-gate question: does the cleaned final candidate preserve all deterministic
repository/DB/workerd/native/type/build/static owners? New evidence is final real
local path, final compiled two-browser failure/lifetime/save proof and focused
regressions. Cheaper focused tests cannot establish compatibility across all
owners. Required fresh corepack pnpm check targets existing local fixtures only,
with established exact teardown; no hosted deployment or provider suite. Browser
container, local development children and temporary ZIP/screenshot fixtures are
settled; standard immutable Docker image cache remains, without source/test state.
Private validation logs are retained as bounded failure/acceptance evidence.
Unrelated human tasks/_notes.md changes remain untouched. No debugging probes,
bypasses, scratch source or diagnostic configuration remain in the candidate.


## Completion and Task 392 handoff

Fresh final `corepack pnpm check` passed **32/32 tasks, zero cached**, 5m16.175s.
Final dashboard **371/371**, Platform PostgreSQL **491/491**, workerd **71/71**,
and every existing test/type/build/static owner passed. Gate evidence:
`/private/tmp/vibeeasy-391-check.log`. Focused **74/74**, selected real PostgreSQL
**4/4**, actual real-local source download, compiled Chromium and matching Linux
Firefox light/dark/desktop/phone/reflow/keyboard/touch/error/cancel/route/account
proof passed separately. Earlier failures remain explicitly failed evidence;
no timeout, coverage, trust boundary or required acceptance was waived.

Docs impact: updated architecture.md for recorded size/commit transport,
control-panel-frontend.md for the actual private read/save/lifetime owner,
testing.md for explicit local/compiled browser proof and local-development.md
for eager pinned codec discovery. Queue/index now select Task 392. Task 392's
active framing identifies the recorded size header; completed 389–390 evidence
remains historical and unchanged.

Debug residues: removed temporary screenshots/capture code and all temporary
ZIP/build fixture directories and the stopped owned developer log run
.dev-logs/local/2026-10-11T19-35-50.548Z-94896 (relevant failure evidence retained
in the private aggregate log/task notes). Exact-owned Firefox container 5e2d2221ebe9 was
stopped and automatic removal verified by an empty exact-ID listing. Owned local
Auth/Platform/dashboard/log readers are stopped; R2 objects and isolated test DBs
settled through exact fixture teardown. Shared developer PostgreSQL and immutable
Playwright image cache are intentionally retained as ordinary developer/dependency
resources, without source/test state. Private Task-391 logs/receipt remain at
/private/tmp/vibeeasy-391-* with mode 0600 as redacted failure/acceptance evidence;
no raw archive or ZIP is retained there. Worktree/tracked/untracked audit contains
only intended product/test/docs changes plus the unrelated human tasks/_notes.md
edit, which was preserved. No unresolved owned resources or debug configuration.

Task 392 owns development rollout and real hosted R2→dashboard ZIP, unsaved-edit
exclusion, second checkpoint, cold/archived ownership/security and hosted cleanup.
No deployment, hosted acceptance, physical-phone or native macOS Firefox success
is claimed by this task.
