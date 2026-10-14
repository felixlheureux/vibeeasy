# Task 469 — Capture OAuth Provider Failures Before Protocol Conversion

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 468. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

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

- [ ] Actual provider-consumed infrastructure failures retain selected useful internal reason/cause.
- [ ] Resource-server token validation transport failure has an accountable caller capture.
- [ ] Expected OAuth rejection remains quiet and all public/security protocol semantics are unchanged.
- [ ] No request/token/client metadata payload leaks and raw provider logs remain disabled.
- [ ] Actual provider fixtures prove capture count, callback failure isolation and source/caller correlation.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.

