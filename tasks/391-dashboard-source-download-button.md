# Task 391 — Download Source Code Button in the Project Dashboard

**Status:** Queued — 2026-10-11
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

- [ ] Accessible responsive button near Refresh Project; truthful checkpoint absence/unknown/archived states and explanatory text.
- [ ] Owner's dashboard loads the exact server-selected archive through private BFF and downloads a SHA-verified source-only ZIP via browser.
- [ ] No archive buffered in backend Worker or cached in client Query; client memory strictly bounded.
- [ ] No checkpoint/ensure, source mutation, preview link or Live deployment side effect.
- [ ] Cancel, auth error, corrupt/oversize, account/route change handled with focused and real browser tests; complete gate clean.

## Stop condition / completion report

Stop once dashboard UI/BFF and browser-produced ZIP are proven locally, preserving Task 392 hosted acceptance. Report UI states, transport, ZIP proof, browser tests, security/cleanup and final deterministic evidence.
