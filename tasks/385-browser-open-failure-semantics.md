# Task 385 — Distinguish Browser Verification Failure from Preview Unavailability

**Status:** Queued — 2026-10-11
**Priority:** P0 — agents misdiagnose healthy previews as unavailable.
**Depends on:** [384 — first-failure diagnosis/repair](384-browser-run-open-failure-repair.md); preserve its exact observed failure taxonomy.
**Successor:** late Task 37 consumes the final machine-facing error semantics.

## Task-size gate — before implementation

[x] One outcome: browser-provider/session errors have truthful public VibeEasy semantics separate from genuine preview routing/app unavailability.
[x] One canonical error catalog plus the existing browser service/adapter path; 2 milestones.
[x] A few bounded schema/adapters/tests touch points; not a second diagnostics/observability platform.

Split any independent request/session telemetry framework proposal; Sentry Tasks 111–113 remain later.

## Engineering-quality gate

**A/B — authoritative path.**
`apps/platform/src/browser/service.ts` and `cloudflare-runtime.ts` own Browser Run errors. `packages/contracts/src/errors.ts` is the single machine error catalog (`retry`/`next_action`), `apps/platform/src/errors.ts` the semantic mapper and private context owner; REST/MCP both consume it. `apps/platform/src/observability.ts` owns typed private browser failure phase telemetry; `scripts/diagnose` is the operator-facing correlation tool. Reuse them, do not add a transport-local string mapper or raw provider error.

**C — retry/state.**
A reachable preview does **not** assert Browser Run health. Browser session not found/expired is not the same as HTTP ingress 503, nor does an acquire timeout prove no browser session exists. Preserve existing quota ledger/lease state and lost-response rules. Explicit rate limit `provider.rate_limited` stays distinct. Retry class must match what can safely be attempted; do not promise immediate retry for unknown session ownership or convert an inspection-first state into `safe`.

**D — public/private trust.**
Public may reveal stable VibeEasy code/title/safe next action and an error ID; must not reveal Cloudflare IDs, provider responses, CDP endpoints, signed preview paths, cookies, customer source/DOM/console/trace, internal host coordinates or debug stack. Private typed logging may reveal bounded operation phase and allowlisted cause category, never raw thrown provider payload.

**E — external facts.**
Cloudflare supports separate browser `acquire`, `connectSession` and close operations, per-session guardrails and account limits; session loss/429 can happen independently of preview routing. Re-check pinned `@cloudflare/playwright@1.3.6` and latest official docs before assigning any public interpretation.
https://developers.cloudflare.com/browser-run/reference/browser-binding-api/
https://developers.cloudflare.com/browser-run/features/guardrails/
https://developers.cloudflare.com/browser-run/limits/
https://developers.cloudflare.com/workers/observability/logs/workers-logs/

**F — configuration/constant ownership.**
No new timeout, quota, retry interval, environment flag or diagnostic store. Existing `QuotaPolicy.browser`, `RuntimeConfig.browser`, typed telemetry and `ErrorCode` catalog remain owners. Any new error code/action is a **canonical public contract change**, not a free-form detail in the MCP text.

**G — rule → owner → proof.**
- Public schema → `packages/contracts/src/errors.ts` + generated consumers → typed REST `application/problem+json` and MCP result share exact semantics; direct invalid/error cases tested.
- Security → `VibeEasyError` and private telemetry → redaction bounds and no provider/browser secrets in public responses/logs.
- Agent instruction → `apps/platform/src/browser/mcp.ts` / `docs/agent-interface.md` → accurate recovery guidance to agents, no JSON/description duplication.
- Tests → `apps/platform/src/browser/service.test.ts`, `cloudflare-runtime.test.ts` and `packages/contracts/tests/errors.test.ts` → acquisition/connection/observer/HTTP unavailability distinct, without mocking business semantics.
- No React/dashboard/Form/Query change; no new release or provider API usage.

## Goal

A failed hosted browser session must no longer tell an agent "the preview is unavailable" when the HTTP preview is actually reachable, while legitimate preview failures keep their current truthful semantics.

## Why now / verified gap

The October 10–11 Pew Pew agent received ten public `preview.unavailable` errors, even as `workspace.status` often returned `preview.available`. Source currently throws `preview.unavailable` for Browser Run acquire/connect/context/navigation/observer failures as well as actual preview faults. Task 258 only separated workspace/HTTP preview status; it explicitly kept browser verification independent. Task 384 must identify the actual phase before this public classification is finalized.

