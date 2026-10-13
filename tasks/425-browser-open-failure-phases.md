# Task 425 — Report the Stage of Browser-Open Failure Safely

**Status:** Superseded — 2026-10-12; **not executable**. The human approved [428 — container browser verification](428-container-browser-verification-plan.md), retaining dashboard preview and retiring the MCP browser family. **Next executable:** [429](429-container-playwright-tooling.md).

**Historical scope below:** retained for traceability, not a current implementation or acceptance requirement. This task is not completed or passed. Preserve completed 422–423 records; the new integrated acceptance is [434](434-container-browser-hosted-acceptance.md). Do not start further remote-browser feature work from this specification.

## Task-size gate

One outcome: a failed browser open exposes a bounded trustworthy stage through existing errors and private correlation, without changing retry safety. Three coupled boundaries: browser error production, canonical safe error details, existing transport/model projection. One milestone. This extends completed 385; it does not repeat its taxonomy work or reopen historical acceptance.

## Engineering-quality gate

**A/B — path and reuse:** browser service/runtime/coordinator → `VibeEasyError` and shared safe-details schemas → existing REST/MCP serialization/model text. `apps/platform/src/observability.ts` owns typed `browser.open_phase_failed`; coordinator currently records an allowlisted observer attachment phase. Reuse safe cause sanitization, error ID and capture-once diagnostics.

**C — failure/retry:** Keep `browser.unavailable`, `preview.unavailable`, `browser.session_not_found`, explicit provider rate limit, quota and `browser.outcome_unknown` meanings. A stage locates the failure; it does not prove its cause, session absence, successful rollback or safe mutation replay. Preserve inspect-first and unresolved acquisition/closure accounting. A late failure must not overwrite the primary causal stage.

**D — trust:** Public stages are a small platform-owned enum, never exception messages, provider phase strings, URLs, signed paths, cookies, CDP coordinates, session IDs, customer DOM/source or stack traces. Unknown stays unknown. Private typed context remains bounded and correlated; no catch-log-rethrow reporting duplication.

**E — evidence:** Task385 already implemented browser-versus-preview classification. Current private `openPreview` phases are connect/context/page/navigate/response; broader acquisition and observer information is not a unified public-safe stage. Historical exact causes remain unverified unless existing error IDs/logs establish them. Missing historical telemetry does not justify repeated customer reproduction.

**F — constants:** Phase enum/details schema belong in `@vibeeasy/contracts`; private telemetry event shape stays in its existing owner. No timeouts, retries, limits, new logging backend or environment variables. Keep existing error/model text bounds.

**G — owner → proof:** `SafeErrorDetailsSchema`, `ErrorSafeDetailsMap`, `PublicErrorSchema` and `ProblemDetailsSchema` → invalid/extra/secret-bearing details rejected; `apps/platform/src/errors.ts` and actual REST/MCP consumers → the same safe stage reaches modern and content-only clients; `observability.ts` → existing error ID/stage correlation without raw causes. No frontend redesign or new error service.

## Goal / why now

An agent/operator can distinguish failure to acquire/connect/prepare a browser, navigate or receive the application response, and attach observation, while retaining the existing honest browser-versus-preview distinction.

## Required context / starting map

Read `AGENTS.md`, [documentation contract](../docs/README.md), [agent interface](../docs/agent-interface.md), [code architecture](../docs/code-architecture.md), [architecture](../docs/architecture.md), [testing](../docs/testing.md), [debugging](../docs/debugging.md), [configuration](../docs/configuration.md), [template](TEMPLATE.md) and Task385's completion record.

Inspect `packages/contracts/src/errors.ts`, `apps/platform/src/errors.ts`, `browser/{service,cloudflare-runtime,observer}.ts`, coordinator browser methods, `observability.ts`, existing MCP error/text mapping and `scripts/diagnose.ts`. Include 422–424's actual final path. Do not change newer correct behavior to match the old planning baseline.

## Locked scope / open local decisions

**Expected to change:** browser-specific error enrichment, canonical safe-details schema/mapping and focused tests. **May change:** minimal typed private event or existing renderer/correlation plumbing where current boundaries discard the stage. **Do not change:** public tool names, broad error taxonomy/retry classes, acquisition/observer policy, source/checkpoints, dashboard, dependencies or monitoring infrastructure.

Exact phase names/coarse mapping remain open; distinguish acquisition, connection/target preparation, navigation, known application response and observer setup where established. Avoid a new code for every stage. Details are optional for old servers or genuinely unavailable evidence; absent never means healthy. Validate at the canonical boundary and preserve compatibility for actual consumers. Do not make an opaque provider phase into public policy.

## Evidence before implementation

Use existing authorized read-only `diagnose`/private error correlation for prior failures if error IDs, serving revisions and logs are available. Record established phase, serving revision and unknowns separately; do not assert that 422/423 explains every earlier error. No new hosted reproduction is needed merely to fill historical gaps.

This task does not introduce a new external provider operation. If mapping depends on a provider-specific status/exception, follow [external-dependency-research.md](../docs/external-dependency-research.md), inspect exact pinned types/source and [Cloudflare Browser Run](https://developers.cloudflare.com/browser-run/playwright/), then record guarantee versus observed/inferred classification. Do not broaden research into another lifecycle change.

## Implementation playbook

### Milestone 1 — one canonical safe phase from owner to client

Define browser-open safe details in the existing contract and enrich errors at the boundary that knows the failing stage. Carry them through current serializers and model text; do not parse human strings or duplicate transport mappings. Preserve private causes, code/retry/next-action and capture-once ownership.

Use focused failure injection at VibeEasy-owned ports to cover acquisition uncertainty/rate limit, connection/target failure, navigation uncertainty, established preview rejection and observer setup failure. Prove actual shared schema/REST/MCP output, hostile diagnostic redaction and unchanged retry/accounting; do not induce a live provider outage.

## Verification / documentation impact

Run selected contracts error tests and Platform browser/service/runtime/errors/HTTP/modern-and-legacy SDK tests, then the relevant existing AX recovery case. Inspect exact current selectors and report counts. Follow with affected typecheck, `corepack pnpm check:architecture`, `corepack pnpm docs:check` and fresh final `corepack pnpm check`. Final matching hosted browser proof belongs to 426; injected error cases are deterministic classification evidence, not provider outage evidence.

Update `docs/agent-interface.md` and relevant existing error/privacy sections of `docs/code-architecture.md`/`docs/architecture.md` only as the implemented contract changes. Keep the historical 383–385/393 records and current customer Projects untouched.

## Acceptance criteria

- [ ] Supported browser-open failure stages reach existing REST/MCP structured and text outputs as canonical allowlisted details.
- [ ] Unknown stages/causes remain unknown; browser failure still does not falsely establish preview/application failure.
- [ ] Error IDs/private evidence correlate where available without credential, provider identity or raw content leakage or duplicate reporting.
- [ ] Existing retry/next-action, acquisition uncertainty, quota and source-safety semantics remain unchanged.
- [ ] Focused boundary/AX and fresh deterministic checks, compatibility/docs and historical evidence limits are recorded.

## Stop condition / completion report

Stop at safe stage attribution. Do not add blanket retries, timeout increases, a diagnostics product or a second historical investigation. Report all [template completion fields](TEMPLATE.md#completion-report), actual phase-to-boundary proofs, redaction/compatibility, prior evidence versus inference and 426 handoff. Audit and report debug residues and exact owned cleanup.
