# Task 433 — Remove the Unused Remote Browser Runtime

**Status:** Queued — 2026-10-12. **Priority:** P0 cleanup required for redesign. **Parent:** [428](428-container-browser-verification-plan.md). **After:** [432](432-agent-browser-tool-retirement.md). **Next:** [436](436-active-workspace-preview-eligibility.md), then437–440 under [435](435-human-controlled-preview-plan.md), then [434](434-container-browser-hosted-acceptance.md).

## Task-size gate

One outcome: the removed agent browser workflow no longer leaves a parallel Browser Run provider lifecycle, binding or executable API behind. Three coupled owners: browser domain/composition, ProjectCoordinator observer/session state and provider-only config/quota lifecycle. Two milestones, one owned-session retirement model. Broad file deletion is acceptable only for this single obsolete path; independently meaningful architecture changes require a follow-up.

## Engineering-quality gate

**A/B — ownership:** apps/platform/src/browser/{http,service,runtime,cloudflare-runtime,connection,coordinator-client,observer,quota}.ts → platform composition, sandbox/coordinator browser methods, BROWSER/BROWSER_QUOTA config/exports. Inventory actual imports/consumers before deleting. Preserve all Project coordination used by source, semantic tools, checkpoints, deployment and human preview. No new replacement browser service.

**C — lifecycle/rollout:** old provider sessions, attached observers and quota records may exist across deployment. Reuse existing supported close/inspection and ownership receipts to settle only known resources. Stop new acquisitions before retiring lifecycle owners. Unknown close remains unresolved; do not infer closure from a missing page, elapsed local timer or removal of a binding. Record the deployment/drain sequence and any supported provider expiry guarantee before removing accounting.

**D — trust:** do not delete or weaken apps/preview, human-only workspace/preview-url, preview token verification, reserved-cookie stripping, Project origin routing, iframe/CSP or WebSocket/HMR. No broad Cloudflare account cleanup. Customer pages/browser output/provider tokens stay out of evidence.

**E — external:** verify current Browser Run session close/expiry semantics and Cloudflare Durable Object migration rules for the exact runtime. Existing BROWSER_QUOTA SQLite history cannot simply disappear from deployed migration history. Choose the smallest supported retirement/migration with no unrelated DO namespace reset. Native browser tooling uses upstream Playwright; do not remove it while removing @cloudflare/playwright.

**F — constants:** remove only obsolete browser quotas/runtime timers/provider coordinates after the final consumer is gone. Retain/rehome bounded image policy used by430 and shared observation limits with surviving consumers. Regenerate config/types from existing canonical owners; no duplicated literals or dead override variables.

**G — proof:** dependency/composition/type/build → no Browser Run acquisition path; actual REST router → retired browser endpoints unavailable; coordinator tests → source/semantic/lease semantics survive; retained preview fixtures → human ingress still works. Keep underlying behavioral obligations while replacing old-provider-specific tests.

## Goal / required context

Read AGENTS.md, docs/README.md, architecture.md, agent-interface.md, code-architecture.md, configuration.md, resource-naming.md, testing.md, debugging.md, external-dependency-research.md, parent428,432 and TEMPLATE.md. Inspect browser HTTP callers, apps/platform/src/index.ts/env.ts/current factory, coordinator/browser wiring, wrangler.jsonc and generated deployment config, packages/config/src/{browser,policy}.ts and packages/contracts/src/browser.ts.

## Locked scope / retirement inventory

Remove unused REST browser session/open/inspect/interact/screenshot/close endpoints together with their implementation after confirming no human dashboard consumer depends on them. A real surviving consumer must be migrated explicitly or reported as a blocker; do not retain a silent alternative agent route. The human dashboard preview uses its authenticated application ingress, not these agent browser sessions.

Remove obsolete remote provider package/binding/quota/observer/session wiring and browser-only tests after migrating required behavior to native/preview owners. Audit downstream cloud fixtures: preserve application assertions, source/D1/release proof and real human preview checks; replace the provider driver where necessary. Do not blanket-delete every test or file named browser: dashboard Playwright, OAuth browser tests and native verification remain valid.

Preserve applied migration history. Prepare a supported development rollout/drain recipe;434 executes the final matching rollout. No production infrastructure, new pool, permanent compatibility daemon or unowned resource destruction.

## Implementation playbook

### Milestone 1 — remove dead consumers and runtime ownership

Trace actual callers, retire obsolete REST routes/composition and delete remote Browser Run/observer/quota code. Remove only browser-specific coordinator methods/state access, keeping workspace admission and preview activity/retirement semantics. Migrate surviving application verification fixtures to the native path; keep dashboard/human preview fixtures independent.

### Milestone 2 — configuration, migration and regression closure

Remove unreferenced package/config/binding/env exports, regenerate types and update safe error/telemetry inventory only where no consumer remains. Define old-session accounting/cleanup order and the supported DO retirement migration. Verify a normal Project can still ensure, serve human preview, run local checks and obey source/lease fences with no BROWSER binding.

## Failure/recovery / verification

Unsettled old session → retain precise private ownership evidence and block the destructive retirement step pending supported reconciliation; no repeated close on an unknown mutation. Surviving dependency on a removed export → migrate that exact consumer, not a dummy binding. Human preview regression → fix the ownership mistake before acceptance. No timeout increase or source reset.

Focused routing/coordinator/config tests → affected package/build/type/architecture checks → retained local human preview/native browser tests → fresh corepack pnpm check. Test selector inventory must account for former remote-browser cloud tests and preserve distinct application/preview proofs.434 owns actual development provider cleanup and integrated acceptance.

## Documentation impact / acceptance criteria

Update architecture/agent-interface/configuration/local-development/testing to the implemented single-browser-execution design. Remove active remote-session guidance and stale deployment requirements; preserve historical completed task evidence.

- [ ] No active MCP/REST or internal caller can acquire the retired Browser Run workflow; unused provider implementation is removed.
- [ ] Source/semantic/checkpoint coordination and authenticated dashboard preview/iframe/HMR remain intact.
- [ ] Browser Run dependencies/bindings/quota-only knobs are retired through current config/type owners, without removing native Playwright or image limits.
- [ ] Existing provider/session state has an explicit supported, ownership-safe drain/migration procedure; unresolved outcomes are not silently discarded.
- [ ] Retained application/source/preview proof survives test-driver migration; no blanket skipped/deleted acceptance obligations.
- [ ] Focused regressions, final deterministic gate and docs pass; actual rollout/drain proof is assigned to434.

## Stop / completion report

Stop at removal of this obsolete provider path. Report TEMPLATE fields, exact consumer/deletion inventory, retained preview owners, migration/drain prerequisite, migrated test assertions and remaining hosted evidence. Do not perform unrelated DO, quota, preview-auth or checkpoint refactors.
