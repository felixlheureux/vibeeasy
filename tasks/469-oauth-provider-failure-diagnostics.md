# Task 469 — Capture OAuth Provider Failures Before Protocol Conversion

**Status:** Complete locally (2026-10-15); matching hosted OAuth source/caller evidence remains with 470. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 468. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Keep OAuth infrastructure failure reasons visible when the provider returns a normal protocol error response. One authorization/resource-server diagnostic handoff; separate from Better Auth admission Task 460. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** Auth OAuthAuthorizationServer onError/internal reason → existing Auth defect capture; Platform OAuthResourceServer validateToken callback → Auth RPC → canonical provider challenge. Reuse request-local capture and pinned provider hooks.

**State, trust and configuration:** OAuth protocol/challenge/status/header semantics, token/resource/scope/PKCE/CIMD protections remain authoritative. Invalid token/client/scope is expected; provider/metadata/transport failure may require operator evidence even when wire response is intentionally non-enumerating. No token/request/metadata URL body is safe to dump.

**Applicable rule → owner → proof:** Protocol failure fidelity → Auth oauth.ts and Platform mcp/resource-server.ts → actual provider-generated response retains standard semantics while selected internal cause/phase is captured once privately. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Keep OAuth infrastructure failure reasons visible when the provider returns a normal protocol error response. Pinned workers-oauth-provider explicitly exposes internal reasons, but Auth config sets onError to a no-op. Its resource server catches token validator exceptions into an unavailable response, bypassing Platform's ordinary thrown-error handler. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, apps/control-panel/AGENTS.md where dashboard code is involved, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`architecture.md`](../docs/architecture.md), [`configuration.md`](../docs/configuration.md), [`agent-interface.md`](../docs/agent-interface.md), [`beta-defect-runbook.md`](../docs/beta-defect-runbook.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/auth/src/oauth.ts` — no-op provider onError.
- `apps/auth/src/index.ts` / `entrypoint.ts` — request-local capture/lifetime and token RPC origin.
- `apps/platform/src/mcp/resource-server.ts` — validateToken service-binding callback before provider response conversion.
- `apps/auth/tests/runtime/oauth.runtime.test.ts` and `apps/platform/src/mcp/resource-server.test.ts` — actual provider/consumer proof.

**Confirmed gap at the planning baseline:** OAuth metadata-resolution failures can be rendered as invalid_client while the useful internal reason is discarded. Platform's token-validation transport failure can be converted to a response by the library without a Platform capture, even if the Auth worker never received the call. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Do not turn on raw Auth Worker logs: pinned provider warnings outside onError can contain untrusted protocol values; existing protected Sentry path remains the owner.
- Preserve provider challenge/status/header/non-enumeration behavior; diagnostic code must not replace protocol errors or weaken CIMD/PKCE/resource/scope checks.
- Capture selected internal category/reason and safe nested error evidence; do not trust all provider detail merely because its type says internal. Exclude request, tokens, client metadata URLs/query, headers and bodies.
- Expected protocol rejections stay quiet; distinguish transient upstream metadata/network failure from attacker-controlled bad input. Do not capture all invalid_client responses.
- Preserve source/caller correlation without reporting the same RPC failure twice; transport-only failures still need a caller owner.

**Expected to change:** Auth oauth.ts and Platform mcp/resource-server.ts plus narrow Auth capture context composition. **May change:** index.ts/entrypoint.ts current factory call sites and existing protected field projection. **Do not change:** OAuth framework replacement, custom token validation, provider patch/upgrade, enable raw logs, new consent/auth flow or named-host waiver reversal. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Read pinned @cloudflare/workers-oauth-provider 1.2.1 `src/oauth-error.ts`, `src/oauth-provider.ts`, `src/oauth-resource-server.ts` and the official 2026-10-01 v1 changelog. The hook supplies stable internal category/reason; CIMD failure can intentionally share invalid_client wire semantics. The resource server catches validator errors. Verify those exact paths and callback lifetime with the actual package. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Project accountable OAuth internal reasons

1. Inventory provider internal reason categories used by the current configured OAuth flows; distinguish expected security rejection from infrastructure failure.
2. Wire a narrow non-throwing Auth callback through existing capture context without retaining raw Request or protocol fields.
3. Preserve safe nested cause/phase before response conversion; leave the provider-generated OAuth response untouched and raw warning logs disabled.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Cover resource-server validator transport loss

