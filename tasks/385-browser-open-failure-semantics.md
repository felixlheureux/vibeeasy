# Task 385 — Distinguish Browser Verification Failure from Preview Unavailability

**Status:** Complete — 2026-10-11. Canonical browser classification, recovery guidance and fresh deterministic acceptance passed; coordinated development catalog cutover and hosted no-session classification accepted in Task 393.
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

- [x] Browser Run acquisition/connection/session/observer failures cannot masquerade as healthy-preview routing failure in REST/MCP.
- [x] Genuine inaccessible preview, explicit 429, local quota, auth denial and unknown session semantics remain correct.
- [x] Typed error definitions, public transport results, model guidance and private diagnostics agree with no provider secrets.
- [x] Focused negative tests, AX if applicable, fresh deterministic gate and scoped hosted evidence are accurately reported.
- [x] No extra provider retry/timeout/guardrail expansion, new status tool or telemetry framework.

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

## Implementation and verification record — 2026-10-11

Authoritative path: canonical contracts error catalog → existing VibeEasyError / REST / MCP mapping, BrowserService and CloudflareBrowserRuntime. ProjectCoordinator session generation and browser quota ledger retain authority; no lifecycle/lease/timeout change. HTTP readiness and browser evidence remain independent. Trust: provider/page data is untrusted; existing safe cause and phase telemetry stay private. Docs impact: architecture.md, agent-interface.md, code-architecture.md and testing.md; queue/index status follows final evidence.

