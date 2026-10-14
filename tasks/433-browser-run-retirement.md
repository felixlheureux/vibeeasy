# Task 433 — Remove the Unused Remote Browser Runtime

**Status:** Complete locally — 2026-10-13. **Priority:** P0 cleanup required for redesign. **Parent:** [428](428-container-browser-verification-plan.md). **After:** [432](432-agent-browser-tool-retirement.md). **Next:** [retired preview scope](505-hosted-preview-removal-plan.md), then437–440 under [retired preview scope](505-hosted-preview-removal-plan.md), then [434](434-container-browser-hosted-acceptance.md).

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

- [x] No active MCP/REST or internal caller can acquire the retired Browser Run workflow; unused provider implementation is removed.
- [x] Source/semantic/checkpoint coordination and authenticated dashboard preview/iframe/HMR remain intact.
- [x] Browser Run dependencies/bindings/quota-only knobs are retired through current config/type owners, without removing native Playwright or image limits.
- [x] Existing provider/session state has an explicit supported, ownership-safe drain/migration procedure; unresolved outcomes are not silently discarded.
- [x] Retained application/source/preview proof survives test-driver migration; no blanket skipped/deleted acceptance obligations.
- [x] Focused regressions, final deterministic gate and docs pass; actual rollout/drain proof is assigned to434.

## Stop / completion report

Stop at removal of this obsolete provider path. Report TEMPLATE fields, exact consumer/deletion inventory, retained preview owners, migration/drain prerequisite, migrated test assertions and remaining hosted evidence. Do not perform unrelated DO, quota, preview-auth or checkpoint refactors.

## Development drain and rollout prerequisite

Task434 owns actual development execution. **Do not deploy v10 before this drain
is proven.** Keep the last deployed pre-retirement revision/config available for
settlement; never deploy that revision's acquisition path again after retirement.
No production rollout or account-wide browser deletion is authorized here.

1. Record the actual development Worker version, v4 quota namespace identity,
   ProjectCoordinator namespace and applied migration tag. Inspect exact ownership
   through the existing operator/provider tools: each owning user ledger's
   `browser_slots` (Project, generation, session, acquiring flag) and the matching
   coordinator `browser-session` record. Store only private bounded ownership
   receipts, never cookies, page contents or provider tokens. PostgreSQL provides
   the admitted users/Projects; it does not certify browser closure. Missing
   inspection access or an incomplete ownership inventory blocks deletion.
2. Publish a **temporary drain revision derived from that exact old revision**:
   remove MCP browser registration if present; refuse REST open/interact/
   screenshot/inspect before service/provider access, retaining only its existing
   authenticated close route and quota/coordinator/provider settlement owners.
   Keep its BROWSER/BROWSER_QUOTA bindings, migration history through v9 and
   observer shutdown implementation. Do not change source/runtime/preview owners.
   Prove refused acquisitions, inspect the actual served version after publication,
   and let already-admitted calls and attachments settle; do not interrupt them.
   This transitional revision is a one-time deployment preparation, not a retained
   compatibility API or a new service. Task434 must record its exact diff/version.
3. Under the existing authorized close path, close only receipt-owned sessions.
   The pinned runtime uses binding `getSession(id)` and `closeSession(id)`;
   Playwright `connection.close()` merely disconnects a connected client. Close
   stops the matching generation's observer and clears its matching records only
   on confirmed settlement. A lost close response is unknown: read exact provider
   session/history and retained ownership, never repeat the mutation blindly.
   Current binding docs return `closing` or `closed`; `closing` is not settled.
   Even if the old adapter reports success, require exact read-only
   `getSession`/closure-history reconciliation before namespace deletion.
   Authoritative absence or `closed` reconciles that exact session. Missing page, local max-duration timer, removed binding or
   namespace migration is not provider-close evidence.
4. Cloudflare documents idle expiry (default60s, configurable to10min), **no fixed
   active-session lifetime**, and closure history. This is a provider guarantee,
   not observed cleanup of our sessions. The former adapter has keepAlive60s and
   a finite observer attachment; verify no active old command/attachment remains.
   Keep acquiring-without-session-ID rows unresolved until exact provider evidence
   rules out an acquisition. Never delete an unowned account session or expire an
   acquiring claim by age. If supported observation cannot establish it, retain
   the old ledger/namespace and stop before v10. Do not turn an unknown into zero
   simply because an empty provider list or history window omitted the session.
5. Reinspect matching ledgers/coordinator receipts, preserve reconciliation
   evidence privately, and prove every admitted ownership is settled. Remove
   retired browser override variables from development operator configuration.
   Only then publish the final matched revision with original v1–v9 plus v10
   `deleted_classes: ["BrowserQuotaLedger"]`, no BROWSER/quota binding or class.
   This deletes that namespace's data permanently and prevents rollback across
   the migration. Keep all other namespaces/classes/migrations untouched; never
   reset ProjectCoordinator, source continuity, recovery or native compute.
   Coordinator's old `browser-session` KV entries are left untouched as private
   evidence; there is no startup sweep. Confirm served revision/bindings and
   migrated namespace through read-only provider inspection after publication.