1. Capture actual AUTH.validateToken transport failure at the Platform callback before the provider consumes it, retaining correlation to any available Auth source occurrence.
2. Use actual pinned authorization/resource server fixtures for metadata failure, ordinary bad client/token and validator rejection.
3. Verify hook/reporting failure cannot change challenges, token handling or response status; no duplicate terminal capture and no auth payload canaries.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 469-A | CIMD resolution/network failure rendered invalid_client | Selected internal category/reason/cause is privately discoverable; public protocol remains non-enumerating. |
| 469-B | Ordinary unknown client, expired/invalid token or insufficient scope | Correct protocol challenge and quiet expected outcome. |
| 469-C | Auth token RPC rejects before/after reaching Auth | Caller transport evidence retained; source linked where available, no invented Auth occurrence. |
| 469-D | Provider callback detail contains URL/token/request canaries | Useful safe category/reason survives; sensitive fields absent from actual SDK envelope. |
| 469-E | Capture callback throws or enqueue fails | OAuth response/security behavior unchanged; no recursion or raw fallback logging. |
| 469-F | Normal discovery/registration/token/refresh/authorization flow | Existing resource/scope/PKCE/CIMD policy and provider-owned behavior unchanged. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/mcp/resource-server.test.ts
corepack pnpm --filter @vibeeasy/auth exec vitest run --config vitest.runtime.config.ts tests/runtime/oauth.runtime.test.ts
```

Actual pinned provider invocation is required; calling a standalone callback with a made-up object is not protocol-boundary proof. Existing no-CIMD/security negative fixtures remain mandatory when touched. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** Final acceptance retrieves one owned provider-consumed OAuth failure and one relevant caller/source correlation; no new named ChatGPT/Claude observation is claimed or required beyond the explicit retained deferral. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/configuration.md` documents selected hook capture while raw Auth logs remain disabled; `docs/beta-defect-runbook.md` and agent-interface retain protocol-versus-domain distinctions. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [x] Actual provider-consumed infrastructure failures retain selected useful internal reason/cause.
- [x] Resource-server token validation transport failure has an accountable caller capture.
- [x] Expected OAuth rejection remains quiet and all public/security protocol semantics are unchanged.
- [x] No request/token/client metadata payload leaks and raw provider logs remain disabled.
- [x] Actual provider fixtures prove capture count, callback failure isolation and source/caller correlation.
- [x] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.


## Pre-implementation record — 2026-10-15

Authoritative path: pinned1.2.1 authorization-server onError plus request-local
AuthFailureCapture; resource-server validateToken callback plus existing Auth RPC.
One diagnostic handoff, unchanged OAuth outcomes/security/token validation, no
provider patch/upgrade or raw Auth logs. Ordinary client/token/scope rejection quiet.

Research: installed1.2.1 bundled oauth-error/provider/resource-server implementation
and declarations inspected; official v1 changelog https://developers.cloudflare.com/changelog/post/2026-10-01-workers-oauth-provider-1x/
and current https://github.com/cloudflare/workers-oauth-provider/blob/main/CHANGELOG.md; newer1.2.2/1.2.3 do not authorize an upgrade. CIMD's
CimdFetchError collapses both input and transport failures to metadata_resolution_failed,
with detail.message as text and metadataUrl; it already discards the native cause.
Capture only positively recognized pinned HTTP5xx/429 and timeout/network messages,
not all invalid_client or malformed/unsupported metadata. Select a fixed safe
explanation/status, never URL/request/body/detail dump. Unsupported unknown details
stay quiet rather than pretending to know infrastructure origin.

Current official Workers RPC error handling
https://developers.cloudflare.com/workers/runtime-apis/rpc/error-handling/
(updated2026-09-04) documents enhanced serialization on by default since2026-04-21:
serializable own fields/cause survive, identity/prototype/provider stack do not.
Both checked-in Workers dates2026-09-21 opt in. Reuse native-origin pattern: small
serializable Auth delivery receipt on a bounded/redacted error, actual SDK source
capture once; caller links receipt, captures transport/no-source failures itself.
No new token validator/RPC method or public contract; verify real workerd crossing.
If source delivery cannot be scheduled, caller remains accountable. Scheduled is
not searchable ingestion; actual delivery failure retains existing protected marker.

Sizing/rules: existing OAuth composition + narrow source/caller handoff and existing
protocol fixtures, one owned status-event schema if needed. Token known-value
redaction at outbound boundaries, original cause retained locally; no universal
provider/error framework, timing/concurrency/config variable. Focused real provider
and SDK evidence before fresh serial full gate; no cloud/deployment.

