# Task 424 — Distinguish Current Browser Diagnostics from Retained History

**Status:** Superseded — 2026-10-12; **not executable**. The human approved [428 — container browser verification](428-container-browser-verification-plan.md), retaining dashboard preview and retiring the MCP browser family. **Next executable:** [429](429-container-playwright-tooling.md).

**Historical scope below:** retained for traceability, not a current implementation or acceptance requirement. This task is not completed or passed. Preserve completed 422–423 records; the new integrated acceptance is [434](434-container-browser-hosted-acceptance.md). Do not start further remote-browser feature work from this specification.

## Task-size gate

One outcome: an agent can tell which bounded browser events belong to the currently observed document and which are retained history. Three coupled boundaries: observer/ring, canonical inspect contract, existing model-visible renderer. One milestone; no new diagnostic store, UI or timeline service.

## Engineering-quality gate

**A/B — path/pattern:** `BrowserObserver`/`BoundedBrowserEvents` → ProjectCoordinator inspection → `BrowserService.inspect` → `BrowserInspectResultSchema` → REST and MCP `model-text.ts`. Reuse existing opaque continuation cursors, monotonic event sequence, strict event shapes, output parsing and bounded model text.

**C — state/history:** The current ring has an observer epoch and sequence; omitted cursor starts from sequence zero and reads retained history. Repeated reads can therefore repeat an old error. A navigation event alone does not attach the other events to a document. Define current document/navigation attribution separately from observer continuity. Repeated open/inspect is not navigation and must not reset history. Genuine observer restart/eviction/disconnect retains gap semantics; no inference that missing events prove a healthy app.

**D — trust:** Navigation references are bounded server-owned observation identifiers, not provider IDs, URLs or credentials. DOM/console/network content stays untrusted and normalized. Do not infer “fixed” from an empty page, a new epoch, absent cursor or absence of reported errors.

**E — external facts:** Define main-frame document replacement versus same-document/SPA changes from pinned Playwright events. Late network completion from an older document must not be falsely labeled current; preserve reliable request/document association or explicitly unknown attribution. No unsupported promise of exact source/HMR revision attribution.

**F — constants:** `BROWSER_INSPECT_LIMITS` owns public identifier/event/cursor bounds; `QuotaPolicy.observation` owns retention. Keep existing count/byte ceilings, bounded collection and attachment lifetime. No new timers, environment variables, retention service or unbounded request metadata.

**G — rule → owner → proof:** canonical schema-derived output → `packages/contracts/src/browser.ts`/`BrowserInspectResultSchema` → actual output parse and invalid-bound rejection; public consumers → REST inspect, MCP structured output and `mcp/model-text.ts` → consistent visible attribution for modern/content-only clients; compatibility → absent new fields from older servers remain unknown and existing cursors retain documented gap semantics. No frontend state/form work.

## Goal / why now

Old browser errors must remain available as history without being presented as evidence that the current document just failed.

## Required context / starting map

Read `AGENTS.md`, [documentation contract](../docs/README.md), [agent interface](../docs/agent-interface.md), [architecture](../docs/architecture.md), [code architecture](../docs/code-architecture.md), [configuration](../docs/configuration.md), [testing](../docs/testing.md), [debugging](../docs/debugging.md), [external research](../docs/external-dependency-research.md), [template](TEMPLATE.md), and the implemented 423 capture lifecycle.

Inspect `apps/platform/src/browser/{observer,service,http,mcp}.ts`, `apps/platform/src/mcp/model-text.ts`, `packages/contracts/src/browser.ts`, existing observer/HTTP/contracts/modern-and-legacy MCP tests and `tests/cloud/browser-loop.cloud.test.ts`. Treat the map as a starting point; retain newer correct behavior.

## Locked scope / open local decisions

**Expected to change:** observer/ring attribution, shared inspect schema and the existing browser text renderer, with focused tests. **May change:** thin service/coordinator serialization where the shared result passes through, and existing selected AX cases for interpretation. **Do not change:** acquire/reuse/authorization policy, source versions, public preview URL nondisclosure, error taxonomy, quotas, dashboard or persistence.

Choose the smallest bounded representation for current document identity and event attribution, with explicit unknown when not observed. Specify cursor-omitted semantics and continuation behavior in the shared descriptions; current versus history must be clear in both structured and text output. Do not clear events on every inspection/open or label the whole retained ring “current errors.” A within-document/HMR fix may leave historical errors in the same document; sequence/cursor history is still evidence, not an active-error count.

## External research questions

Recheck [Playwright Page](https://playwright.dev/docs/api/class-page) and [Request](https://playwright.dev/docs/api/class-request) against the pinned Cloudflare fork (official starting sources checked 2026-10-12). Which events identify a committed main-frame document, which same-document changes preserve it, and what attribution remains available after delayed request completion or observer reconnect? Record exact pins/source, documented versus observed behavior and implementation consequence; do not claim stronger guarantees than the APIs supply.

## Implementation playbook

### Milestone 1 — bounded, attributable inspect stream

Define the canonical compatible schema and observer-owned attribution together, then pass it through existing parsed results and model text. Preserve event sequencing, continuation and bounded memory; document any default-window change precisely. Cover first-navigation startup errors from 423, navigation to a new document, same-document changes, an old request finishing late, repeated no-cursor reads, continuation, overflow, stale cursor and observer restart in a few coherent focused scenarios.

**Gate:** actual schema/renderer/observer tests must agree before wider checks. Do not replace existing gap/truncation assertions with new ID-only tests.

## Verification / documentation impact

Run selected Platform observer and model-text unit tests, shared contract tests and existing REST/modern/legacy MCP boundary selectors. Find selectors in current Vitest configs and require nonzero discovery. Run the applicable selected AX scenario because interpretation changes, then affected typecheck, `corepack pnpm check:architecture`, `corepack pnpm docs:check` and fresh `corepack pnpm check` on the clean candidate. 426 owns the real Browser Run navigation/retention proof.

Update the canonical inspection/history semantics in `docs/agent-interface.md` and observation ownership in `docs/architecture.md`. Document absent-field/version compatibility; no duplicated schema catalog in prose or promise of an application-health verdict.

## Acceptance criteria

- [ ] Current document and retained/unknown event attribution are clear in REST, modern MCP and content-only model text.
- [ ] Initial errors, new-document navigation, late old requests and same-document history cannot be mislabeled as fresh current failures.
- [ ] Repeated open/inspect preserves history and healthy state; cursor continuation, gaps, overflow and truncation stay truthful and bounded.
- [ ] Compatibility and actual server/output/schema consumers are covered; no URLs, provider IDs or raw diagnostic content leak.
- [ ] Focused/AX and fresh deterministic proof, docs, pending hosted evidence and exact cleanup are recorded.

## Stop condition / completion report

Stop at attributable bounded history. No active-error heuristic, per-edit source revision tracking, diagnostic UI, persistent event journal or telemetry expansion. Use [template completion fields](TEMPLATE.md#completion-report); include semantics/compatibility, actual event/race/bound tests, official facts and 426 handoff. Audit and report debug residues explicitly.