6. Execute434 native and human-preview acceptance with exact receipt-owned cleanup.
   Remove the transitional checkout/config and any private browser diagnostic
   residue only after redacted closure evidence is preserved. Unknown deployment
   responses require version/config inspection before any publication retry.

Research checked2026-10-13: official [Browser Run limits](https://developers.cloudflare.com/browser-run/limits/)
(idle timeout is not an active lifetime bound), [Playwright](https://developers.cloudflare.com/browser-run/playwright/)
(concurrent persistent connections), [Browser binding](https://developers.cloudflare.com/browser-run/reference/browser-binding-api/)
(exact session inspection/close), and [DO lifecycle](https://developers.cloudflare.com/durable-objects/reference/durable-object-class-migrations-legacy/).
Current docs prefer exports/tombstones but link the still-supported legacy
migration array; pinned Wrangler4.147.0 schema accepts `deleted_classes`. Keep the
existing array and append the isolated deletion instead of migrating unrelated
DO namespaces to the newer configuration. Pinned Cloudflare Playwright1.3.6
runtime differentiates connection disconnect from binding session destruction.
No hosted provider behavior was observed during433.

## Implementation record — 2026-10-13

Authoritative path: remove browser composition from the existing Platform REST
router and class exports; leave IDE application services, Project admission,
source/D1 durability, semantic generations and human preview ingress intact.
PostgreSQL remains business truth. Coordinator source leases/effects/recovery and
completion receipts remain atomic and unchanged. No new retry path or browser
provider replaces the removed workflow; arbitrary native exec keeps inspect-first
outcomes. Input/output/image/DOM remain untrusted and bounded by their surviving
owners. Debug/config/type regeneration uses existing scripts.

Docs impact: architecture, agent-interface, code-architecture, configuration,
local-development, testing, platform-infrastructure and the docs ownership index. Native image bounds stay
in contracts; semantic observation quotas and upstream Playwright/Chromium stay.

Consumer inventory: no dashboard BrowserService/REST session consumer; dashboard
uses human-only preview-url and apps/preview. Removed13 browser domain/test files,
quota workerd suite, REST composition, quota class export, six coordinator browser
methods plus observer field, private ensureForBrowser wrapper, remote schemas/error
codes/telemetry and @cloudflare/playwright lock entries. v1–v9 retained, v10 isolated.

Test inventory: provider-specific observer/service/runtime/route/quota tests retire
with their implementation. Lease tests retain workspace cancellation; integration
retains ensure/exec/checkpoint reauthorization. Coordinator keeps source generation,
FIFO, effect/recovery, completion and continuity proof; new regression preserves
retired KV evidence across lease/restart. New actual-router test denies all five
REST routes for anonymous/human/bearer before any capability. Canonical error
transport test uses retained workspace/preview codes. Config tests retain generation
and policy validation, asserting retired bindings/controls absent. Cloud browser-loop
and workspace-readiness were already migrated in432 to native exec/image assertions;
remaining mentions assert retired tool names are unavailable. Other cloud browser
files use host Playwright for independent human preview/auth/HMR/application proof,
not Cloudflare Browser Run. No cloud assertions are deleted or skipped.

First validation: config36/36 passed. Platform typecheck exposed two fixture editing
errors (required cause and accidental cancellation parameter rename); corrected
those test edits before focused rerun. Initial lockfile refresh made pnpm demand
fresh supply-chain verification; sandbox DNS denied it before tests. Authorized
frozen install verified1327 entries and refreshed links without upgrades. Wrangler
types generated successfully but its normal preferences log location was sandbox
blocked; later checks use authorized local runtime access.

Next native experiment: after focused workerd44/44, unit37/37, contracts63/63,
config39/39, generation1/1 and PostgreSQL admission22/22 passes, verify the exact
native Playwright/image example and retained authenticated preview/HMR path with
no Browser Run bindings. Workerd cannot prove Chromium launch or native WebSocket
forwarding. Existing prebuilt development image; no build/download/hosted mutation.
Only named native cases; fixture owns unique tag/containers and exact cleanup.

Native selected proof passed2/2 (six other cases unselected, not acceptance passes):
actual discovered Playwright example/PNG and authenticated native Vite HMR/upstream
closure. Existing image sha256:d94621068989be5eda72bb7548959f4dc3bb9eda4c103dae1358691fdd07f274;
60.65s harness, all5 owned creations removed, zero residue. No image rebuild,
provider acquisition, hosted rollout or customer Project mutation.

Final expensive gate question: does the cleaned candidate preserve all deterministic
repository obligations after removing the unused provider and regenerating bindings?
Focused workerd/PG/native proofs passed; only a fresh full gate covers cross-package
compilation, source fixtures, application tests, builds and static contracts together.
Run corepack pnpm check --force --summarize; existing local fixture ownership/teardown,
no hosted effects or deployment. Dependency graph is unchanged outside the retired
Cloudflare Playwright entries; minimal lock diff preserves unrelated old ordering.

First fresh gate failed30/31 tasks (zero cached),5m19.496s; root356/357 tests
passed. Exact first failing boundary: tests/test-lanes.test.ts:81 still required
src/browser/cloudflare-runtime-acquisition.test.ts, now intentionally deleted.
Hypothesis: stale literal resource-lane inventory, not a runtime/DB regression.
Replace that representative unit fixture with the surviving real workspace admission
fixture and require the new retired-route workerd fixture. Preserve all exact-once
file discovery, DB-free unit/runtime boundaries and no-retry lane assertions.
Next cheap experiment: focused tests/test-lanes.test.ts plus config generation.
Prediction: discovery and resource ownership pass without the removed file; any
lane mismatch still fails. No product changes, cloud operations or timeout edits.

Focused inventory/config regression passed8/8. Root AX26/26 and all Platform
unit605/605, workerd, PostgreSQL509/509 suites passed in the first gate. Those are
partial evidence only. The sole correction changes the literal test owner inventory.
Second full-gate question: does the final corrected inventory allow all32
obligations to complete freshly, including final static checks not reached in the
first run? New evidence is focused8/8; no new runtime/provider change or native
rerun is warranted. Run the same force/summary gate once, with ordinary local
fixture teardown. Preserve first failure in these notes; remove task-owned scratch
logs after completion. This is a new evidenced candidate, not a no-evidence repeat.

## Completion report — 2026-10-13

Implemented: obsolete remote browser REST/domain/provider/session/observer/quota
path removed; generated bindings and the minimal provider lock entries retired.
Ordinary ensure no longer returns an internal browser navigation result. No
replacement service is introduced. Human preview/native tooling remain intact.

Engineering evidence:
- Authoritative path reused: existing REST router, IDE service/admission and
  ProjectCoordinator; no independent business behavior in transport.
- Invariants/atomicity/concurrency: source/semantic lease/effect/generation/recovery
  and completion receipts unchanged; no startup deletion of historical browser KV.
- Config/constant ownership: canonical config/contract owners remove obsolete knobs
  and reject retired overrides; Task430 image and semantic quotas retained.
- Applicable rules/proof: actual router denies retired routes before capabilities;
  real DO restart preserves old evidence and source generations; preview token,
  native HMR, exact Playwright PNG and PostgreSQL reauthorization remain proved.
- Shortcuts avoided: no account cleanup, source reset, timeout increase, weakened
  fence, dummy binding, remote fallback or blanket acceptance deletion.

Research: official Browser Run limits/binding API/Playwright, current supported
legacy DO deletion migrations, pinned Wrangler4.147.0 schema and pinned old
Playwright1.3.6 source checked; exact URLs and consequences are above. In particular,
closing is not closed and idle age is not acquisition/closure proof.

Tests: focused unit37/37; config39/39; contracts63/63; actual workerd44/44;
PostgreSQL admission22/22; corrected lane/config8/8; selected native2/2 with six
unselected cases (no skipped-pass claim), five exact owned creations cleaned.
Fresh corepack pnpm check --force --summarize passed32/32, zero cached,
5m22.217s (Turbo3KeAXFbjm20qXwTIGnZuCJ94bza). Final gate includes Platform
unit605/605, workerd85/85, CLI8/8, PostgreSQL509/509, root357/357 and AX26/26,
package/template/dashboard tests, types, builds and static/docs checks.
First failed gate and the focused correction remain recorded above.

Failure/recovery evidence: imported admission cancellation/completion cases and
real DO fencing/continuity/lost-response settlement remain covered; new DO proof
preserves exact old session evidence across lease and eviction. Actual router
proves zero retired capability access. Old provider closure/unknown acquisition
is **not** claimed proven here; drain instructions retain receipts and block v10
when unresolved, including closing acknowledgements and missing ownership access.

Provider/cloud/AX evidence: no hosted operation, customer mutation, provider
acquisition or rollout. Native real-container interaction/image and authenticated
HMR/upstream closure passed with existing image. Scripted AX26/26 passed; named-host
image use and matching hosted/native/human acceptance remain434.

Docs impact: updated architecture, agent-interface, code-architecture,
configuration, local-development, testing, platform-infrastructure and docs ownership
index; queue/parent report locally complete provider retirement and next436.

Deviations from task: none;434 explicitly owns actual development drain/rollout.
Surviving host Playwright cloud drivers are independent human/application proof;
the two former agent browser selectors were already migrated in432 and retained.

Follow-ups intentionally not done:436–440 human preview lifecycle,434 drain/
rollout/hosted acceptance and418 guidance enforcement. No production changes.

Debug residues: task-owned scratch logs removed after redacted first-failure and
final evidence were recorded here; four DNS-blocked task-owned command groups
terminated and settled. No temporary probes/config/bypasses remain. Standard Turbo
summaries remain as ordinary local test evidence. Historical coordinator KV is
intentionally retained as private ownership evidence, not silently swept; hosted
resources were neither created nor claimed settled by this task.

Post-cleanup handoff: docs check passed; focused lane/config regression8/8 passed
again after scratch-log removal. Final tracked/untracked diff audit and diff --check
passed; only the intended retirement, regressions, documentation and queue updates
remain. No commit or deployment was performed. Next executable:436.