Focused first failure: Platform owner retained provider503 but emitted no transport
record. Test's positive cause/count assertion exposed an invalid child telemetry
context (phase belongs on canonical enriched errors). Corrected the owner to
`enrichError` before capture; no protocol/timing changes. Expected OAuthError
invalid_token/insufficient_scope explicitly bypass capture, proved with real provider.
Local workerd/SDK/RPC fixtures are serial, outbound metadata/Sentry bytes substituted
only by exact fixture host routes, native provider/KV/crypto and actual source/caller
code execute; all unexpected egress fails. No credentials or cloud provisioning.

Fixture reassessment: new auxiliary full Auth/Platform bundles exposed bare Node
builtins, then esbuild's documented prohibition on plugins in buildSync; alias
resolved those, but actual workerd startup now identifies dynamic CommonJS require
of node:events from the pinned pg dependency. No product failure or test assertion
ran in these config/startup failures; do not call no-tests green. Stop changing
OAuth/product behavior for this. Current hypothesis: auxiliary esbuild bundle lacks
the Node-compat require shim supplied by normal Wrangler/Vite composition. Inspect
current official Node module support and pinned bundler behavior, then run only
existing discovery test as a minimal runtime-init check, not the entire owner,
before running actual failure cases. No dependency upgrade or timeout change.

Runtime-init result: auxiliary CommonJS imports now use an explicit Node-compatible
createRequire banner and builtin aliasing; pinned workerd leaves import.meta.url
undefined for this fixture, so its builtins-only require receives a fixed test-only
file URL. Existing discovery1/1 passed,23 not selected,3.20s. No product shim or
compatibility/version change; full actual provider cases can now execute.

## Completion evidence — local candidate

Implemented: request-local Auth factory hook captures positively selected CIMD
infrastructure evidence before provider invalid_client conversion. Exact finite
`oauth_category=client-id-metadata-document`, `reason=metadata_resolution_failed`,
phase and HTTP status/owned explanation survive; raw detail, metadataUrl, Request,
body and headers do not. Unsupported/malformed/unknown client and normal invalid
token/scope remain quiet. Provider response/challenge/headers untouched; no retry.

Auth RPC still calls the same pinned validator/method. It captures bounded,
exact-token-redacted original type/cause/source frames and selected provider code
in the existing SDK, and serializes a small scheduling receipt on the safe error.
Auth's protected projection now preserves selected primitive code/status/phase/
operation fields as well as type/cause/frames. Platform links a scheduled source
receipt with one canonical status event; no duplicate Platform SDK event. A missing
or not-scheduled receipt captures the RPC cause once at the caller using existing
private projection/known-value redaction/enrichment. Receipt is scheduling evidence,
not SDK ingestion. No raw logs enabled, provider patch/upgrade, new validation/RPC
method, public schema or configuration knob. Actual dates remain2026-09-21.

| Case | Executed boundary / positive and negative evidence |
| --- | --- |
| A | Actual pinned authorization server with real workerd KV/crypto and exact fixture HTTP503 metadata returns unchanged401 invalid_client. Actual SDK envelope retains upstream503, exact internal category/reason/phase. Separately actual AuthWorker.fetch → Hono request-local capture → same provider → default SDK transport proves composition is wired, one envelope. |
| B | Actual provider unknown client, malformed/unsupported metadata and ordinary invalid token stay quiet; actual local OAuthError invalid_token401 and insufficient_scope403 preserve provider Bearer challenges with zero records. Existing wrong audience/expired/missing token cases pass. |
| C | Actual AuthWorker.validateToken inherited by test-only subclass, real pinned validator and faulting narrow KV port, crosses real enhanced Worker RPC into actual Platform handleMcp and pinned resource server. One Auth SDK envelope contains TypeError, 'Token KV read refused', nested 'Distinct token storage connection lost', ECONNRESET and exact caller-linked origin ID. Zero Platform platform.error/Sentry duplicates. A separate owned port rejection before Auth produces one actual Platform SDK envelope/private record with TypeError/EPIPE/nested caller reason, and no invented Auth record. Unconfigured Auth delivery returns not_scheduled and real caller fallback emits exactly one Platform occurrence with source reason/code. |
| D | Actual hook/HTTP/RPC/default SDK envelopes omit metadata URL/query/token, cookie, code/verifier, header/request canaries and raw arbitrary fields while retaining positive useful reason/category/code. Pinned upstream warning outside onError still appears in local console, corroborating why raw Auth collection stays disabled; it is not an SDK/privacy success claim for provider console. |
| E | Actual provider invocation with throwing hook keeps401 invalid_client. Default SDK source transport returning503 still leaves provider503 and one scheduled source attempt/caller link, no duplicate. Actual missing source SDK configuration exercises accountable caller fallback. Existing SDK sink/lifetime failure owners remain green; scheduled is not successful ingestion. |
| F | Entire existing real OAuth owner preserves discovery, DCR, S256/PKCE, client auth, resource/scope, KV persistence, code exchange/refresh and CIMD security; no-CIMD owner proves no fetch without the strict-public flag. |