## Required context / starting map

Read `AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/agent-interface.md`, `docs/code-architecture.md`, `docs/debugging.md`, `docs/testing.md` and `docs/external-dependency-research.md`. Inspect:
- `packages/contracts/src/errors.ts`, `packages/contracts/tests/errors.test.ts` — canonical code/retry/next-action definitions.
- `apps/platform/src/errors.ts` and `observability.ts` — typed mapping, capture-once, private allowed diagnostic fields.
- `apps/platform/src/browser/service.ts`, `cloudflare-runtime.ts` and `browser/mcp.ts` — browser failures; distinguish readiness check, quota, acquisition and observer attachment.
- `apps/platform/src/sandbox/preview-readiness.ts` — existing independent HTTP availability contract (observe only).

## Locked decisions / implementation choices

- Preserve `workspace.status` semantics from 258: ready/running/available means one successful authenticated HEAD, **not** "Cloudflare browser connected" or "app has no JS errors".
- Prefer a narrow `browser.unavailable`-style canonical code if confirmed semantics warrant it; final names, status and retry follow current error catalog conventions and Task 384 phase evidence.
- Maintain `preview.unavailable` for actual route/upstream/preview bootstrapping failure, not generic provider outages. Preserve `provider.rate_limited` and explicit `browser.quota_exceeded`.
- Existing browser `inspect/interact/screenshot` missing/expired-session handling should distinguish no-session/reopen guidance only where current authoritative state supports it; do not expand interaction mutation semantics.
- No raw Cloudflare failure strings in public `details`. Do not invent new "next action" if an existing retry/inspection contract suffices.
- No general-purpose telemetry pipeline, Sentry prerequisite or another status tool. No browser pooling, arbitrary waits, extra hosted attempts or preview availability flag mutation.

## Implementation playbook

### Milestone 1 — canonical classification with narrow tests

Trace all `preview.unavailable` throw sites in BrowserService/CloudflareBrowserRuntime. Map only browser-provider/session failures to the canonical browser-specific semantic code while preserving preview route/HTTP/unavailable cases and existing 429/quotas/authorization. Update canonical contract exports/tests and typed service/REST/MCP error results together. Verify exception cause containment and legacy typed consumers.

**Gate:** focused error catalog, service and runtime tests prove the *same reachable HTTP preview* can yield a browser-specific error without changing workspace state.

### Milestone 2 — model-facing recovery and acceptance

Align `browser.open` tool text and `docs/agent-interface.md` with the exact safe distinction (preview reachability vs Browser Run availability), without claiming a successful browser inspection. Keep model outputs compact and ensure modern/legacy MCP and direct REST errors agree. Reuse Task 383's hosted happy-path and, if safe, one focused browser-provider failure evidence path; no production outage injection.

## Tests and failure/recovery cases

- Real HTTP preview down → preview/workspace availability code, no false browser-session diagnosis.
- Browser provider acquire/connect/context/observer failure while HTTP preview healthy → browser-specific public classification and safe private stage/error correlation.
- Quota/429 and missing previous session → exact established policy, no blind retry and no leaked provider IDs.
- Unknown acquisition outcome → quota ownership not released until confirmed settled; public response does not promise rollback.
- Unauthorized/wrong Project/cross-origin → unchanged fail-closed behavior.

Focused commands:
~~~bash
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm check:architecture
corepack pnpm eval:ax
~~~
Use the actual supported AX selector/command after inspection, not a guessed new script. Complete with fresh `corepack pnpm check` and the relevant cloud evidence from 383/384, recording any material revalidation still pending.

## Acceptance / stop condition

- [ ] Browser Run acquisition/connection/session/observer failures cannot masquerade as healthy-preview routing failure in REST/MCP.
- [ ] Genuine inaccessible preview, explicit 429, local quota, auth denial and unknown session semantics remain correct.
- [ ] Typed error definitions, public transport results, model guidance and private diagnostics agree with no provider secrets.
- [ ] Focused negative tests, AX if applicable, fresh deterministic gate and scoped hosted evidence are accurately reported.
- [ ] No extra provider retry/timeout/guardrail expansion, new status tool or telemetry framework.

## Completion report

~~~text
Failure classification adopted and why:
Cloudflare pinned facts rechecked:
Public/error/REST/MCP/AX test evidence:
Provider and cleanup evidence:
Backward compatibility:
Security/redaction and debug residues:
Docs updated:
~~~