Research before implementation: installed @cloudflare/playwright 1.3.6 source forwards persistent CDP options, repository Wrangler 4.147.0 and compatibility date 2026-09-21 unchanged. Current official [binding API](https://developers.cloudflare.com/browser-run/reference/browser-binding-api/), [guardrails](https://developers.cloudflare.com/browser-run/features/guardrails/), [limits](https://developers.cloudflare.com/browser-run/limits/) and [changelog](https://developers.cloudflare.com/browser-run/changelog/) rechecked. Acquire/connect/getSession/close are separate mechanisms; getSession may return null, guardrails remain fixed at session creation, account limits/inactivity are independent of HTTP ingress. No documented failed-acquire rollback guarantee found. Pinned behavior is not a guarantee about lost remote responses. Consequence: conservative inspection-first browser.unavailable, with no new provider call/retry or changed budget.

Hypothesis: every provider/session-only throw currently masquerades as preview.unavailable; retaining that code only for actual readiness/HTTP/bootstrap rejection will separate public diagnosis while preserving quotas and session cleanup. Falsifier: an injected browser failure changes preview readiness, releases unknown acquisition ownership, or a real HTTP rejection becomes a browser error. Smallest proof: focused catalog/service/runtime plus actual modern/legacy SDK framing; external outage injection cannot add useful safety and is not planned.

Focused catalog passed 60/60 and browser/error/modern+legacy MCP regression passed 93/93. Architecture passed. First AX attempt rejected stale canonical manifest description; aligned the existing manifest with discovery (no guard weakened). First package typecheck caught test-only literal-return inference and unchecked optional content; corrected both. Wrangler also attempted its default log outside writable roots; this is tooling environment output, not provider failure. No product hypothesis rejected or timeout changed.

Fresh acceptance checkpoint: required full corepack pnpm check on the cleaned coherent candidate, after focused/AX/type gates. Question: validate all consumers of the additive canonical error catalog and discovery guidance. Cheaper focused tests cannot cover every typed/frontend/runtime consumer. Scope: complete deterministic repository gate, zero cache, local Testcontainers/workerd/starter owners; no SaaS or provider mutation. Normal harness teardown owns temporary containers/processes; temporary output stays under /private/tmp and is removed after results are recorded. Existing 383/384 hosted evidence is reused only for unchanged session/readiness/lifecycle behavior, not described as serving this new catalog. No production outage injection or new hosted attempt is required to assign these conservative errors.

First complete-gate attempt stopped at the canonical manifest context budget (9 successful/16 scheduled, zero cached, 1m5.420s): estimated tool-description tokens reached 1,700 against the unchanged strict <1,700 bound. All prior first-failure evidence preserved here; no provider resource was created. Hypothesis: compacting only browser.open guidance restores the existing budget without weakening semantics. Description shortened from 182 to 161 characters; no test threshold, schema ceiling, timeout or runner policy change. Run focused contracts/SDK/AX unchanged, then a fresh complete gate because the discovery input changed.

## Completion report — 2026-10-11

Failure classification adopted: `browser.unavailable` (503, inspect_first, required private safe cause) for provider/session/context/observer/capture failures and unproven navigation failures. `browser.session_not_found` (409, after_user_action, forbidden provider cause) only when the authorized Project has no recorded session; its detail directs browser.open. Missing observation/context alone never claims expiry. Actual readiness/HTTP/bootstrap rejection retains preview.unavailable; explicit acquire 429, user quota and possible interaction effects retain provider.rate_limited, browser.quota_exceeded and browser.outcome_unknown. No new next_action, provider operation, lifecycle policy, timeout, retry or guardrail.

Public/error/REST/MCP/AX evidence: final focused contracts **60/60**, browser/service/observer/error/HTTP/modern+legacy SDK **93/93**; architecture and Platform typecheck passed. Final AX **17/17**, 31 tools, 66 calls, three recovered conflicts, zero unsafe retries; existing context ceiling unchanged. Fresh complete `corepack pnpm check` **32/32 tasks, zero cached**, **1,998 Vitest tests**, **5m35.588s** (2026-10-11 17:44–17:50Z); starter Node tests, real PostgreSQL, workerd, CLI, frontend/type/build and static owners passed. Initial full-gate context failure is preserved above; it is not a passing attempt.

Provider and cleanup evidence: reuse the unchanged happy-path/lifecycle portion of [Task 384](384-browser-run-open-failure-repair.md)'s full Browser Run loop (1/1, 97.671s) and independent readiness proof (1/1, 74.601s), serving Platform version `4859f7de-f506-4820-9393-19ca9cb76644`. Exact owned Projects `prj_01m4nz0h55f67sjatmtjzz8d7w` and `prj_01m4nz4s4sez5rjk1yd9g7ts80` were cleaned there at 17:10:17.351Z and 17:12:12.964Z. This evidence predates the new error catalog and is not a fresh hosted classification pass. No new hosted attempt, provider fault injection, deployment or cloud resource was created in 385. Classification is verified by deterministic narrow-boundary failures, not an induced production outage. New serving catalog/discovery rollout and hosted revalidation remain for the next coordinated development cutover/393 closure; historical Pew Pew causes remain unverified.

Backward compatibility: additive canonical codes, unchanged success DTOs/transport framing and tool count; both MCP generations and foreign plain coded errors preserve semantics. Older strict error-enum consumers must refresh to the new contracts on rollout; cached discovery must refresh. Shared source alone does not update remote servers. No leaking compatibility alias or weaker parsing.

Security/redaction: public errors carry only canonical detail/retry and optional error ID, never provider IDs, signed paths, cookies or raw page/provider payload. Existing safe private cause/phase telemetry remains unchanged and capture-once stays at the top-level boundary. Unknown acquisition retains its slot; an immediate second open does not reacquire. Observer startup cleanup, failed-close ownership, stale-origin fail-closed behavior, local quota, authorization and interaction inspect-first coverage remain.

Docs updated: architecture.md, agent-interface.md, code-architecture.md and testing.md describe the shared error distinction; docs/README.md and tasks/README.md advance current queue status. No configuration/runtime tuning change. No independently scoped follow-up implementation started. **Next executable: 386.**

Candidate identity: repository HEAD `efb47bfde1fd0693e7a1c4f6bc8f87fedea14b89` plus product diff SHA-256 `a8392e40e03ad83432be2ac24b3cbfc78e93456518eb32f7fa7d1dbf1808424c` over the canonical errors/manifest and browser service/runtime/MCP files.

Debug residues: removed exact-owned `/private/tmp/task385-check.log`, `task385-check-final.log` and `task385-wrangler.log` after preserving bounded failure/results above. No temporary product probe, debug route, trace, screenshot, bypass, timeout/retry override, scratch script or provider resource was created. Routine ignored generated/build outputs remain with their existing owners; no unrelated files or resources were removed. Final tracked/untracked review contains only intentional product/tests/docs/queue changes, with no untracked task residue. Post-cleanup focused regression passed **93/93**; final docs check and diff whitespace check passed. No unresolved owned cleanup. The complete gate's product/config/tests remained unchanged after its pass; subsequent edits only record completion and queue status.