Focused commands/results: Platform resource-server10/10; Auth Sentry12/12;
Auth OAuth runtime26/26 (3.81s total,351ms cases); no-CIMD1/1. Both affected
package `tsc --noEmit` passed. Architecture316 files and docs passed.
No zero-selected claim; init discovery1/1 was only a harness preflight.

One initial network test expected a Node outbound-service exception to become a
native fetch rejection; actual Miniflare bridge returns HTTP500. Preserve that
observation, not a false network claim. The real provider network case now injects
a TypeError at its actual owning fetch port (scoped/restored spy), then executes
pinned CimdFetchError/onError/SDK. Assertion remains the specific safe network
reason, while HTTP503 and real HTTP composition have independent actual-response
proof. No timeout/coverage/security relaxation or product workaround.

Expected negative RPC exceptions and SDK-delivery warning appear in workerd
console. The unconfigured-source run also emitted a runtime-cancellation warning,
while its real provider503, retained cause/ECONNRESET and one
actual fallback SDK envelope assertions completed; no Vitest unhandled test error.
This local runtime console is not hosted delivery evidence. Owned Miniflare workers,
KV/caches and request spies are fixture scoped and torn down; no cloud resource.
Auxiliary JS fixtures retain no production hook; normal bundles/imports execute,
with only owned external KV/transport faults and Node-compat fixture require setup.

Docs: configuration and defect runbook retain protocol/domain separation, finite
hook selection, source/caller stage lookup and scheduling-versus-ingestion meaning.
Before→after actual metadata boundary: unchanged401 invalid_client / 'Client not
found', now one SDK event with HTTP503/internal category/reason/auth.oauth.metadata.
Actual RPC boundary: unchanged503, now preserved source cause/code and matching
origin ID, or one original transport failure at auth.oauth.validate_token.rpc.

Hosted handoff:470 retrieves matching synthetic provider-consumed/source/caller
records on verified serving revisions. Roll Auth receipt support before Platform,
then verify both serving revisions before asserting no duplicate across a rollout;
a mixed older Auth revision has no receipt and activates accountable caller fallback.
No new named-host observation/waiver reversal, deployment or cloud call performed.
The existing449 BetterAuth session-catch and hosted Firefox-helper follow-ups remain.

Costly final gate record: focused/provider/native RPC proofs are green and the
coherent candidate passed affected types/architecture/docs. Question: does the
complete local repository retain all contracts? Task requires fresh full
`corepack pnpm check`; focused cases cannot establish that aggregate. Run once,
serially after worker teardown with unchanged32-task/Turbo limits, own log and
fixture-owned local cleanup. No cloud acceptance/deploy; remove log after recording.

First final gate:31/32 successful,0 cached,3m56.004s. Sole failing task was root
lint: two new auxiliary .mjs fixtures had not been formatted. All behavioral,
security, type, runtime and integration tasks passed. Preserve this first-failure
record; corrected only those two files with Biome. Complete lint now894 files,
0 errors (49 existing warnings/2 infos); affected real OAuth26/26 and Platform10/10
freshly passed on the formatted candidate. No product/timing/concurrency change.
Second fresh full gate is required final acceptance after this coherent formatting
correction; cheap full lint and affected proofs already resolved the exact failing
boundary. Same local target/32-task policy/owned log/fixture cleanup, no cloud.


Final fresh full `corepack pnpm check`:32/32 successful,0 cached,4m0.146s;
root admission relaunch1.694s, unchanged policy. All normal local Worker/PG/SDK/
UI/build/type/static tasks passed. First formatting failure remains recorded above.
Debug-residue review: only intended source, two retained test fixture workers,
existing-owner tests/config and docs/task ledgers changed. No probe/bypass, new
runtime knob, cloud resource, uploaded artifact or deployment. Scoped fetch spy
restored, native worker fixtures disposed by successful runner shutdown. Owned
logs removed after recording. No unresolved owned runtime resource; reusable468
local image remains its documented prerequisite. No CI/hosted-ingestion claim.
Fresh clean focused owner proof follows log cleanup; queue stops before470 under
the human's explicit cloud/deployment boundary.

Post-cleanup focused resource-server10/10 passed; docs and diff checks passed.
Final staging review contains only the declared implementation, retained fixture
workers/tests/config, active docs and queue/parent completion records. Full gate
is32/32 above; no final log or debug probe retained. Next470, not started.
