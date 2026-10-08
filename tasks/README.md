# VibeEasy Remaining Work

This folder is the execution queue for unfinished work. Take **one executable task at a time**. Do not combine tasks unless a human explicitly asks for it.

The closed-beta product/release contract is [`CLOSED_BETA.md`](CLOSED_BETA.md).

Files marked **Parent Plan**, **Parent Audit**, **Release Gate**, **Parent Research/Audit**, or **Acceptance Specification** are not coding-agent feature implementation units. They preserve design, sequencing, research, or release-validation intent. Their linked child tasks are the executable work.

## Immediate agent debugging policy — applies to all active tasks

[docs/debugging.md](../docs/debugging.md) is authoritative. **Do not rerun full deterministic/cloud gates after each speculative change.** Capture first-failure evidence and actual serving revision, test a falsifiable hypothesis at the smallest meaningful boundary, then complete required full acceptance for the credible final candidate. This applies immediately to Task 310 login investigation without altering its acceptance requirements. No new feature task, test reduction or approval for cloud mutations is implied. Tasks 323–345 and the product queue remain intact.

## Current priority — test performance with no coverage loss (2026-10-08)

The human explicitly prioritized reducing redundant test execution **without reducing coverage**. Preserve any task already in progress, then work through the scoped execution tasks below **one at a time**. This priority temporarily precedes older product-queue “next” pointers; historical completed tasks and their acceptance evidence remain unchanged. No speedups or test passes are claimed by creating the tasks.

**Starting points:** Task **324** is the next local/deterministic executable. Task **339** is the independent cloud E2E starting point, subject to existing safe-target/preflight and resource-ownership requirements. Parent plans 323 and 338 are coordination documents, not coding-agent implementation units. Cloud work does not depend on all local children finishing, and missing cloud credentials do not block unrelated local improvements.

### Local/deterministic test execution — Task 323, children 324–337

- [ ] [`323-test-performance-without-coverage-loss-plan.md`](323-test-performance-without-coverage-loss-plan.md) — **Parent plan — not executable.** Coverage-preserving local/deterministic performance work; owns Tasks 324–337.
- [ ] [`324-test-performance-baseline-and-proof-inventory.md`](324-test-performance-baseline-and-proof-inventory.md) — **Next executable P0.** Baseline timing, complete test-owner inventory and assertion/path-preservation ledger.
- [ ] [`325-reuse-immutable-workflow-test-bundles.md`](325-reuse-immutable-workflow-test-bundles.md) — Compile each unchanged Workflow fixture bundle once per file run; keep fresh mutable fixture state.
- [ ] [`326-single-execution-ax-baseline-results.md`](326-single-execution-ax-baseline-results.md) — Run the AX baseline once while retaining seven detailed assertion sets and all fault-injected paths.
- [ ] [`327-static-checker-positive-fixture-isolation.md`](327-static-checker-positive-fixture-isolation.md) — Use controlled positive checker fixtures; retain real checkout scans in the complete static gate.
- [ ] [`328-mcp-instruction-and-discovery-test-consolidation.md`](328-mcp-instruction-and-discovery-test-consolidation.md) — Preserve all instruction checks and modern/legacy wire proofs with less repeated discovery setup.
- [ ] [`329-workflow-recovery-proof-consolidation.md`](329-workflow-recovery-proof-consolidation.md) — Merge only equivalent safe/unknown recovery journeys after mapping direct/public path assertions.
- [ ] [`330-independently-selectable-project-integration-tests.md`](330-independently-selectable-project-integration-tests.md) — Make Project integration cases independently selectable with explicit PostgreSQL prerequisites.
- [ ] [`331-focused-test-graph-and-complete-gate.md`](331-focused-test-graph-and-complete-gate.md) — Keep leaf runs focused without dropping any full-gate test owner or required prerequisite.
- [ ] [`332-content-correct-local-validation-cache.md`](332-content-correct-local-validation-cache.md) — Allow only audited pure tasks into local caching; prove invalidation and fresh full-gate execution.
- [ ] [`333-notes-authenticated-fixture-cost-reduction.md`](333-notes-authenticated-fixture-cost-reduction.md) — Reduce Notes test setup cost while preserving real Better Auth/session/D1 coverage.
- [ ] [`334-bounded-wrangler-d1-fixture-invocations.md`](334-bounded-wrangler-d1-fixture-invocations.md) — Reduce redundant real Wrangler CLI launches while retaining D1 export/import and isolation proof.
- [ ] [`335-postgres-migration-proof-query-consolidation.md`](335-postgres-migration-proof-query-consolidation.md) — Consolidate PostgreSQL catalog reads while retaining schema/migration/constraint assertions.
- [ ] [`336-measured-validation-concurrency-policy.md`](336-measured-validation-concurrency-policy.md) — Measure bounded scheduling alternatives; change limits only when safe and beneficial.
- [ ] [`337-test-performance-and-coverage-preservation-acceptance.md`](337-test-performance-and-coverage-preservation-acceptance.md) — **Integrated acceptance — not implementation.** Reconcile coverage and run the fresh complete local gate; report real timings.

Required local order is **324 → 325 → 326 → 327 → 328 → 329 → 330 → 331 → 332 → 333 → 334 → 335 → 336 → 337**, subject to each task’s explicitly named technical dependencies. Keep the complete deterministic gate, native/provider separation, security/concurrency assertions and historical acceptance intact. Task 337 is the final verification gate, not a catch-all implementation ticket.

### Cloud E2E execution — Task 338, children 339–345

- [ ] [`338-cloud-e2e-performance-plan.md`](338-cloud-e2e-performance-plan.md) — **Cloud parent plan — not executable.** Independent hosted-test optimization; owns Tasks 339–345.
- [ ] [`339-cloud-e2e-baseline-and-proof-inventory.md`](339-cloud-e2e-baseline-and-proof-inventory.md) — **Next cloud executable P0.** Inventory all hosted scenarios, repetition counts, resource owners and phase timings.
- [ ] [`340-cloud-preview-readiness-without-networkidle.md`](340-cloud-preview-readiness-without-networkidle.md) — Replace incidental network-idle wait with actual application-render evidence; retain HMR/resource-failure proof.
- [ ] [`341-cloud-oauth-fixture-ownership.md`](341-cloud-oauth-fixture-ownership.md) — Reuse world-owned PostgreSQL fixture and record test identity before signup/admission effects.
- [ ] [`342-cloud-browser-process-ownership.md`](342-cloud-browser-process-ownership.md) — Reuse a world-owned Chromium process while keeping isolated contexts and real OAuth flows.
- [ ] [`343-cloud-diagnostic-cancellation-and-settlement.md`](343-cloud-diagnostic-cancellation-and-settlement.md) — Cancel and settle diagnostic work before dependent cleanup; retain first-failure evidence.
- [ ] [`344-cloud-focused-selection-and-complete-suite.md`](344-cloud-focused-selection-and-complete-suite.md) — Verify scoped cloud file/title selection and preserve unfiltered full-suite coverage/preflight.
- [ ] [`345-cloud-e2e-performance-and-coverage-acceptance.md`](345-cloud-e2e-performance-and-coverage-acceptance.md) — **Integrated hosted acceptance — not implementation.** Run full uncached cloud proof and compare timings/cleanup.

Required cloud order is **339 → 340 → 341 → 342 → 343 → 344 → 345**, subject to each task's technical dependencies. Keep all hosted scenarios, fresh Projects/identities, three Projects × three physical cold-ensure resets, real OAuth/HMR/recovery/release checks, receipt-owned cleanup, serial/cloud-uncached policy, and no-filter full-cloud acceptance. Focused cloud runs are partial and must never replace Task 345.

**After the prioritized testing work:** resume the existing beta product queue below at [Task 310 — App authentication acceptance](310-app-authentication-acceptance.md), followed by [Task 311 — Database capability recipe](311-database-capability-recipe-standard.md), then the starter/dashboard phases in their existing order. [Task 320 — optional Accounts enablement](320-project-accounts-enable-api.md) remains blocked on its separate human policy decision. This priority change does not grant approval for deployments, production resets or unrelated features.

---

## Immediate P0 — clean Sandbox 1.0 migration

Parent: [188 — Sandbox SDK 1.0 migration and reset-recovery plan](188-sandbox-sdk-1-migration-plan.md). **Task 217 is closed by operator acceptance; Tasks 218–219 are complete; Task 221 is complete; Task 227 is complete; Task 226 is complete; Task 220 and parent 214 are complete: development/local reset, account recreation and three physical source+D1 recovery cycles passed. Tasks 228 and 193 are closed by explicit operator acceptance: source-backup corrections, the deterministic gate and final 51/51 native aggregate passed; historical native failures and remaining intermittent I/O uncertainty remain recorded. Task 193 passed final cloud smoke, post-retirement Auth/source recovery and obsolete-secret retirement. Tasks 208–209 implement bounded content portability across the full MCP catalog; Task 210 and parent 207 are closed by explicit operator acceptance; hosted proof is waived, not passed. Task 237 is complete: isolated Cloudflare OAuth foundation, OpenTofu-owned development OAUTH_KV and deterministic gate passed without public cutover. Task 238 is complete: public Cloudflare authorization/consent with Better Auth human sessions, actual workerd/PostgreSQL and CIMD/DCR Chromium proof, and the 1,077-test deterministic gate passed without deployment. Task 239 is complete: provider-owned Platform resource authentication, private Auth validation RPC, real split-worker/PostgreSQL/browser proof and the 1,084-test deterministic gate passed without deployment. Task 240 is complete: identity-only Better Auth schema/baseline, obsolete OAuth retirement and local PostgreSQL/workerd/browser proof passed. [Task 241](241-cloudflare-oauth-development-cutover.md) has completed development/local reset, recorded-user recreation, matching development publication and real DCR/MCP cloud proof; the native Enter-key login return was reproduced/fixed/deployed and revalidated. The operator confirmed fresh ChatGPT CIMD OAuth and authenticated Project-read acceptance; Task 241 and parent 229 are complete. [Task 243](243-effect-ledger-safe-lease-release.md) is complete: coordinator-authoritative lease release, admission audit, 1,081-test deterministic gate and final 6/6 native DB aggregate passed; earlier native timeouts remain recorded without a cause claim. [Task 244](244-post-admission-db-reauthorization.md) is complete: fresh pre/post-admission DB scopes, current authorization/source truth, 1,090-test deterministic gate and 6/6 native DB aggregate passed. [Task 245](245-cancellable-bounded-project-admission.md) is complete: cancellable/bounded admission, actual HTTP/MCP workerd disconnect proof, 1,113-test deterministic gate and 6/6 native DB aggregate passed. [Task 246](246-durable-object-post-disconnect-lifetime.md) and parent 242 are complete: October 1 local runtime, explicit pending-I/O lifetime protection, automatic development RPC traces with query redaction, 1,116-test deterministic gate, 6/6 native DB and 4/4 idle/restart gates passed; exact hosted Coordinator/Sandbox spans and owned cleanup passed. Task 248 is complete: warm-only dashboard preview, 1,128-test deterministic gate, 197-test Platform integration, 76-test dashboard suite, local desktop/mobile Chromium and 13 AX scenarios passed without deployment. Task 249 and parent 247 are complete: shared five-tone light/dark status presentation, 1,137-test deterministic gate and real local Chromium status/contrast/reflow proof passed without deployment. Task 234 is complete: caller-identified reusable checkpoint service, PostgreSQL replay/reconciliation, 52/52 native aggregate with owned cleanup and the 1,149-test deterministic gate passed without deployment. Task 235 is complete: durable Project maintenance alarms, shared automatic checkpointing, 1,161-test deterministic gate and 52/52 native aggregate with owned cleanup passed without deployment. Task 236 and parent 233 are complete: checkpoint-first idle retirement, the 1,192-test deterministic gate and 53/53 native aggregate passed with owned cleanup; no deployment. Task 251 is complete: Unicode-aware Project naming, canonical replay/conflict semantics and PostgreSQL races passed the deterministic repository gate without deployment. Runtime-plumbing simplification is intentionally deferred to [the Sandbox runtime plumbing discussion](../discussions/sandbox-runtime-plumbing.md); it is not on the migration critical path.** Tasks 202–206 are complete; parent gates 201/194 and diagnostic Task 200 are closed by operator acceptance recorded in Task 206. Production and Workers-for-Platforms dispatch namespaces remain excluded. The user authorized necessary breaking code/schema changes and development downtime: replace the old runtime cleanly rather than maintain backward compatibility. Task 141 remains completed and must not be reopened.

1. [x] [189 — Release, image and native lifecycle foundation](189-sandbox-1-release-image-lifecycle.md) — verify exact package/shim/toolchain, build the native image, establish ProjectSandbox and canonical configuration.
2. [x] [190 — Bounded execution, files and managed processes](190-sandbox-1-execution-files-processes.md) — completed native I/O checkpoint; 88 focused tests and 15 actual native/image tests passed. Integrated validation is recorded in 192.
3. [x] [191 — Git egress and preview transports](191-sandbox-1-egress-preview-transport.md) — completed native transport checkpoint; 99 focused and 18 actual native/image/network tests passed, including authenticated Vite HMR. Integrated green gate is recorded in 192; no deployment.
4. [x] [192 — Workspace integration and legacy removal](192-sandbox-1-workspace-integration-cleanup.md) — completed native workspace/D1/checkpoint/semantic integration and legacy removal; full gate, 20 actual native tests, Auth/dashboard browser journeys and 13 AX scenarios passed. No PostgreSQL reset or cloud deployment; retirement/cutover remain 193.
5. [x] [194 — Close Sandbox 1.0 review blockers](194-sandbox-1-review-remediation-gate.md) — **Parent Plan, closed by operator acceptance.** All five findings and the same-Project combined proof are recorded; remaining final repetitions were waived in Task 206.
6. [x] [195 — Separate lease settlement from public retry guidance](195-sandbox-lease-settlement-certainty.md) — completed; invocation-local settled rejection, preserved edit source/generation, conservative unknown-work fencing, native/PostgreSQL proof, full default check and 13 AX scenarios passed.
7. [x] [196 — Reject unknown command outcomes in orchestration](196-sandbox-command-outcome-propagation.md) — completed; explicit completion checks across internal consumers, preserved uncertainty/evidence/telemetry, PostgreSQL checkpoint/restore and 21 native tests passed. Full default check and 13 AX scenarios passed; initial native stop failures remain recorded for reliability follow-up.
8. [x] [197 — Fence stale Project mutation continuations](197-sandbox-stale-caller-fencing.md) — private receiver admission, heartbeat cancellation, persisted effects/epochs and owned recovery prevent stale work and cleanup; native/PostgreSQL races, 956-test full check and 13 AX scenarios passed. Native aggregate install/inactivity failures and unchanged isolated recovery are recorded for Task 200; no rollout.
9. [x] [198 — Recover exited and failed native managed roles](198-sandbox-managed-role-restart.md) — completed; previously pending final semantic/starter acceptance passed in Task 199’s rebuilt-image 28/28 native aggregate. Historical setup failures remain recorded; this is not a root-cause claim.
10. [x] [199 — Stop native process cancellation after exit](199-sandbox-native-cancellation-lifetime.md) — completed; guarded exec/Files/file-pin/readiness lifetime, bounded drains/cleanup, controlled races, actual native cancellation and 28/28 rebuilt-image aggregate passed. Full default check and 13 AX scenarios passed; parent closeout remains separate.
11. [x] [200 — Restore parallel test reliability after Sandbox 1.0 migration](200-sandbox-migration-parallel-test-reliability.md) — closed by operator acceptance through Task 206; historical Docker/scheduling/native/network failure evidence is preserved and reconciled without a universal root-cause claim.
12. [x] [201 — Cloudflare-style test architecture refactor](201-cloudflare-style-test-architecture-refactor.md) — **Parent Plan, closed by operator acceptance.** pnpm + Turbo, shared Vitest policy and explicit resource lanes are implemented; see Task 206 for measured acceptance and waived repetitions.
13. [x] [202 — Turbo outer task graph and repository scheduling](202-turbo-task-orchestration.md) — completed; pnpm/Corepack retain package-manager ownership, Turbo bounds outer scheduling to two tasks, caches remain disabled, and the 980-test full deterministic gate passed. Filtering, exit propagation and actual run summaries are verified; final reliability remains Task 206.
14. [x] [203 — Shared Vitest policy and package test projects](203-shared-vitest-policy.md) — completed; shared retry=0/short-deadline/mock-isolation policy, two-worker Node/jsdom configs and unchanged discovery. Package-alone, normal Turbo-overlapped and full deterministic checks passed (980 tests/117 files); measured Node-worker peak 13 → 4. Runtime/native lanes and final reliability remain 204–206.
15. [x] [204 — Workers/workerd runtime and integration lane separation](204-workers-test-lane-separation.md) — completed; explicit test ownership/Turbo lanes, bounded two-worker workerd policy, Node Browser Run adapter classification and DB-free local-D1/egress setup. Full deterministic gate passed (984 tests/118 files); measured direct workerd peak 6 → 2. Native/final reliability remain 205–206.
16. [x] [205 — Native Docker fixture and external-egress isolation](205-native-fixture-egress-isolation.md) — completed; 29-test offline native aggregate, narrow HTTPS egress, completed setup receipts, owned success/failure cleanup and full deterministic gate passed. Final strengthened I/O/network helpers passed 19 native tests; no deployment.
17. [x] [206 — Test CI, caching, concurrency and final reliability acceptance](206-test-architecture-ci-acceptance.md) — completed by operator acceptance; graph/cache/manual-only CI, independent lanes, four final default checks and combined F1–F5 passed. Remaining repetitions waived; see exact evidence/limitations.
18. [x] [211 — Native recovery closure before Task 193](211-native-recovery-closure-plan.md) — **Parent Plan / native prerequisite gate, complete.** Local native gates and two fresh development lifecycle journeys passed; DirectoryBackup migration is now complete and Task 193 remains final acceptance.
19. [x] [212 — Native foundation gate stabilization](212-native-foundation-gate-stabilization.md) — completed; DB-free foundation and real-PostgreSQL fencing lanes, bounded phase attribution and receipt-owned cleanup verification. Standalone 25/25 and 4/4 passed; rebuilt-image aggregate passed 29/29 twice fresh with retry zero.
20. [x] [213 — Development process-lifecycle convergence](213-development-process-lifecycle-convergence.md) — completed; verified image deployed once to development, two consecutive fresh owned startup/replacement/semantic-restart/checkpoint journeys passed, and cleanup verified.
21. [x] [214 — DirectoryBackup Project source durability and GitHub backend removal](214-r2-source-durability-github-removal.md) — **Parent Plan, complete.** DirectoryBackup+R2+PostgreSQL own durable source/checkpoints, Git stays local, and GitHub is absent from the deployed backend; see Task 220 for final proof and limitations.
22. [x] [215 — DirectoryBackup source persistence foundation](215-directorybackup-source-persistence.md) — completed; private gateway/binding, durable operation receipts, immutable PostgreSQL source metadata and lost-RPC reconciliation. Full deterministic gate (1,053 tests), nine native backup/lifecycle tests and development multipart lifecycle inspection passed; no deployment or checkpoint/hydration migration.
23. [x] [216 — DirectoryBackup capture and atomic restore runtime](216-directorybackup-source-runtime.md) — completed; stable local-Git capture, durable SHA receipts, atomic cold restore, ignored/cache policy and EXDEV/cancellation proof. Full check (1,055 tests) and native aggregate (41 tests) passed; no checkpoint/hydration migration or deployment.
24. [x] [217 — DirectoryBackup source + D1 checkpoint protocol](217-r2-native-checkpoint-protocol.md) — closed by operator acceptance; verified DirectoryBackup source + R2 D1 snapshot + atomic PostgreSQL current pointer, lost-response reconciliation and zero checkpoint GitHub publication. Full deterministic gate and focused native proof passed; aggregate failure history and closure limitations remain recorded. No deployment.
25. [x] [218 — GitHub-free template bootstrap and Project creation](218-github-free-project-bootstrap.md) — completed; PostgreSQL-only admission, immutable bundled template source and offline exact local-Git staging/promotion. Full deterministic check, four focused native cases and 13 AX scenarios passed; no deployment.
26. [x] [219 — Internal R2 source hydration cutover](219-r2-source-hydration-migration.md) — completed; repository-free authorization, internal checkpoint/template hydration, fail-closed durable state and remote-free local Git. Full deterministic check, 48-test native aggregate and final native checkpoint case, plus 13 AX scenarios passed; initial native failure evidence preserved. No reset/deployment.
27. [x] [221 — Remove GitHub backend, configuration and dependencies](221-remove-github-backend.md) — complete; provider/config/Octokit/cloud-fixture cleanup validated by the full deterministic gate, four native tests and thirteen AX scenarios; no deployment or database reset.
28. [x] [227 — Remove legacy GitHub starter publication tooling](227-remove-github-starter-publication.md) — completed; Task-221 removals preserved, publication guard/docs added, full deterministic check and offline native template proof passed; GitHub API lookup returned 404.
29. [x] [226 — Canonical PostgreSQL schema and single migration baseline](226-canonical-postgres-schema-migration-baseline.md) — completed; audited every DB domain, removed no-owner schema and generated one baseline with preserved template invariants. Fresh PostgreSQL, stable generation and the full deterministic gate passed; no reset/deployment.
30. [x] [220 — Reset Neon development database and prove R2-only cutover](220-development-r2-source-cutover.md) — completed; local/Neon full reset and account recreation, single baseline, development deployment, fresh consumers/lifecycle/Git and three physical source+D1 recovery cycles passed; historical intermittent failures retained.
31. [x] [228 — Resolve native DirectoryBackup failure-proof regressions](228-native-directorybackup-failure-proof.md) — closed by operator acceptance; production-tracked fault seams, cancelled-continuation settlement and exact backup-retention proof implemented. Source-backup file, 1,033-test deterministic gate and final 51/51 native aggregate passed; intermittent native I/O failures remain recorded without a cause claim or timeout increase.
32. [x] [193 — Development cutover and interruption-recovery acceptance](193-sandbox-1-cutover-recovery-acceptance.md) — closed by operator acceptance; same-Project physical source+D1 recovery, final public smoke, post-retirement Auth/source recovery and obsolete-secret retirement passed. Historical native failures and remaining uncertainty are preserved; no new deployment/reset.
33. [x] [207 — MCP model-visible result portability](207-mcp-model-visible-result-portability.md) — **Parent Plan / post-193 interoperability gate, closed by operator acceptance; hosted proof waived.**
34. [x] [208 — Project/workspace model-visible results](208-mcp-project-workspace-model-results.md) — completed; bounded IDs/source/output/observations, modern/legacy content-only continuation, PostgreSQL integration and deterministic validation. Hosted acceptance remains Task 210.
35. [x] [209 — Code/browser model-visible results](209-mcp-code-browser-model-results.md) — completed; bounded actionable code/browser content, full discovered-catalog audit, modern/legacy content-only flow, deterministic AX and full gate passed. Local D1 telemetry isolation corrected; hosted proof remains 210.
36. [x] [210 — Hosted MCP result-presentation acceptance](210-mcp-hosted-result-presentation-acceptance.md) — closed by explicit operator acceptance on 2026-10-04; fresh Gemini/second-host evidence unavailable and waived, not passed.
37. [x] [229 — ChatGPT-first MCP OAuth migration](229-chatgpt-first-class-cimd-auth.md) — **Parent Plan / P0 launch auth, complete.** Better Auth owns human identity; Cloudflare Workers OAuth Provider owns MCP OAuth; fresh ChatGPT acceptance confirmed.
38. [x] [230 — Upgrade Better Auth and re-audit ChatGPT CIMD behavior](230-better-auth-1-7-7-upgrade-audit.md) — completed; exact 1.7.7 pins and source audit remain research input.
39. [x] [231 — Worker-safe CIMD metadata and JWKS transport](231-worker-safe-cimd-metadata-transport.md) — **superseded investigation; no implementation.** Raw node:tls/IP-pinning path is abandoned.
40. [x] [232 — ChatGPT CIMD private_key_jwt acceptance](232-chatgpt-cimd-private-key-jwt-acceptance.md) — **superseded before implementation.** Hosted acceptance moves to 241; private_key_jwt is not a launch requirement.
41. [x] [237 — Cloudflare OAuth authorization-server foundation](237-cloudflare-oauth-provider-foundation.md) — completed; pinned 1.2.1 provider, development OAUTH_KV, 15 real-workerd CIMD/DCR/PKCE tests and 1,073-test full gate passed; no public cutover/deployment.
42. [x] [238 — Better Auth identity with Cloudflare OAuth authorization and consent](238-better-auth-identity-cloudflare-oauth-consent.md) — complete; provider-owned authorization/consent/codes/tokens, Better Auth human sessions, native CIMD/DCR browser proof and full deterministic gate passed; no deployment.
43. [x] [239 — Platform Cloudflare OAuth resource server](239-platform-cloudflare-oauth-resource-server.md) — complete; provider metadata/challenges, Auth Service Binding validation, unchanged per-tool/Project authorization, real workerd/PostgreSQL proof and 1,084-test full gate passed; no deployment.
44. [x] [240 — Retire Better Auth MCP OAuth and PostgreSQL OAuth state](240-retire-better-auth-mcp-oauth.md) — complete; old MCP/CIMD/JWT stack and eight PostgreSQL OAuth/JWKS tables removed, human sessions retained, generated baseline and deterministic/browser checks passed; no deployment/reset.
45. [x] [241 — Cloudflare OAuth development cutover and ChatGPT acceptance](241-cloudflare-oauth-development-cutover.md) — **complete**; local/development reset, recorded-user recreation, publication, Enter-key login correction, real DCR/MCP proof and operator-confirmed fresh ChatGPT CIMD + S256 + authenticated MCP acceptance.
46. [x] [242 — Project operation lifecycle hardening](242-project-operation-lifecycle-hardening.md) — **Parent Plan / P0 prerequisite, complete.** Tasks 243–246 prove safe lease settlement, fresh DB scopes, bounded cancellation and post-disconnect DO lifetime/tracing.
47. [x] [243 — Effect-ledger-authoritative safe Project lease release](243-effect-ledger-safe-lease-release.md) — **complete**; coordinator durable effects decide release after completion/failure; deterministic and final native gates passed with earlier timeout evidence preserved.
48. [x] [244 — Fresh post-admission PostgreSQL and Project reauthorization](244-post-admission-db-reauthorization.md) — **complete**; no DB client across admission waits, fresh identity/membership/source checks, 1,090-test deterministic gate and 6/6 native DB aggregate passed.
49. [x] [245 — Cancellable and bounded Project lease admission](245-cancellable-bounded-project-admission.md) — **complete**; exact queued cancellation, 60-second independent admission budget, bounded cleanup lifetime, real HTTP/MCP workerd proof, 1,113-test full gate and 6/6 native DB gate passed.
50. [x] [246 — Durable Object post-disconnect lifetime and tracing](246-durable-object-post-disconnect-lifetime.md) — **complete**; explicit lifecycle flag at unchanged compatibility date, October 1 workerd, five socket-disconnect tests, 1,116-test full gate, 6/6 native DB and 4/4 lifecycle tests, development publication and exact safe RPC spans passed.
51. [x] [247 — Preview availability and semantic status UX](247-preview-availability-status-ux.md) — **Parent Plan / product UX, complete.** Warm-only preview and shared semantic status presentation passed deterministic and local desktop/mobile/contrast proof.
52. [x] [248 — Warm-only dashboard preview capability](248-warm-only-dashboard-preview.md) — **complete**; full deterministic gate, real local Chromium desktop/mobile/reflow and AX checks passed; dashboard opens preview only when runtime is already ready; it never calls workspace.ensure or wakes cold compute.
53. [x] [249 — Shared semantic status system](249-semantic-status-system.md) — **complete**; shared five-tone light/dark tokens and typed Project/Development badges; 1,137-test deterministic gate and local Chromium contrast/reflow proof passed without deployment.
54. [x] [233 — Automatic development checkpointing and idle Sandbox retirement](233-automatic-development-checkpointing.md) — **Parent Plan / P0 durability, complete.** Tasks 234–236 provide shared automatic checkpoints and checkpoint-first normal idle retirement; deterministic and physical recovery gates passed.
55. [x] [234 — Reusable caller-identified development checkpoint service](234-reusable-development-checkpoint-service.md) — **complete**; one caller-identified checkpoint service, immutable intent replay and staged-pair reconciliation; 52/52 native and 1,149-test deterministic gates passed without deployment.
56. [x] [235 — Durable automatic checkpoint scheduler](235-durable-automatic-checkpoint-scheduler.md) — Project-scoped durable alarms and activity epochs, idle/max-age automatic checkpoints, same-intent recovery, 1,161-test deterministic gate and 52/52 native aggregate passed with owned cleanup; no deployment.
57. [x] [236 — Checkpoint-before-idle Sandbox retirement](236-checkpoint-before-idle-sandbox-retirement.md) — **complete**; verified checkpoint continuation, final activity/physical fences, inspect-first destroy receipts and ten-minute fallback. The 1,192-test deterministic gate and 53/53 native aggregate passed with owned cleanup; no deployment.
58. [x] [251 — Workspace-scoped Project name and Unicode slug normalization](251-project-name-slug-normalization.md) — **complete**; trim/NFC + Unicode-aware slugification, exact-name/template natural replay, workspace-scoped conflicts and automatic rename regeneration. PostgreSQL races and all 26 deterministic gate tasks passed; no routing changes or deployment.
59. [x] [252 — Retirement-only automatic development checkpointing](252-retirement-only-development-checkpointing.md) — **complete**; active-development 30s/60s triggers removed, pre-quiescence physical veto and Task-236 fences preserved. All 26 deterministic tasks (1,214 tests), focused native recovery, deployed preview/HMR and two consecutive development lifecycle journeys passed with owned cleanup; earlier failures remain recorded.
60. [x] [187 — MCP approval boundaries and autonomous Project build flow](187-mcp-approval-boundaries-and-build-autonomy.md) — implementation/deterministic validation complete; hosted confirmation remains unverified.
        Order: completed migration/portability work `→ 230` (complete) `→ 231/232` (superseded investigations) `→ 237 → 238 → 239 → 240 → 241 → close 229 → 243 → 244 → 245 → 246 → close 242 → 248 → 249 → close 247 → 234 → 235 → 236 → close 233`, after completed 189–210/187 as individually recorded. **Cloudflare OAuth migration is complete: Tasks 237–241 and parent 229 are closed with fresh ChatGPT acceptance. Task 248 is complete: warm-only dashboard preview, 1,128-test deterministic gate, 197-test Platform integration, 76-test dashboard suite, local desktop/mobile Chromium and 13 AX scenarios passed without deployment. Task 249 and parent 247 are complete: shared semantic status tokens/presentation, final 1,137-test deterministic gate and local Chromium light/dark contrast/mobile/reflow proof passed without deployment. Tasks 234–236 and parent 233 are complete; Task 251 is complete; lifecycle parent 242 is complete. Task 252 is complete and deliberately supersedes Task-235's active-development 30s/60s trigger policy for beta while preserving Task-236 checkpoint-before-retirement. Tasks 231–232 are preserved as superseded investigation, not executable work. Lifecycle hardening Tasks 243–246 and parent 242 are complete. The development-only Task-35 acceptance is complete by operator confirmation on 2026-10-05. Task 88 is complete: persistent production-D1 claims, exact-name/UUID reconciliation, real concurrent provider proof and the deterministic gate passed without deployment. Tasks 89–90 and parent 31 are complete; Tasks 250 and 91 are complete; Tasks 253, 92, 81, 93, 254, 94, 95 and 96 are complete; Task 255 is complete; Tasks 97–98 and parent 32 are complete; Task 102 is complete; Task 256 live refresh is complete with controls explicitly deferred; Task 257 and parent 33 are complete; Task 258 is complete; Tasks 270–271 are complete; Working/dashboard and real Live release acceptance passed with verified cleanup; Task 261 is complete with secure embedding and deployed-development bootstrap/HMR acceptance; Task 262 is complete with URL-owned Working/Live, private full-size viewing and deterministic/local Chromium proof; Task 263 is complete with readiness-driven startup/recovery, the 1,614-test deterministic gate and real local Chromium HTTP 503 recovery proof; no deployment. Task 264 is complete: development-only state bridge, retained starter v2, 1,618-test deterministic gate and real local/native Chromium HMR/error/reconnect/production-exclusion proof passed; no deployment. Task 265 is complete: compact top navigation, isolated PostgreSQL race fixtures, actual Chromium and the 26-task/1,618-test deterministic gate passed; earlier failures remain recorded. Task 266 is complete: canonical Guide, reusable prompt recipes, preserved assistant setup and truthful Working/Live help passed local Chromium and the 26-task/1,620-test deterministic gate; no deployment. Tasks 269, 273–277 and parent 272 are complete; Tasks 285/312 and parent 279 are complete: hosted optional database/App acceptance, exact cold checkpoint recovery and owned cleanup passed. Tasks 303–306 are complete; Task 307 was reset/superseded, Task 308 cancelled; Task 314 is complete: signed internal App first-user create/status, real D1 fencing/replay/recovery, standalone Chromium and the 27-task/1,766-test deterministic gate passed without deployment; Task 315 is complete: signed first-user password recovery, D1 version/writer admission, preserved-session and unknown-outcome proof, fresh standalone App check and the 27-task/1,771-test deterministic gate passed without deployment; Task 316 is complete: private authorized Working/Live Accounts service, verifier-only signing, real PostgreSQL/workerd/native proof and the 27-task/1,791-test deterministic gate passed without deployment; Task 317 is complete: strict session-only Accounts BFF, canonical browser API, composed PostgreSQL proof and the 27-task/1,800-test deterministic gate passed without deployment; Task 318 is complete: browser-only first-user credentials/reset, honest unknown outcomes, scoped lifetime/privacy, real PostgreSQL composition, local Chromium and the 27-task/1,811-test deterministic gate passed without deployment; Task 309 is complete: zero-reference guarded authenticated App v1 artifact/catalog cutover, local/development migration, native exact-SHA bootstrap and the 27-task/1,811-test deterministic gate passed; no deployment. [Task 319](319-app-cold-start-acceptance-blocker.md) proved the retained App cache and identified the inner readiness budget mismatch. The human authorized another 30 seconds of runtime headroom and one-CPU compute. Task 310 is correcting the App/platform cookie namespace collision and rerunning full hosted acceptance before the late Task 37 API audit. Runtime-plumbing simplification remains deferred discussion, not queued implementation.** Task 200 remains historical diagnosis/evidence; Tasks 201–206 own the architectural resolution and operator-accepted closeout. Preserve the earlier completion records; their reported green checks do not cover the newly reviewed failures. Use one coordinated migration branch; no half-migrated deployment, permanent SDK aliases, dual-runtime fallback or compatibility framework. Task 226 intentionally rebases the complete pre-release PostgreSQL schema/migration history, not only GitHub tables. Task 220 fully reset the Neon development database, including existing Auth/workspace/Project/control-plane rows, and recreated it from the single clean baseline. The persistent local database was also reset; other local databases with the old journal require one reset. Production remains excluded; historical incident/task evidence is documentation only. Migration success is not by itself proof of Test1's historical root cause. Task 184 remains independently suspended only until a tagged Inspector release containing merged fix #2572 is published; #2517 itself is closed and no longer blocks on implementation.

## ASAP — hosted MCP authentication recovery

The current `fix-gemini-mcp-auth` branch contains the observed Gemini DCR compatibility correction. Before unrelated feature work:

1. [x] [172 — Gemini MCP browser OAuth recovery](172-gemini-mcp-browser-oauth-recovery.md) — development Auth/Platform recovery deployed; local proof passed and operator confirms Gemini connects; hosted Project read and approved-scope evidence remain pending.
2. [x] [174 — Auth-to-dashboard session handoff](174-auth-to-dashboard-session-handoff.md) — Auth-owned server handoff, PostgreSQL single-consumer guard and distinct-host browser proof completed; serial repository check passed. Existing dashboard credential entry remains until 173; no cloud rollout performed.
3. [x] [173 — Canonical Auth UI and unified authentication entry](173-shared-dashboard-and-oauth-auth-ui.md) — complete per human instruction: shared React/shadcn Vega Auth UI, automatic dashboard handoff, signup/OAuth continuity and duplicate credential removal; real local browser proof and full serial repository check passed. Development rollout and hosted dashboard signup/login/logout proof passed. Fresh hosted Gemini acceptance remains separate.
4. [x] [180 — Restore SPA dashboard authentication and remove cross-origin handoff](180-spa-dashboard-auth-and-handoff-removal.md) — SPA+BFF sign-in/signup/sign-out, shared Auth presentation, session fencing, and full handoff cleanup implemented; local/shared development databases reset to the cleaned migrations. Built local browser and serial repository diagnostic passed; default parallel test timing failures remain with Task 175. No cloud rollout performed. See completion evidence.
5. [x] [181 — Normalize repeated frontend UI into typed data-driven compositions](181-data-driven-repeated-ui-cleanup.md) — post-180 audit completed; shared provider controls use one typed readonly catalog and derived presentation types. Focused typechecks/tests/build and structural checks passed; default parallel check reproduced the Projects async-wait failure owned by Task 175. See completion evidence.
6. [x] [175 — Reliable parallel check and dashboard tests](175-parallel-check-dashboard-test-reliability.md) — correct late App startup diagnosed; finite DOM observation budget and cancellation/isolation regression implemented. Five consecutive default parallel checks passed (768 tests each), with unchanged worker overlap and measured runtime; CI not executed. See completion evidence.

Task 172's queue completion is operator-selected; its pending hosted Project-read/scope evidence remains recorded separately. Tasks 174 and 173 remain completed historical evidence and must not be reopened. Human review superseded only their dashboard-entry architecture: Task 180 is the active implementation and restores smooth first-party SPA authentication while keeping Auth-origin MCP/OAuth login, consent, DCR/CIMD and Gemini compatibility intact. Do not share parent-domain cookies or expose session tokens to browser JavaScript.

Task 181 is a post-180 presentation cleanup and must re-read the landed code rather than edit the in-flight implementation. Task 175 owns parallel-verification reliability, not auth UX or presentation structure. Its workspace-concurrency-one run remains a diagnostic workaround, not the new default. Preserve 172/174/173 completion records and execute `180 → 181 → 175` before the MCP usability corrections below.

## MCP usability corrections — after Task 175

Source review at `7d8c4ee` covered the 26 registered Project, workspace/code and browser tools. The full inventory and remaining discovery/feedback findings are recorded in Task 178; this is source evidence, not deployed-host or real-agent acceptance.

1. [x] [176 — Automatic workspace ownership for Project creation](176-project-create-automatic-workspace.md) — name-only actor-derived ownership, strict stale-selector rejection and shared contract/service cleanup completed; real PostgreSQL, modern/legacy SDK HTTP discovery/create, cancellation recovery, 13 AX scenarios and default parallel check (780 tests) passed. No deployment or hosted-client rollout proof performed; see completion evidence.
2. [x] [177 — Workspace observations without ownership IDs](177-workspace-observation-without-ownership-ids.md) — status/ensure schemas and service omit ownership IDs; compatible dashboard parsing, real PostgreSQL/SDK HTTP/REST, AX, local browser proof and default parallel check (787 tests) passed. Consumer-first rollout documented; no hosted rollout performed. See completion evidence.
3. [x] [179 — Bounded workspace directory listing](179-bounded-workspace-directory-listing.md) — shallow Project-relative navigation, producing-side entry/UTF-8 JSON/execution bounds and truthful truncation implemented; focused PostgreSQL/SDK HTTP, AX, Linux and real-Sandbox mechanism proof passed. No deployment; see completion evidence.
4. [x] [183 — Headless local-LLM MCP agent acceptance harness](183-headless-local-llm-mcp-agent-acceptance.md) — completed: official MCP discovery/execution with real local Auth/OAuth/PostgreSQL and LM Studio custom function calling. Qwen3 4B passed all four focused and seven-Project-tool diagnostic; cold owned-runtime cleanup and full deterministic check passed. Excluded from ordinary `pnpm check`; see completion evidence.
5. [x] [178 — Self-explanatory MCP tools and truthful feedback](178-mcp-tool-usability-and-discovery.md) — schema-local argument/lifecycle guidance, truthful safety/outcome summaries and all 26 minimal calls through modern/legacy SDK HTTP completed; PostgreSQL, 13 AX scenarios and full parallel check passed. No deployment or fresh hosted-client walkthrough; unknown-checkpoint receipt and host presentation limits recorded separately. See completion evidence.
6. [Suspended until tagged Inspector release containing #2572] [184 — Reference MCP OAuth host acceptance](184-reference-mcp-oauth-host-acceptance.md) — **upstream fix merged; release pending.** Inspector #2517 is closed by merged PR #2572, but latest tagged release 2.9.0 predates the fix. Keep the current runner unchanged; once a tagged supported release contains #2572, verify it, update the exact pin, and rerun the existing gate with no VibeEasy Auth/token-store workaround.
7. [x] [185 — llama.cpp local-LLM MCP acceptance](185-llama-cpp-local-llm-runtime.md) — owned loopback llama-server, explicit GGUF path and bounded readiness/cleanup implemented; Qwen3 4B passed all four focused and seven-tool discovery scenarios. Fourteen deterministic harness tests and full default parallel check passed; active setup/testing docs migrated. No cloud deployment; see completion evidence.
8. [x] [187 — MCP approval boundaries and autonomous Project build flow](187-mcp-approval-boundaries-and-build-autonomy.md) — P1 client/MCP UX follow-up after the P0 Sandbox migration: keep truthful annotations and OAuth scopes, but align agent instructions and optional Gemini per-tool policy so Project creation/lifecycle stays confirmable while routine ensure/edit/exec/checkpoint/browser work can proceed without redundant conversational or host prompts. Also remove cargo-cult `workspace.ensure → browser.open` when `browser.open` can prepare preview itself.

Completed prerequisite chain: `175 → 176 → 177 → 179 → 183 → 178 → 185`. The immediate migration queue above takes priority: after completed 189–192 and 212, continue with `213 → 215–221 → close 214 → 193 → 208 → 209 → 210 → close 207 → 187` after operator-accepted Task 206 closeout. Task 183 remains completed historical model-behavior evidence. Task 184 owns standards-oriented OAuth-host interoperability through MCP Inspector and resumes independently when a tagged supported release containing merged fix #2572 is available; Task 185 completed the local inference migration. Task 187 owns approval ergonomics/client policy over the established tool surface and must not weaken authorization or falsify safety annotations. Do not add workspace-lookup tools, implicit current-Project state, a second schema registry, a generic eval framework, GUI automation or token-store scraping. Existing filesystem Task 114 retains its broader safety audit; Task 179 addresses only the concrete listing gap.

## Dashboard UI adaptation — next control-panel work

Parent: [169 — Dashboard-01 adaptation plan](169-dashboard-01-adaptation-plan.md). The shell/table adaptation, onboarding polish and authenticated dashboard coherence pass are complete. The development-only real-assistant gate is complete by operator confirmation on 2026-10-05. Production D1 / Task 31 and Tasks 250/91/253/92/81/93/254/94/95/96 are complete; Tasks 97–98 and parent 32 are complete; Task 102 is complete; Task 256 live refresh is complete with controls explicitly deferred; continue with Task 103 / Phase K. Final launch-onboarding installation acceptance remains separate:

1. [x] [170 — Persistent authenticated shell](170-dashboard-01-authenticated-shell.md): actual dashboard-01 sidebar/inset/header, existing URLs under one private layout, preserved session isolation.
2. [x] [171 — Backend-backed Projects table](171-dashboard-01-projects-table.md): actual ProjectSummary rows, controlled search/archive toolbar and cursor continuation, no demo data or unsupported controls. Completed: full `pnpm check`, local/backend/built-browser acceptance and explicitly requested development deployment/login verification passed (see Task 171 evidence).
3. [x] [182 — Polish Start-a-Project onboarding UI and UX](182-start-project-onboarding-ui-polish.md): shared four-step presentation, responsive assistant choices, focused guide, cohesive accessible copy controls, progressive disclosure and return actions completed. All 64 dashboard tests, local Chromium desktop/mobile/zoom-equivalent journeys, production build and default parallel repository check passed. No deployment or backend/auth/MCP/product-state changes; see completion evidence.
4. [x] [186 — Dashboard UX coherence and Project workflow polish](186-dashboard-ux-coherence-polish.md): completed; list/detail hierarchy, truthful loading/empty/error states, lifecycle/status clarity, primary preview action and responsive accessibility. 67 dashboard tests, real local and compiled-Worker Chromium journeys, and the full default-parallel repository check passed. Explicitly requested development dashboard rollout and hosted signup/login/logout proof also passed; see completion evidence.

Keep installed `bIkeymG`/Vega and existing contracts/query/preview/auth behavior. Task 182 owns onboarding and remains complete; Task 186 owns the broader authenticated dashboard coherence pass and must not redesign onboarding, invent unsupported Project actions/status, or change preview/auth semantics. Existing assistant-installation Tasks 164–168 stay separate; their non-UI work may continue, and Task 168's final presentation should reuse the polished onboarding language/presentation rather than introduce another competing layout. Preserve historical gate notes; the development-only Task-35 acceptance is now complete by operator confirmation. Tasks 88–90 and parent 31 are complete; Tasks 250 and 91 are complete; Tasks 253, 92, 81, 93, 254, 94, 95 and 96 are complete; Tasks 97–98 and parent 32 are complete; Task 102 is complete; Task 256 live refresh is complete with controls explicitly deferred; Task 257 and parent 33 are complete; Task 258 is complete; Tasks 270–271 are complete; Working/dashboard and real Live release acceptance passed with verified cleanup; Task 261 is complete with secure embedding and deployed-development bootstrap/HMR acceptance; Task 262 is complete with URL-owned Working/Live, private full-size viewing and deterministic/local Chromium proof; Task 263 is complete with readiness-driven startup/recovery, the 1,614-test deterministic gate and real local Chromium HTTP 503 recovery proof; no deployment. Task 264 is complete: development-only state bridge, retained starter v2, 1,618-test deterministic gate and real local/native Chromium HMR/error/reconnect/production-exclusion proof passed; no deployment. Task 265 is complete: compact top navigation, isolated PostgreSQL race fixtures, actual Chromium and the 26-task/1,618-test deterministic gate passed; earlier failures remain recorded. Task 266 is complete: canonical Guide, reusable prompt recipes, preserved assistant setup and truthful Working/Live help passed local Chromium and the 26-task/1,620-test deterministic gate; no deployment. Tasks 269, 273–277 and parent 272 are complete; Tasks 285/312 and parent 279 are complete: hosted optional database/App acceptance, exact cold checkpoint recovery and owned cleanup passed. Tasks 303–306 are complete; Task 307 was reset/superseded, Task 308 cancelled; Task 314 is complete: signed internal App first-user create/status, real D1 fencing/replay/recovery, standalone Chromium and the 27-task/1,766-test deterministic gate passed without deployment; Task 315 is complete: signed first-user password recovery, D1 version/writer admission, preserved-session and unknown-outcome proof, fresh standalone App check and the 27-task/1,771-test deterministic gate passed without deployment; Task 316 is complete: private authorized Working/Live Accounts service, verifier-only signing, real PostgreSQL/workerd/native proof and the 27-task/1,791-test deterministic gate passed without deployment; Task 317 is complete: strict session-only Accounts BFF, canonical browser API, composed PostgreSQL proof and the 27-task/1,800-test deterministic gate passed without deployment; Task 318 is complete: browser-only first-user credentials/reset, honest unknown outcomes, scoped lifetime/privacy, real PostgreSQL composition, local Chromium and the 27-task/1,811-test deterministic gate passed without deployment; Task 309 is complete: zero-reference guarded authenticated App v1 artifact/catalog cutover, local/development migration, native exact-SHA bootstrap and the 27-task/1,811-test deterministic gate passed; no deployment. [Task 319](319-app-cold-start-acceptance-blocker.md) proved the retained App cache and identified the inner readiness budget mismatch. The human authorized another 30 seconds of runtime headroom and one-CPU compute. Task 310 is correcting the App/platform cookie namespace collision and rerunning full hosted acceptance before the late Task 37 API audit.

## Agent start sequence

For every executable task:

1. Read [`../AGENTS.md`](../AGENTS.md).
2. Read the [`documentation contract`](../docs/README.md).
3. Read the selected task completely.
4. Apply the **Task-size gate**, **Engineering-quality gate**, and applicable rule → owner → proof mapping in [`TEMPLATE.md`](TEMPLATE.md).
5. Identify the current authoritative path before coding: public schema/adapter → application service/domain → durable coordination/state → narrow provider/runtime port → provider implementation → canonical result/error.
6. Identify an existing repository pattern to reuse. Do not create a parallel path because it is shorter.
7. Define applicable race/retry/unknown-outcome/trust/bounds proof obligations before implementing the happy path.
8. If the task changes MCP/REST public behavior, read [`../docs/agent-interface.md`](../docs/agent-interface.md).
9. If it changes application/provider/module boundaries, read [`../docs/code-architecture.md`](../docs/code-architecture.md).
10. If it adds/changes a meaningful timeout, TTL, size/count/concurrency limit, retry interval, quota, runtime knob, provider coordinate, hostname, environment variable, or other operational constant, read [`../docs/configuration.md`](../docs/configuration.md).
11. If it changes material test behavior or provider/cloud acceptance, read [`../docs/testing.md`](../docs/testing.md).
12. Inspect current code/tests before editing; task wording never authorizes overwriting a newer correct design.
13. For every material external dependency/provider/protocol, follow [`../docs/external-dependency-research.md`](../docs/external-dependency-research.md): inspect pinned versions/config, official docs/specs, relevant changelogs, and authoritative source/types where needed.
14. Distinguish **documented guarantee**, **pinned implementation behavior**, **observed provider behavior**, and **assumption**.
15. Run focused validation first, then `corepack pnpm check` unless the task explicitly documents an exception.
16. External/provider/cloud suites that are unavailable or skipped are **not** passes.
17. Report research, engineering evidence, failure/recovery evidence, docs impact, deviations, and intentionally deferred follow-ups exactly as required by the task.

Research is especially mandatory for Cloudflare, MCP, Better Auth/OAuth, GitHub APIs, Wrangler/Vite/Miniflare, Browser Run, Workflows, D1, Workers for Platforms, R2, Neon/Hyperdrive, OpenTofu/provider behavior, Sentry/OpenTelemetry, and material testing-tool changes.

If task wording conflicts with current code/docs or verified upstream behavior, preserve the underlying product invariant and use the current supported mechanism. Do not reintroduce stale architecture simply to match prose.

## Task sizing + engineering-quality rule

[`TEMPLATE.md`](TEMPLATE.md) and [`../docs/task-authoring.md`](../docs/task-authoring.md) are authoritative.

Normal executable task:

```text
one dominant mergeable outcome
~30–90 minutes focused human-equivalent work in the common case
1–3 tightly coupled implementation boundaries
<=3 implementation milestones
one primary failure/recovery model
one reviewable PR-sized green diff
```

A correct implementation is **not** “compiles + happy-path test passes.” It must reuse the authoritative service/domain/provider path and prove the applicable concurrency, retry, unknown-outcome, trust, resource-bound, cleanup, and provider-failure invariants.

The prohibited shortcut patterns in `TEMPLATE.md` are part of the execution contract.

## Core architecture/testing rules

```text
agent complexity should decrease as platform complexity increases

invariants belong at the lowest practical layer
→ types/module structure
→ application-service/domain API
→ runtime validation
→ architecture/contract tests
→ docs only where judgment remains

Project = the VibeEasy-owned resource the user/agent works on
Application/app = executable/generated software produced or run by a Project
project-owned development source root = /workspace/project
canonical runtime constant = PROJECT_DIR
never reintroduce app_id / AppsService / ProjectCoordinator / PROJECT_DIR for Project ownership

providers/internal IDs stay server-side
public DTOs are not internal domain/provider state
application services own product semantics and authorization
transports/UI are adapters
provider calls do not live inside DB transactions
unknown external side effects are inspected/reconciled, not blindly retried
cancel requested never means rollback/non-execution
untrusted source/browser/log/runtime content remains data, never instruction/control metadata
results are bounded at/before the expensive owning layer
meaningful product/runtime values have one canonical config/contract/security/local owner
ordinary pnpm check remains deterministic with respect to external SaaS
```

## Completed foundation

Completed:

```text
01–11
13–15
18–23
38–53 except intentionally unused 54
55, 56
```

Also completed foundation/architecture work includes Tasks 41, 43, 46, 47, 48, 49, 50, 51, 52, 39, 40, and 53.

There is intentionally **no Task 54**. VibeEasy does not currently have a repeatable local/provider-backed LLM execution environment. Deterministic AX is Task 53; real hosted-client interoperability belongs to Task 35.

# P0 — Closed-beta executable queue

The queue is dependency-aware, not numerically sorted.

## Phase A — Closed-beta identity and access

Parent: [`24-closed-beta-access-and-personal-workspace.md`](24-closed-beta-access-and-personal-workspace.md)

1. [x] [`55-beta-admission-and-personal-workspace-persistence.md`](55-beta-admission-and-personal-workspace-persistence.md) — completed
2. [x] [`56-auth-worker-beta-admission-lifecycle.md`](56-auth-worker-beta-admission-lifecycle.md) — completed
3. [x] [`57-two-origin-oauth-protected-resource-contract.md`](57-two-origin-oauth-protected-resource-contract.md) — completed
4. [x] [`58-better-auth-dcr-compatibility.md`](58-better-auth-dcr-compatibility.md) — completed
5. [x] [`59-safe-cimd-client-metadata-transport.md`](59-safe-cimd-client-metadata-transport.md) — completed
6. [x] [`60-beta-admission-maintainer-tooling.md`](60-beta-admission-maintainer-tooling.md) — completed

Hosted Claude/Gemini/ChatGPT interoperability is not duplicated here; Task 35 owns deployed-client acceptance.

## Phase B — Natural project lifecycle

Parent: [`25-natural-project-discovery-and-lifecycle.md`](25-natural-project-discovery-and-lifecycle.md)

1. [x] [`61-project-list-search-and-activity.md`](61-project-list-search-and-activity.md) — completed
2. [x] [`62-convergent-project-create-recovery.md`](62-convergent-project-create-recovery.md) — completed
3. [x] [`115-project-domain-vocabulary-migration.md`](115-project-domain-vocabulary-migration.md) — completed
4. [x] [`63-project-rename-and-archive-lifecycle.md`](63-project-rename-and-archive-lifecycle.md) — completed

## Phase C — MCP operating contract

Parent: [`26-model-independent-mcp-operating-contract.md`](26-model-independent-mcp-operating-contract.md)

1. [x] [`64-mcp-server-operating-instructions.md`](64-mcp-server-operating-instructions.md) — completed
2. [x] [`65-agent-tool-description-and-result-cleanup.md`](65-agent-tool-description-and-result-cleanup.md) — completed
3. [x] [`66-mcp-operating-contract-regression.md`](66-mcp-operating-contract-regression.md) — completed

## Phase D — Development public ingress + per-project preview origins

Parent: [`27-per-project-preview-origins.md`](27-per-project-preview-origins.md)

1. [x] [`67-preview-host-mapping-and-fail-closed-routing.md`](67-preview-host-mapping-and-fail-closed-routing.md) — completed
2. [x] [`68-preview-bootstrap-cookie-isolation.md`](68-preview-bootstrap-cookie-isolation.md) — completed
3. [x] [`69-preview-wildcard-routing-infrastructure.md`](69-preview-wildcard-routing-infrastructure.md) — completed
4. [x] [`70-preview-http-hmr-cloud-acceptance.md`](70-preview-http-hmr-cloud-acceptance.md) — completed
5. [x] [`141-cold-project-workspace-ensure-reliability.md`](141-cold-project-workspace-ensure-reliability.md) — completed for now by human direction; retry and unknown-outcome handling, safe diagnostics, and repeated cold recovery proof landed. An intermittent unclassified re-ensure failure remains observed and requires follow-up if it recurs. Completed.
6. [x] [`142-project-preview-hmr-delivery.md`](142-project-preview-hmr-delivery.md) — implementation and real-cloud HMR acceptance passed; the repository-wide `pnpm check` gate is green.
7. [x] [`143-diagnostic-evidence-integrity.md`](143-diagnostic-evidence-integrity.md) — canonical cause policy is enforced at type and runtime boundaries; operational/provider wrappers retain real or safe categorical causes. completed.
8. [x] [`140-development-preview-custom-domain-routing.md`](140-development-preview-custom-domain-routing.md) — owned-zone ingress and real HTTPS/auth/API/preview/HMR acceptance completed.

Parent 27 ingress/HMR work and Task 143's diagnostic causality gate are complete.

## Phase E — Quota foundation + current workspace bounds

Parent: [`30-closed-beta-quotas-and-guardrails.md`](30-closed-beta-quotas-and-guardrails.md)

1. [x] [`78-beta-quota-policy-foundation.md`](78-beta-quota-policy-foundation.md) — completed
2. [x] [`79-project-creation-quota.md`](79-project-creation-quota.md) — completed
3. [x] [`82-workspace-execution-and-output-bounds.md`](82-workspace-execution-and-output-bounds.md) — completed

Browser/code/deployment quota children run after their owning primitives exist.

## Repository normalization gate — execute before remaining unfinished phases

Parent: [`116-repository-contracts-config-tooling-normalization.md`](116-repository-contracts-config-tooling-normalization.md) — do not assign directly.

Execute this sequence before starting any currently unfinished task in Phase F or later:

1. [x] [`117-contracts-package-migration.md`](117-contracts-package-migration.md) — rename the shared package to `packages/contracts` / `@vibeeasy/contracts`. completed
2. [x] [`118-config-package-consolidation.md`](118-config-package-consolidation.md) — completed.
3. [x] [`128-browser-config-policy-consolidation.md`](128-browser-config-policy-consolidation.md) — completed.
4. [x] [`129-workspace-runtime-config-consolidation.md`](129-workspace-runtime-config-consolidation.md) — workspace/coordinator/preview operational timing uses canonical RuntimeConfig ownership; completed.
5. [x] [`119-typescript-root-tooling-normalization.md`](119-typescript-root-tooling-normalization.md) — root executable tooling uses TypeScript and canonical package imports; completed.
6. [x] [`120-typescript-app-tooling-normalization.md`](120-typescript-app-tooling-normalization.md) — app-local tooling uses TypeScript and canonical package imports; completed.

Required order:

```text
117 → 118 → 128 → 129 → 119 → 120
```

Do not interleave later product work through a mixed package/config/tooling state unless a human explicitly reprioritizes the queue.

## Beta workspace persistence simplification gate — execute before remaining unfinished phases

Parent: [`135-beta-workspace-persistence-simplification.md`](135-beta-workspace-persistence-simplification.md) — do not assign directly.

Task 123 remains completed product foundation: [`123-project-template-catalog-and-selection.md`](123-project-template-catalog-and-selection.md) keeps durable template/version selection and GitHub repository generation. It is not part of the removed filesystem snapshot architecture.

Execute:

1. [x] [`136-beta-git-workspace-runtime-simplification.md`](136-beta-git-workspace-runtime-simplification.md) — remove workspace snapshot selection/create/restore from the live runtime and restore one Git+pnpm cold path. completed.
2. [x] [`137-snapshot-publication-config-schema-cleanup.md`](137-snapshot-publication-config-schema-cleanup.md) — remove snapshot publication/provider/config/schema/test/task remnants while preserving Task-123 template selection. completed.
3. [x] [`138-beta-git-workspace-cloud-acceptance.md`](138-beta-git-workspace-cloud-acceptance.md) — prove checkpoint durability and cold compute reconstruction from GitHub in real Cloudflare. Public preview TLS is explicitly outside this task; Task 140 owns it. completed.

Required order:

```text
136 → 137 → 138
```

Current continuation across the two gates:

```text
138 → 141 (completed for now) → 142 (completed) → 140 (completed) → 143 (completed) → 74
```

Git-recovery, HMR, owned-zone acceptance, and the Task 143 diagnostic causality gate are complete. If cold ensure fails again, use Task-141 phase diagnostics rather than blocking on natural reproduction.

**Hard gate:** closed beta must not depend on workspace filesystem snapshots, R2 backup restore, FUSE behavior, cold-start p50/p95 targets, or snapshot publication. GitHub `vibeeasy/dev` is the durable development-source truth; a cold Sandbox reconstructs from Git and installs dependencies.

Do not add another cold-start optimization while Tasks 136–138 are in progress. Task 139 is explicitly post-beta and may be reprioritized only if measured user-facing cold-start latency justifies it.

## Phase F — Browser observation

Parent: [`28-browser-observation.md`](28-browser-observation.md)

1. [x] [`71-browser-session-and-open-close.md`](71-browser-session-and-open-close.md) — completed
2. [x] [`72-browser-inspect-and-bounded-events.md`](72-browser-inspect-and-bounded-events.md) — completed
3. [x] [`73-browser-interaction-policy.md`](73-browser-interaction-policy.md) — completed
4. [x] [`74-browser-screenshot-and-real-loop-acceptance.md`](74-browser-screenshot-and-real-loop-acceptance.md) — completed; bounded MCP screenshot and the real Browser Run loop passed on the flat Project preview origin.
5. [x] [`80-browser-session-quota.md`](80-browser-session-quota.md) — user-scoped durable claims, provider-expiry reconciliation, acquisition compensation, and canonical quota/rate errors; implementation landed.
6. [x] [`144-browser-quota-ledger-hardening.md`](144-browser-quota-ledger-hardening.md) — completed; pending-claim expiry derives from canonical browser timing, one session per Project is fixed, and the SQLite claim transaction is explicit.

## Phase G — TypeScript code intelligence

Parent: [`29-typescript-code-intelligence.md`](29-typescript-code-intelligence.md)

1. [x] [`75-typescript-semantic-runtime-and-outline.md`](75-typescript-semantic-runtime-and-outline.md) — pinned Sandbox TypeScript bridge and bounded `code.outline` implemented; local image smoke and repository gate passed.
2. [x] [`76-typescript-definition-and-references.md`](76-typescript-definition-and-references.md) — bounded semantic definition/references with external-location omission; local pinned-image smoke and repository gate passed.
3. [x] [`77-typescript-diagnostics-and-edit-synchronization.md`](77-typescript-diagnostics-and-edit-synchronization.md) — source-generation-fenced, bounded `code.diagnostics`; local pinned-image edit/fix/config smoke and repository gate passed.
4. [x] [`145-code-intelligence-generation-synchronization-hardening.md`](145-code-intelligence-generation-synchronization-hardening.md) — completed; all four reads use the shared generation barrier, short lease fence, and resolved runtime config. Local pinned-image smoke and repository gate passed.
5. [x] [`83-browser-code-result-bounds.md`](83-browser-code-result-bounds.md) — Browser and Code observation consume central result policy during buffering/normalization; repository check passed.
6. [x] [`150-typescript-project-load-readiness-barrier.md`](150-typescript-project-load-readiness-barrier.md) — generation synchronization now waits for an armed TypeScript project-load start/finish cycle; pinned-image and deployed MCP semantic proof passed. completed.
7. [x] [`151-dev-server-readiness-failure-evidence.md`](151-dev-server-readiness-failure-evidence.md) — classified port-5173 startup failures, bounded private evidence before cleanup, and focused real-cloud cold ensure passed on development release `11c3b7c`.
8. [x] [`153-git-workspace-hydration-timeout-and-recovery.md`](153-git-workspace-hydration-timeout-and-recovery.md) — deadline-aware Git hydration, safe staged-clone recovery, and one full cloud run across three fresh Projects and nine physical resets passed; completed by human direction.
9. [x] [`146-code-intelligence-cloud-acceptance.md`](146-code-intelligence-cloud-acceptance.md) — focused semantic and full real-cloud suites passed; semantic freshness, bounded/truncated results, Browser overflow/gap semantics, and provider/path isolation are proven.

## Diagnostics infrastructure prerequisite

1. [x] [`152-workers-observability-diagnostics-enablement.md`](152-workers-observability-diagnostics-enablement.md) — development Workers Logs, invocation logging and 100% sampling; operator token permission and remote `pnpm diagnose` query were proven. completed.

Operator prerequisite:

```text
CLOUDFLARE_API_TOKEN
→ Account → Workers Observability → Write
```

This token is operator tooling only; never add it to Worker runtime bindings.

## Observability simplification gate — execute before Phase H

Parent: [`147-private-observability-simplification.md`](147-private-observability-simplification.md) — do not assign directly.

The public error contract remains strict, but private operator diagnostics must preserve the original useful exception/stack/cause instead of applying public-response sanitization to Workers Logs.

Execute:

1. [x] [`148-public-error-private-diagnostic-separation.md`](148-public-error-private-diagnostic-separation.md) — establish the separate native-exception private diagnostic path while preserving REST/MCP safety.
2. [x] [`149-observability-callsite-migration-and-regression.md`](149-observability-callsite-migration-and-regression.md) — migrate Platform/provider callsites and tests, remove obsolete suppressive machinery, and prove private fidelity + public privacy together.

Required order:

```text
148 → 149 → Phase H (84)
```

This gate intentionally lands before D1/R2 checkpoint work so Phase H does not extend the current over-sanitized telemetry model.

## Phase H — Recoverable local D1 development state

Parent: [`36-development-d1-preview-state.md`](36-development-d1-preview-state.md)

1. [x] [`84-local-d1-preview-runtime.md`](84-local-d1-preview-runtime.md) — completed; explicit Project-local D1 persistence, ensure-time migrations, local preview/runtime proof, and repository gate passed.
2. [x] [`85-development-db-snapshot-storage.md`](85-development-db-snapshot-storage.md) — completed; logical SQL export, immutable SHA-256 R2 storage, PostgreSQL metadata, verified retrieval, and development bucket/migration/Worker rollout completed.
3. [x] [`86-checkpoint-source-db-coherence.md`](86-checkpoint-source-db-coherence.md) — quiesced local D1 export, staged exact source/snapshot pair, verified Git publication, atomic current-pointer finalization, and partial-outcome retry tests completed.
4. [x] [`154-local-d1-runtime-coherence-and-restart.md`](154-local-d1-runtime-coherence-and-restart.md) — completed; runtime-affecting changes quiesce before migration, fresh Vite env.DB sees migrated schema and retained rows, and the repository gate passed.
5. [x] [`155-development-d1-snapshot-portability-contract.md`](155-development-d1-snapshot-portability-contract.md) — completed; virtual tables block checkpoint snapshots, supported D1 data round-trips through pinned Wrangler, and the beta portability limits are documented.
6. [x] [`156-development-checkpoint-durability-hardening.md`](156-development-checkpoint-durability-hardening.md) — completed; exact final remote Git observation, one checkpoint deadline, R2 cause retention, snapshot schema cleanup, and restart recovery passed the repository gate.
7. [x] [`87-development-db-restore-and-cloud-acceptance.md`](87-development-db-restore-and-cloud-acceptance.md) — completed; exact-SHA snapshot restore, clean local D1 import/migration, physical Sandbox replacement, and generated application `env.DB` recovery passed the focused real-cloud test with Worker tail and fixture cleanup. The repository check passed.

Tasks 85–87 enforce Task-78 snapshot size/export/import/transfer bounds. Retained-count/age cleanup is Task 106.

## Control-panel development-loop gate — execute after Phase H, before production

Frontend architecture: [`../docs/control-panel-frontend.md`](../docs/control-panel-frontend.md). Local agent rules: [`../apps/control-panel/AGENTS.md`](../apps/control-panel/AGENTS.md). Test evidence: [`../docs/testing.md#control-panel-tests`](../docs/testing.md#control-panel-tests).

**Tasks 159, 161, 162, 160, 163 and 100 are completed. Task 158 implementation and focused checks are ready; finish its repository gate with local development ports 8788/5173 free before continuing to Task 157.** Task 163 adds local service log viewing and PostgreSQL command helpers over the existing launcher. Preserve completed task files and their scope/history; do not fold this developer-tooling work into Task 100.

1. [x] [`99-control-panel-authenticated-shell.md`](99-control-panel-authenticated-shell.md) — deployed at `dash.vibeeasy.dev`; same-origin Auth/Platform session handoff and real-browser cookie isolation/sign-out acceptance passed.
2. [x] [`159-control-panel-frontend-foundation.md`](159-control-panel-frontend-foundation.md) — completed; CLI-generated UI (subsequently changed to `b1VlIttI`/Luma, then `bIkeymG`/Vega), required tooling, shared strict TS/runtime boundaries, reference shell/fallbacks, and executable structural checks. Full repository check and focused deployed auth/browser smoke passed at task completion.
3. [x] [`161-control-panel-local-and-cloud-development.md`](161-control-panel-local-and-cloud-development.md) — explicit local/cloud-backed startup, fixed ports and safe lifecycle/configuration, plus preset-fidelity and actual TanStack Form sign-in corrections with shared auth/read proof.
4. [x] [`162-control-panel-shared-contract-conformance.md`](162-control-panel-shared-contract-conformance.md) — schema-derived sign-in types, actual shared validators at independently reachable input boundaries, preserved facade compatibility and focused conformance proof; implement only gaps remaining after 161.
5. [x] [`160-control-panel-data-boundary-and-cache-isolation.md`](160-control-panel-data-boundary-and-cache-isolation.md) — shared validated HTTP/contracts/config, typed scoped Query options, verified identity/cache lifetime, safe errors and actual local backend/browser evidence.
6. [x] [`163-local-development-logs-and-db-commands.md`](163-local-development-logs-and-db-commands.md) — extend the existing launcher with labelled/filterable output, independent bounded log viewing and local PostgreSQL up/log/status/stop helpers; preserve data and explicit local/cloud selection.
7. [x] [`100-control-panel-projects-page.md`](100-control-panel-projects-page.md) — bounded scoped list/search, cursor pagination and stable public-ID selection; repository gate and real local backend/browser journey passed.
8. [x] [`158-conversational-project-workflow-and-continuity.md`](158-conversational-project-workflow-and-continuity.md) — implementation/focused MCP+AX proof ready; full repository gate blocked by occupied local development ports 8788/5173. Shared conversation and source-owned `PROJECT.md` continuity require no skill.
9. [x] [`157-beginner-first-project-onboarding-and-persistent-help.md`](157-beginner-first-project-onboarding-and-persistent-help.md) — beginner empty-state onboarding, officially reviewed assistant guides, Task-158 entry prompt and persistent help; repository gate and real local backend/browser journey passed.
10. [x] [`101-control-panel-project-overview-and-preview.md`](101-control-panel-project-overview-and-preview.md) — completed; overview/ephemeral preview, 48 focused tests, real local backend/browser journey, repository gate and deployed `dash.vibeeasy.dev` → real Project workspace/preview smoke passed. Development rollout resolved the old identity-contract skew. Task 96 supplies the read-only production APIs; dashboard integration remains Task 102.

The operator confirmed on 2026-10-05 that the development-only real-assistant handoff acceptance is done. This pre-production gate is complete by operator confirmation; no new per-client/surface traces were supplied in this session. Tasks 88–90 and parent 31 are complete; Tasks 250/91/253/92/81/93/254/94/95/96 are complete; Task 97 is complete; continue with executable Task 98 under Task 32 / Phase J. Task 35's full production/release acceptance remains open.

The completed development-only subset of [`35-closed-beta-product-golden-e2e.md`](35-closed-beta-product-golden-e2e.md) includes Task 158's external handoff scenarios: at least two distinct hosted assistant products, a fresh chat with no transferred history, and an actual mobile surface continuing the same Project through its brief/source and remote read/write/checkpoint tools. The operator confirmation is the acceptance evidence; client/version/surface details remain unrecorded and must not be inferred from local tests.

Required sequence:

```text
Phase H
→ 99 (completed) → 159 (completed)
→ 161 (startup + preset/Form corrections) → 162 (shared contracts) → 160 (data/cache isolation) → 163 (local logs/DB commands) → 100 → 158 → 157 → 101
→ 236 → close 233
→ 251 Project name/slug normalization (completed)
→ 252 retirement-only automatic development checkpointing (completed)
→ Task-35 development-only real-LLM/cross-assistant/mobile acceptance (completed by operator confirmation)
→ Production D1 (88–90 and parent 31 complete)
→ Production deployment
→ 102 → 256 → 257
```

Tasks 159–163 leave auth topology and Project D1/process work unchanged. Task 161 owns developer launcher processes/local-cloud target configuration and the subsequent preset/Form sign-in corrections; `docs/local-development.md` owns setup and the frontend guide owns durable UI/Form rules. Task 163 extends that same launcher for local logs/DB controls, not a second supervisor or remote observability system. Task 162 owns remaining sign-in contract conformance only; `docs/code-architecture.md` owns the shared schema/type rule and the template maps applicable rules to owners/proof. Task 159 remains completed and Task 161's scope is unchanged. Task 158 extends the existing MCP operating contract; Task 157 owns dashboard connection guidance rather than a second conversational workflow. Tasks 102 and 256 completed the automatic deployment-state surfaces after the production primitives. Task 102 is read-only production/history UX; Task 256 completed the live-release UX implementation and must not be expanded beyond the human-approved scope. Task 103 is superseded. Task 257 is final presentation/accessibility coherence only. Task 112 later integrates browser Sentry through the foundation's single reporting seam; Task 111 remains server-side.

## Phase I — Production D1 — complete

Parent: [`31-production-d1-and-migrations.md`](31-production-d1-and-migrations.md). Tasks 88–90 and parent 31 are complete. Task 250 is complete. Task 91 is complete. Tasks 253, 92, 81, 93, 254, 94, 95 and 96 are complete; Task 97 is complete; Task 98 and parent 32 are complete; Task 102 is complete; Task 256 live refresh is complete with controls explicitly deferred; Task 257 and parent 33 are complete; Task 258 is complete; Tasks 270–271 are complete; Task 261 is complete; Task 262 is complete; Task 263 is complete; Task 264 is complete; Task 269 is complete; Tasks 285/312 and parent 279 are complete; Task 306 is next; Task 95 health and recoverable KV activation are complete.

Production D1 is **one persistent database per Project**, created lazily by the first real production release. Development checkpoints never create it and development DB rows are never imported implicitly.

1. [x] [`88-production-d1-resource-provisioning.md`](88-production-d1-resource-provisioning.md) — complete: durable deterministic claim/name, current API research, exact-name lost-response reconciliation, exact UUID ownership, real concurrent D1 proof with verified cleanup and the 1,247-test deterministic gate; no deployment.
2. [x] [`89-exact-source-d1-migrations.md`](89-exact-source-d1-migrations.md) — complete: exact ready checkpoint/verified DirectoryBackup source, isolated pinned official cf runner, durable checksum provenance and inspect-first fencing, SQLite-enforced beta compatibility, real PostgreSQL/native/D1 proof and the 1,285-test deterministic gate; no deployment.
3. [x] [`90-production-d1-binding-integration.md`](90-production-d1-binding-integration.md) — complete: exact migration-ready internal capability, strict WfP `DB` replacement/settings verification, 1,300-test deterministic gate and final 3/3 real provider proof across distinct candidates with receipt-owned cleanup. Historical workers.dev ingress 404s remain recorded; no control-plane deployment.

Required order:

```text
88 → 89 → 90 → close 31
```

## Phase J — Automatic production releases — complete

Parent: [`32-production-deployment-workflow.md`](32-production-deployment-workflow.md)

An **explicit** `workspace.checkpoint` saves development state and queues exact release intent. Completed tasks implement release execution:

```text
explicit checkpoint
→ save durable development state
→ automatically queue the exact checkpoint for production

idle-retirement checkpoint
→ recovery/lifecycle durability only
→ never production
```

Cloudflare **Workflows** is the queue + durable multi-step runner. Do not add Cloudflare Queues unless a later measured fan-out/buffering/high-throughput need justifies a second primitive.

1. [x] [`250-cloudflare-long-running-operation-workflow-foundation.md`](250-cloudflare-long-running-operation-workflow-foundation.md) — complete; deterministic identity, exact-ID create reconciliation and narrow status/restart/terminate control. Actual local Workflow proof and the 26-task/1,311-test deterministic gate passed; no deployment. PostgreSQL remains domain truth.
2. [x] [`91-production-source-transition-and-deployment-intent.md`](91-production-source-transition-and-deployment-intent.md) — complete; atomic checkpoint-linked desired intent/supersession, safety-save isolation and deterministic post-commit Workflow handoff. Real PostgreSQL/workerd lost-response proof, 13 AX scenarios and the 26-task/1,323-test gate passed; no deployment. Workflow phases remain fail-closed until Task 92.
3. [x] [`253-production-migration-pre-apply-recovery.md`](253-production-migration-pre-apply-recovery.md) — complete; exact pre-admission recovery, atomic runner receipt identity/replay fencing, 25 PostgreSQL tests and 4 native/runtime tests with owned cleanup passed; no deployment. Workflow orchestration remains Task 92.
4. [x] [`92-durable-deployment-workflow-orchestration.md`](92-durable-deployment-workflow-orchestration.md) — complete; fixed PostgreSQL phase truth, actual Workflow retry/restart, supersession/cancellation/unknown-effect gates and checkpoint-only source. The 26-task/1,352-test deterministic gate passed; no deployment or live migration. Task 81 and Tasks 93/254 are complete; Task 97 is complete; Task 98 is complete; Task 102 is complete; Task 256 live refresh is complete with controls explicitly deferred; Task 257 and parent 33 are complete; Task 258 is complete; Tasks 270–271 are complete; Task 261 is complete with secure embedding and deployed-development bootstrap/HMR acceptance; Task 262 is complete with URL-owned Working/Live, private full-size viewing and deterministic/local Chromium proof; Task 263 is complete with readiness-driven startup/recovery, the 1,614-test deterministic gate and real local Chromium HTTP 503 recovery proof; no deployment. Task 264 is complete: development-only state bridge, retained starter v2, 1,618-test deterministic gate and real local/native Chromium HMR/error/reconnect/production-exclusion proof passed; no deployment. Task 265 is complete: compact top navigation, isolated PostgreSQL race fixtures, actual Chromium and the 26-task/1,618-test deterministic gate passed; earlier failures remain recorded. Task 266 is complete: canonical Guide, reusable prompt recipes, preserved assistant setup and truthful Working/Live help passed local Chromium and the 26-task/1,620-test deterministic gate; no deployment. Tasks 269, 273–277 and parent 272 are complete; Tasks 285/312 and parent 279 are complete: hosted optional database/App acceptance, exact cold checkpoint recovery and owned cleanup passed. Tasks 303–306 are complete; Task 307 was reset/superseded, Task 308 cancelled; Task 314 is complete: signed internal App first-user create/status, real D1 fencing/replay/recovery, standalone Chromium and the 27-task/1,766-test deterministic gate passed without deployment; Task 315 is complete: signed first-user password recovery, D1 version/writer admission, preserved-session and unknown-outcome proof, fresh standalone App check and the 27-task/1,771-test deterministic gate passed without deployment; Task 316 is complete: private authorized Working/Live Accounts service, verifier-only signing, real PostgreSQL/workerd/native proof and the 27-task/1,791-test deterministic gate passed without deployment; Task 317 is complete: strict session-only Accounts BFF, canonical browser API, composed PostgreSQL proof and the 27-task/1,800-test deterministic gate passed without deployment; Task 318 is complete: browser-only first-user credentials/reset, honest unknown outcomes, scoped lifetime/privacy, real PostgreSQL composition, local Chromium and the 27-task/1,811-test deterministic gate passed without deployment; Task 309 is complete: zero-reference guarded authenticated App v1 artifact/catalog cutover, local/development migration, native exact-SHA bootstrap and the 27-task/1,811-test deterministic gate passed; no deployment. [Task 319](319-app-cold-start-acceptance-blocker.md) proved the retained App cache and identified the inner readiness budget mismatch. The human authorized another 30 seconds of runtime headroom and one-CPU compute. Task 310 is correcting the App/platform cookie namespace collision and rerunning full hosted acceptance before the late Task 37 API audit.
5. [x] [`81-deployment-concurrency-quota.md`](81-deployment-concurrency-quota.md) — complete; typed native global concurrency, PostgreSQL one-running claims, latest-wins backlog and contention retry/restart proof. The 26-task/1,357-test deterministic gate passed; no deployment or live migration. Hosted global queue proof passed in Task 98. Tasks 93/254 are complete; Task 97 is complete; Task 98 is complete; Task 102 is complete; Task 256 live refresh is complete with controls explicitly deferred; Task 257 and parent 33 are complete; Task 258 is complete; Tasks 270–271 are complete; Task 261 is complete with secure embedding and deployed-development bootstrap/HMR acceptance; Task 262 is complete with URL-owned Working/Live, private full-size viewing and deterministic/local Chromium proof; Task 263 is complete with readiness-driven startup/recovery, the 1,614-test deterministic gate and real local Chromium HTTP 503 recovery proof; no deployment. Task 264 is complete: development-only state bridge, retained starter v2, 1,618-test deterministic gate and real local/native Chromium HMR/error/reconnect/production-exclusion proof passed; no deployment. Task 265 is complete: compact top navigation, isolated PostgreSQL race fixtures, actual Chromium and the 26-task/1,618-test deterministic gate passed; earlier failures remain recorded. Task 266 is complete: canonical Guide, reusable prompt recipes, preserved assistant setup and truthful Working/Live help passed local Chromium and the 26-task/1,620-test deterministic gate; no deployment. Tasks 269, 273–277 and parent 272 are complete; Tasks 285/312 and parent 279 are complete: hosted optional database/App acceptance, exact cold checkpoint recovery and owned cleanup passed. Tasks 303–306 are complete; Task 307 was reset/superseded, Task 308 cancelled; Task 314 is complete: signed internal App first-user create/status, real D1 fencing/replay/recovery, standalone Chromium and the 27-task/1,766-test deterministic gate passed without deployment; Task 315 is complete: signed first-user password recovery, D1 version/writer admission, preserved-session and unknown-outcome proof, fresh standalone App check and the 27-task/1,771-test deterministic gate passed without deployment; Task 316 is complete: private authorized Working/Live Accounts service, verifier-only signing, real PostgreSQL/workerd/native proof and the 27-task/1,791-test deterministic gate passed without deployment; Task 317 is complete: strict session-only Accounts BFF, canonical browser API, composed PostgreSQL proof and the 27-task/1,800-test deterministic gate passed without deployment; Task 318 is complete: browser-only first-user credentials/reset, honest unknown outcomes, scoped lifetime/privacy, real PostgreSQL composition, local Chromium and the 27-task/1,811-test deterministic gate passed without deployment; Task 309 is complete: zero-reference guarded authenticated App v1 artifact/catalog cutover, local/development migration, native exact-SHA bootstrap and the 27-task/1,811-test deterministic gate passed; no deployment. [Task 319](319-app-cold-start-acceptance-blocker.md) proved the retained App cache and identified the inner readiness budget mismatch. The human authorized another 30 seconds of runtime headroom and one-CPU compute. Task 310 is correcting the App/platform cookie namespace collision and rerunning full hosted acceptance before the late Task 37 API audit.
6. [x] [`93-clean-exact-sha-deployment-builder.md`](93-clean-exact-sha-deployment-builder.md) — complete by explicit operator acceptance: exact-checkpoint build, immutable artifacts, seven real build/recovery cases, corrected native DB proof and the 1,377-test deterministic gate are accepted. The rotating standard native aggregate failure remains recorded as unresolved evidence and was not reclassified as passed. Filename retained for task-history stability.
7. [x] [`254-production-d1-workflow-phase-composition.md`](254-production-d1-workflow-phase-composition.md) — complete; real database/migrate composition, inspection-only recovery, nine actual Workflow cases, five native receipt/source cases with owned cleanup and the 26-task/1,405-test deterministic gate passed; no deployment or live migration.
8. [x] [`94-workers-for-platforms-staging-publisher.md`](94-workers-for-platforms-staging-publisher.md) — complete; exact immutable module/asset/D1 candidate, durable once-only PUT admission and lost-response inspection. Real disposable WfP/D1 fixture with verified cleanup and the 26-task/1,430-test gate passed; no control-plane deployment or live migration. Publishing never activates production.
9. [x] [`95-production-health-and-activation.md`](95-production-health-and-activation.md) — **complete**; direct exact candidate health, durable admission/conditional R2 activation and atomic PostgreSQL confirmation. Real PostgreSQL/workerd races, disposable WfP/R2 cutover with verified cleanup, and the 26-task/1,461-test gate passed; no hosted rollout or persistent migration.
10. [x] [`96-production-deployment-public-surface.md`](96-production-deployment-public-surface.md) — complete; shared authorized read-only REST/MCP current/desired/latest, six steps and bounded microsecond-keyset history. The 26-task/1,473-test deterministic gate and 14 AX scenarios passed; no deployment or live migration.
11. [x] [`255-workers-kv-production-routing-cutover.md`](255-workers-kv-production-routing-cutover.md) — complete; KV-only implementation and deterministic/provider gates, development KV/schema/dispatch namespace, matching Platform/Dispatch rollout, deployed service-binding routing smoke and owned cleanup passed. Public-domain/full release acceptance remains Task 98.
12. [x] [`97-deployment-cancellation-semantics.md`](97-deployment-cancellation-semantics.md) — complete; same-deployment safe retry, one restart intent per step attempt, inspection-only unknown recovery and cooperative cancellation preserve active truth. PostgreSQL/actual Workflow/REST/MCP proof and the 26-task/1,511-test gate passed; migration 0010 is not applied live. Stopped before Task 98 by human instruction.
13. [x] [`98-production-deployment-cloud-acceptance.md`](98-production-deployment-cloud-acceptance.md) — complete; all three development hosted scenarios, first-level HTTPS routing, native queue/supersession, persistent D1, client-response-loss/safe retry and exact owned cleanup passed, plus seven native build tests and the 26-task/1,526-test gate. Production environment excluded; parent 32 is closed.

Required order after Phase I:

```text
250 → 91 → 253 → 92 → 81 → 93 → 254 → 94 → 95 → 96 → 255 → 97 → 98 → close 32
```

Final production truth hierarchy:

```text
projects.desired_deployment_id = latest release intent / activation eligibility
projects.active_deployment_id = control-plane-confirmed active deployment
Workers KV Project route = eventually-consistent serving-plane projection
PostgreSQL deployment steps = product phase truth
exact WfP candidate = provider resource truth
Cloudflare Workflow state/events = queued/execution evidence
```

A newer desired release can supersede older queued work. A running older release may reconcile its already-admitted phase, but it cannot admit a route mutation after the desired pointer advances. An already-admitted KV route update must be inspected and confirmed truthfully even if a newer release is now desired.

## Phase K — Human control panel — complete

Parent: [`33-control-panel-mvp.md`](33-control-panel-mvp.md) — do not assign directly.

Tasks 159–163, 99–101 and 157–158 are already complete. Task 98 and parent 32 are complete. Task 102 is complete: Project Overview/Deployments routes, read-only production/history/detail, scoped cancellation and local Chromium/PostgreSQL proof passed without deployment. Task 256 live refresh is complete with controls explicitly deferred. Task 257 and parent 33 are complete; Task 258 is complete; Tasks 270–271 are complete; Working/dashboard and real Live release acceptance passed with verified cleanup; Task 261 is complete with secure embedding and deployed-development bootstrap/HMR acceptance; Task 262 is complete with URL-owned Working/Live, private full-size viewing and deterministic/local Chromium proof; Task 263 is complete with readiness-driven startup/recovery, the 1,614-test deterministic gate and real local Chromium HTTP 503 recovery proof; no deployment. Task 264 is complete: development-only state bridge, retained starter v2, 1,618-test deterministic gate and real local/native Chromium HMR/error/reconnect/production-exclusion proof passed; no deployment. Task 265 is complete: compact top navigation, isolated PostgreSQL race fixtures, actual Chromium and the 26-task/1,618-test deterministic gate passed; earlier failures remain recorded. Task 266 is complete: canonical Guide, reusable prompt recipes, preserved assistant setup and truthful Working/Live help passed local Chromium and the 26-task/1,620-test deterministic gate; no deployment. Tasks 269, 273–277 and parent 272 are complete; Tasks 285/312 and parent 279 are complete: hosted optional database/App acceptance, exact cold checkpoint recovery and owned cleanup passed. Tasks 303–306 are complete; Task 307 was reset/superseded, Task 308 cancelled; Task 314 is complete: signed internal App first-user create/status, real D1 fencing/replay/recovery, standalone Chromium and the 27-task/1,766-test deterministic gate passed without deployment; Task 315 is complete: signed first-user password recovery, D1 version/writer admission, preserved-session and unknown-outcome proof, fresh standalone App check and the 27-task/1,771-test deterministic gate passed without deployment; Task 316 is complete: private authorized Working/Live Accounts service, verifier-only signing, real PostgreSQL/workerd/native proof and the 27-task/1,791-test deterministic gate passed without deployment; Task 317 is complete: strict session-only Accounts BFF, canonical browser API, composed PostgreSQL proof and the 27-task/1,800-test deterministic gate passed without deployment; Task 318 is complete: browser-only first-user credentials/reset, honest unknown outcomes, scoped lifetime/privacy, real PostgreSQL composition, local Chromium and the 27-task/1,811-test deterministic gate passed without deployment; Task 309 is complete: zero-reference guarded authenticated App v1 artifact/catalog cutover, local/development migration, native exact-SHA bootstrap and the 27-task/1,811-test deterministic gate passed; no deployment. [Task 319](319-app-cold-start-acceptance-blocker.md) proved the retained App cache and identified the inner readiness budget mismatch. The human authorized another 30 seconds of runtime headroom and one-CPU compute. Task 310 is correcting the App/platform cookie namespace collision and rerunning full hosted acceptance before the late Task 37 API audit. Phase K order:

1. [x] [`102-control-panel-deployments.md`](102-control-panel-deployments.md) — complete; Project workspace information architecture, truthful production overview, bounded history and six-step detail with focused and real local Chromium/PostgreSQL proof; no deployment or controls.
2. [x] [`256-control-panel-deployment-controls-live-release-ux.md`](256-control-panel-deployment-controls-live-release-ux.md) — live-refresh scope complete: five-second visible-tab adaptive observation, terminal/error stop, route/account teardown and real local Chromium/PostgreSQL convergence. Retry/cancel controls and their public eligibility prerequisite are explicitly deferred by the user on 2026-10-06; no deployment.
3. [`103-control-panel-lifecycle-and-recovery.md`](103-control-panel-lifecycle-and-recovery.md) — **superseded**; lifecycle/settings UI is out of scope for Phase K.
4. [x] [`257-phase-k-project-workspace-ux-coherence.md`](257-phase-k-project-workspace-ux-coherence.md) — complete; coherent workspace hierarchy, responsive history, Unicode identity and local Chromium light/dark/focus/reflow proof; all 26 deterministic tasks and 1,552 tests passed. Human-requested Light/Dark/System choices are deployed in the sidebar footer; 112 dashboard tests and focused local/hosted browser acceptance passed (full gate not repeated for the selector at human request).

Required Phase-K order:

```text
98 completes
→ 102
→ 256
→ 257
→ close 33
```

UX direction is intentionally Project-centered rather than one long detail page: `/projects/:projectId` is Overview, Deployments has its own Router-owned subsection/history/detail, Task 103 is superseded; do not add a Settings/lifecycle surface in Phase K. Preserve the Vega/dashboard-01 design language, Task-249 status semantics, current auth/query/preview boundaries and server-owned product truth. Do not add fake metrics, raw provider consoles, embedded IDE/chat, manual Deploy, or a second mobile UI.

## P0 dogfood corrections and Working-app redesign — before Sentry

Real end-to-end dogfood found an MCP readiness gap and exposed a larger non-technical preview UX problem. Fix these before freezing the beta observability surface:

1. [x] [`258-mcp-development-readiness-and-release-clarity.md`](258-mcp-development-readiness-and-release-clarity.md) — **complete**; separate workspace/process/preview truth, one non-waking preview observation and exact checkpoint → deployment follow-up. The 26-task/1,578-test deterministic gate, 15 AX scenarios and development-cloud readiness regression passed with verified fixture cleanup; published to development only.
2. [x] [`270-dedicated-preview-namespace-tls-cutover.md`](270-dedicated-preview-namespace-tls-cutover.md) — **complete**; dedicated development preview TLS/DNS/routing and legacy removal deployed, 1,579-test deterministic gate and two-Project HTTP/HMR proof passed. Remaining dashboard cloud acceptance is deferred to Task 271 by operator instruction.
3. [x] [`271-dedicated-live-app-namespace-cutover.md`](271-dedicated-live-app-namespace-cutover.md) — **complete**; canonical Live URLs at `prj-<payload>.apps.vibeeasy.dev`, direct Dispatch routing and shared Active Working/Live TLS deployed. The 1,585-test deterministic gate, dashboard/Working-HMR and isolated real release acceptance passed with verified cleanup. The first pre-release checkpoint HTTP 500 is preserved as unclassified evidence.
4. [x] [`261-secure-embedded-working-app-viewer.md`](261-secure-embedded-working-app-viewer.md) — complete; secure embedded private working app, strict dashboard/preview framing, transient capability ownership, 26-task/1,590-test deterministic gate and local/hosted Chromium bootstrap, interaction and HMR proof passed. Development published with verified acceptance cleanup; production excluded.
5. [x] [`262-project-overview-working-live-product-model.md`](262-project-overview-working-live-product-model.md) — **complete**; URL-owned Working · Private / Live · Public Overview, private full-size viewing, exact Live link copying and deterministic/local Chromium proof; no deployment.
6. [x] [`263-working-app-startup-and-recovery-ux.md`](263-working-app-startup-and-recovery-ux.md) — **complete**; layered readiness, automatic capability/mount recovery, truthful canvas states, healthy-frame retention, 26-task/1,614-test deterministic gate and real local Chromium HTTP 503 recovery proof; no deployment.
7. [x] [`264-working-app-hmr-status-bridge.md`](264-working-app-hmr-status-bridge.md) — **complete**; development-only exact-origin state bridge, retained starter v2, 26-task/1,618-test deterministic gate and real local/native Chromium HMR/error/reconnect/production-exclusion proof passed; same iframe and capability, Vite owns reconnect document reload; no deployment.
8. [x] [`265-compact-top-navigation-dashboard-shell.md`](265-compact-top-navigation-dashboard-shell.md) — **complete**; compact Projects / Guide / Account top navigation, isolated PostgreSQL trigger-DDL fixtures, real appearance-owner/browser proof and the 26-task/1,618-test deterministic gate passed. Earlier fixture, browser and simulator failure evidence remains recorded. No deployment; Tasks 269, 273–277 and parent 272 are complete; Tasks 285/312 and parent 279 are complete: hosted optional database/App acceptance, exact cold checkpoint recovery and owned cleanup passed. Tasks 303–306 are complete; Task 307 was reset/superseded, Task 308 cancelled; Task 314 is complete: signed internal App first-user create/status, real D1 fencing/replay/recovery, standalone Chromium and the 27-task/1,766-test deterministic gate passed without deployment; Task 315 is complete: signed first-user password recovery, D1 version/writer admission, preserved-session and unknown-outcome proof, fresh standalone App check and the 27-task/1,771-test deterministic gate passed without deployment; Task 316 is complete: private authorized Working/Live Accounts service, verifier-only signing, real PostgreSQL/workerd/native proof and the 27-task/1,791-test deterministic gate passed without deployment; Task 317 is complete: strict session-only Accounts BFF, canonical browser API, composed PostgreSQL proof and the 27-task/1,800-test deterministic gate passed without deployment; Task 318 is complete: browser-only first-user credentials/reset, honest unknown outcomes, scoped lifetime/privacy, real PostgreSQL composition, local Chromium and the 27-task/1,811-test deterministic gate passed without deployment; Task 309 is complete: zero-reference guarded authenticated App v1 artifact/catalog cutover, local/development migration, native exact-SHA bootstrap and the 27-task/1,811-test deterministic gate passed; no deployment. [Task 319](319-app-cold-start-acceptance-blocker.md) proved the retained App cache and identified the inner readiness budget mismatch. The human authorized another 30 seconds of runtime headroom and one-CPU compute. Task 310 is correcting the App/platform cookie namespace collision and rerunning full hosted acceptance before the late Task 37 API audit.
9. [x] [`266-dashboard-guide-and-prompt-recipes.md`](266-dashboard-guide-and-prompt-recipes.md) — **complete**; canonical `/guide`, typed reusable prompts, shared assistant setup and actionable Working/Live helpcccccc. Local Chromium desktop/mobile/keyboard proof and the 26-task/1,620-test deterministic gate passed; no deployment. Tasks 269, 273–277 and parent 272 are complete; Tasks 285/312 and parent 279 are complete: hosted optional database/App acceptance, exact cold checkpoint recovery and owned cleanup passed. Tasks 303–306 are complete; Task 307 was reset/superseded, Task 308 cancelled; Task 314 is complete: signed internal App first-user create/status, real D1 fencing/replay/recovery, standalone Chromium and the 27-task/1,766-test deterministic gate passed without deployment; Task 315 is complete: signed first-user password recovery, D1 version/writer admission, preserved-session and unknown-outcome proof, fresh standalone App check and the 27-task/1,771-test deterministic gate passed without deployment; Task 316 is complete: private authorized Working/Live Accounts service, verifier-only signing, real PostgreSQL/workerd/native proof and the 27-task/1,791-test deterministic gate passed without deployment; Task 317 is complete: strict session-only Accounts BFF, canonical browser API, composed PostgreSQL proof and the 27-task/1,800-test deterministic gate passed without deployment; Task 318 is complete: browser-only first-user credentials/reset, honest unknown outcomes, scoped lifetime/privacy, real PostgreSQL composition, local Chromium and the 27-task/1,811-test deterministic gate passed without deployment; Task 309 is complete: zero-reference guarded authenticated App v1 artifact/catalog cutover, local/development migration, native exact-SHA bootstrap and the 27-task/1,811-test deterministic gate passed; no deployment. [Task 319](319-app-cold-start-acceptance-blocker.md) proved the retained App cache and identified the inner readiness budget mismatch. The human authorized another 30 seconds of runtime headroom and one-CPU compute. Task 310 is correcting the App/platform cookie namespace collision and rerunning full hosted acceptance before the late Task 37 API audit.
10. [x] [`267-dashboard-account-and-appearance.md`](267-dashboard-account-and-appearance.md) — **complete**; email-only authenticated Account, existing-theme Appearance, private cache/session isolation, real local Chromium keyboard/contrast/reflow proof and the 26-task/1,641-test deterministic gate passed. No deployment; Tasks 269, 273–277 and parent 272 are complete; Tasks 285/312 and parent 279 are complete: hosted optional database/App acceptance, exact cold checkpoint recovery and owned cleanup passed. Tasks 303–306 are complete; Task 307 was reset/superseded, Task 308 cancelled; Task 314 is complete: signed internal App first-user create/status, real D1 fencing/replay/recovery, standalone Chromium and the 27-task/1,766-test deterministic gate passed without deployment; Task 315 is complete: signed first-user password recovery, D1 version/writer admission, preserved-session and unknown-outcome proof, fresh standalone App check and the 27-task/1,771-test deterministic gate passed without deployment; Task 316 is complete: private authorized Working/Live Accounts service, verifier-only signing, real PostgreSQL/workerd/native proof and the 27-task/1,791-test deterministic gate passed without deployment; Task 317 is complete: strict session-only Accounts BFF, canonical browser API, composed PostgreSQL proof and the 27-task/1,800-test deterministic gate passed without deployment; Task 318 is complete: browser-only first-user credentials/reset, honest unknown outcomes, scoped lifetime/privacy, real PostgreSQL composition, local Chromium and the 27-task/1,811-test deterministic gate passed without deployment; Task 309 is complete: zero-reference guarded authenticated App v1 artifact/catalog cutover, local/development migration, native exact-SHA bootstrap and the 27-task/1,811-test deterministic gate passed; no deployment. [Task 319](319-app-cold-start-acceptance-blocker.md) proved the retained App cache and identified the inner readiness budget mismatch. The human authorized another 30 seconds of runtime headroom and one-CPU compute. Task 310 is correcting the App/platform cookie namespace collision and rerunning full hosted acceptance before the late Task 37 API audit.
11. [x] [`268-dashboard-security-basics.md`](268-dashboard-security-basics.md) — **complete**; canonical bounded password/session controls, safe unknown outcomes, rotated current-session continuity and peer revocation through the existing facade/BFF passed real local Chromium and the 26-task/1,658-test deterministic gate. No deployment; Tasks 269, 273–277 and parent 272 are complete; Tasks 285/312 and parent 279 are complete: hosted optional database/App acceptance, exact cold checkpoint recovery and owned cleanup passed. Tasks 303–306 are complete; Task 307 was reset/superseded, Task 308 cancelled; Task 314 is complete: signed internal App first-user create/status, real D1 fencing/replay/recovery, standalone Chromium and the 27-task/1,766-test deterministic gate passed without deployment; Task 315 is complete: signed first-user password recovery, D1 version/writer admission, preserved-session and unknown-outcome proof, fresh standalone App check and the 27-task/1,771-test deterministic gate passed without deployment; Task 316 is complete: private authorized Working/Live Accounts service, verifier-only signing, real PostgreSQL/workerd/native proof and the 27-task/1,791-test deterministic gate passed without deployment; Task 317 is complete: strict session-only Accounts BFF, canonical browser API, composed PostgreSQL proof and the 27-task/1,800-test deterministic gate passed without deployment; Task 318 is complete: browser-only first-user credentials/reset, honest unknown outcomes, scoped lifetime/privacy, real PostgreSQL composition, local Chromium and the 27-task/1,811-test deterministic gate passed without deployment; Task 309 is complete: zero-reference guarded authenticated App v1 artifact/catalog cutover, local/development migration, native exact-SHA bootstrap and the 27-task/1,811-test deterministic gate passed; no deployment. [Task 319](319-app-cold-start-acceptance-blocker.md) proved the retained App cache and identified the inner readiness budget mismatch. The human authorized another 30 seconds of runtime headroom and one-CPU compute. Task 310 is correcting the App/platform cookie namespace collision and rerunning full hosted acceptance before the late Task 37 API audit.
12. [x] [`269-closed-beta-dashboard-ux-acceptance.md`](269-closed-beta-dashboard-ux-acceptance.md) — **complete**; centered bounded top-navigation/content layout, menu focus correction, inline inspection feedback and plain release guidance. The 26-task/1,659-test deterministic gate, real local Chromium desktop/mobile/light/dark matrix and hosted 1920px Guide/Account/Security journey passed. Deployed the tested working tree to development on 2026-10-06; publication versions and first-failure evidence are recorded in the task. Tasks 273–274 are complete; next execute the late Task 37 API audit under the starter-foundation order.

Required order:

```text
258
→ 270
→ 271
→ 261
→ 262
→ 263
→ 264
→ 265
→ 266
→ 267
→ 268
→ 269
```

Product direction:

```text
Project Overview
→ Your app
→ Working · Private
   embedded, ephemeral, never shareable
→ Live · Public
   stable public URL, open/copy/share

"Preview", "Development" and "Production" are implementation/advanced concepts,
not the primary non-technical Project mental model.
```

## Post-dogfood App starter foundation — before late API audit and Sentry

Parent: [`272-app-starter-foundation-plan.md`](272-app-starter-foundation-plan.md) — **complete parent plan; do not assign directly**.

After the integrated dashboard/dogfood gate, prepare the canonical generated **App** starter before freezing the final machine-surface audit and observability release gates. The starter must be opinionated about engineering conventions, not visual identity; shadcn remains source-owned and freely redesignable. Authentication is intentionally deferred from App v1 rather than shipped half-complete.

Execute after Task 269:

1. [x] [`273-app-starter-visual-ui-foundation.md`](273-app-starter-visual-ui-foundation.md) — **complete**; `templates/app` preserves the React/Vite/Hono/D1/Drizzle runtime with Tailwind v4, source-owned shadcn/Base UI primitives, semantic theme tokens, neutral shell, logo and favicon. Fresh standalone frozen install/typecheck/build, actual local Chromium light/dark/mobile/keyboard/contrast and D1 restart proof, and the 27-task/1,659-test deterministic gate passed; no catalog promotion or deployment. Tasks 273–276 are complete; Tasks 285/312 and parent 279 are complete: hosted optional database/App acceptance, exact cold checkpoint recovery and owned cleanup passed. Tasks 303–306 are complete; Task 307 was reset/superseded, Task 308 cancelled; Task 314 is complete: signed internal App first-user create/status, real D1 fencing/replay/recovery, standalone Chromium and the 27-task/1,766-test deterministic gate passed without deployment; Task 315 is complete: signed first-user password recovery, D1 version/writer admission, preserved-session and unknown-outcome proof, fresh standalone App check and the 27-task/1,771-test deterministic gate passed without deployment; Task 316 is complete: private authorized Working/Live Accounts service, verifier-only signing, real PostgreSQL/workerd/native proof and the 27-task/1,791-test deterministic gate passed without deployment; Task 317 is complete: strict session-only Accounts BFF, canonical browser API, composed PostgreSQL proof and the 27-task/1,800-test deterministic gate passed without deployment; Task 318 is complete: browser-only first-user credentials/reset, honest unknown outcomes, scoped lifetime/privacy, real PostgreSQL composition, local Chromium and the 27-task/1,811-test deterministic gate passed without deployment; Task 309 is complete: zero-reference guarded authenticated App v1 artifact/catalog cutover, local/development migration, native exact-SHA bootstrap and the 27-task/1,811-test deterministic gate passed; no deployment. [Task 319](319-app-cold-start-acceptance-blocker.md) proved the retained App cache and identified the inner readiness budget mismatch. The human authorized another 30 seconds of runtime headroom and one-CPU compute. Task 310 is correcting the App/platform cookie namespace collision and rerunning full hosted acceptance before the late Task 37 API audit.
2. [x] [`274-app-starter-full-stack-reference-flow.md`](274-app-starter-full-stack-reference-flow.md) — **complete**; typed TanStack Router/Query/Form + shared Zod Notes flow, independent Hono validation, native Drizzle/D1, bounded safe transport and authoritative Query rendering. Focused workerd/transport and standalone frozen install/typecheck/build/real Chromium/D1 restart proof passed; broad Workflow failure evidence is retained in the task. No auth, catalog cutover or deployment. Tasks 275–276 are complete; Tasks 285/312 and parent 279 are complete: hosted optional database/App acceptance, exact cold checkpoint recovery and owned cleanup passed. Tasks 303–306 are complete; Task 307 was reset/superseded, Task 308 cancelled; Task 314 is complete: signed internal App first-user create/status, real D1 fencing/replay/recovery, standalone Chromium and the 27-task/1,766-test deterministic gate passed without deployment; Task 315 is complete: signed first-user password recovery, D1 version/writer admission, preserved-session and unknown-outcome proof, fresh standalone App check and the 27-task/1,771-test deterministic gate passed without deployment; Task 316 is complete: private authorized Working/Live Accounts service, verifier-only signing, real PostgreSQL/workerd/native proof and the 27-task/1,791-test deterministic gate passed without deployment; Task 317 is complete: strict session-only Accounts BFF, canonical browser API, composed PostgreSQL proof and the 27-task/1,800-test deterministic gate passed without deployment; Task 318 is complete: browser-only first-user credentials/reset, honest unknown outcomes, scoped lifetime/privacy, real PostgreSQL composition, local Chromium and the 27-task/1,811-test deterministic gate passed without deployment; Task 309 is complete: zero-reference guarded authenticated App v1 artifact/catalog cutover, local/development migration, native exact-SHA bootstrap and the 27-task/1,811-test deterministic gate passed; no deployment. [Task 319](319-app-cold-start-acceptance-blocker.md) proved the retained App cache and identified the inner readiness budget mismatch. The human authorized another 30 seconds of runtime headroom and one-CPU compute. Task 310 is correcting the App/platform cookie namespace collision and rerunning full hosted acceptance before the late Task 37 API audit.
3. [x] [`275-app-starter-verification-loop.md`](275-app-starter-verification-loop.md) — **complete**; App-owned `pnpm check`, actual Cloudflare Vitest Worker/D1 and focused React/transport tests, fresh standalone verification and App D1 restart/migration coherence passed. The 27-task/1,675-test deterministic gate passed; no catalog promotion or deployment. Task 276 is complete; Tasks 285/312 and parent 279 are complete: hosted optional database/App acceptance, exact cold checkpoint recovery and owned cleanup passed. Tasks 303–306 are complete; Task 307 was reset/superseded, Task 308 cancelled; Task 314 is complete: signed internal App first-user create/status, real D1 fencing/replay/recovery, standalone Chromium and the 27-task/1,766-test deterministic gate passed without deployment; Task 315 is complete: signed first-user password recovery, D1 version/writer admission, preserved-session and unknown-outcome proof, fresh standalone App check and the 27-task/1,771-test deterministic gate passed without deployment; Task 316 is complete: private authorized Working/Live Accounts service, verifier-only signing, real PostgreSQL/workerd/native proof and the 27-task/1,791-test deterministic gate passed without deployment; Task 317 is complete: strict session-only Accounts BFF, canonical browser API, composed PostgreSQL proof and the 27-task/1,800-test deterministic gate passed without deployment; Task 318 is complete: browser-only first-user credentials/reset, honest unknown outcomes, scoped lifetime/privacy, real PostgreSQL composition, local Chromium and the 27-task/1,811-test deterministic gate passed without deployment; Task 309 is complete: zero-reference guarded authenticated App v1 artifact/catalog cutover, local/development migration, native exact-SHA bootstrap and the 27-task/1,811-test deterministic gate passed; no deployment. [Task 319](319-app-cold-start-acceptance-blocker.md) proved the retained App cache and identified the inner readiness budget mismatch. The human authorized another 30 seconds of runtime headroom and one-CPU compute. Task 310 is correcting the App/platform cookie namespace collision and rerunning full hosted acceptance before the late Task 37 API audit.
4. [x] [`276-app-starter-guidance.md`](276-app-starter-guidance.md) — **complete**; concise App README and 42-line AGENTS.md document the actual stack, design freedom, source boundaries, runtime assumptions, absent application-user auth and `pnpm check`. App verification passed; no catalog promotion or deployment. Next execute Task 283 under the optional-database plan before the late Task 37 API audit.
5. [x] [`277-app-template-catalog-cutover.md`](277-app-template-catalog-cutover.md) — **complete**; immutable App v1 is the default public `app` key, historical starter v1/v2 are retained exactly, additive development/local migration preserves existing selections, and the 27-task/1,677-test deterministic gate plus fresh public Working/checkpoint/Live Notes/D1/HMR acceptance and owned cleanup passed. Parent 272 is complete; Tasks 285/312 and parent 279 are complete: hosted optional database/App acceptance, exact cold checkpoint recovery and owned cleanup passed. Tasks 303–306 are complete; Task 307 was reset/superseded, Task 308 cancelled; Task 314 is complete: signed internal App first-user create/status, real D1 fencing/replay/recovery, standalone Chromium and the 27-task/1,766-test deterministic gate passed without deployment; Task 315 is complete: signed first-user password recovery, D1 version/writer admission, preserved-session and unknown-outcome proof, fresh standalone App check and the 27-task/1,771-test deterministic gate passed without deployment; Task 316 is complete: private authorized Working/Live Accounts service, verifier-only signing, real PostgreSQL/workerd/native proof and the 27-task/1,791-test deterministic gate passed without deployment; Task 317 is complete: strict session-only Accounts BFF, canonical browser API, composed PostgreSQL proof and the 27-task/1,800-test deterministic gate passed without deployment; Task 318 is complete: browser-only first-user credentials/reset, honest unknown outcomes, scoped lifetime/privacy, real PostgreSQL composition, local Chromium and the 27-task/1,811-test deterministic gate passed without deployment; Task 309 is complete: zero-reference guarded authenticated App v1 artifact/catalog cutover, local/development migration, native exact-SHA bootstrap and the 27-task/1,811-test deterministic gate passed; no deployment. [Task 319](319-app-cold-start-acceptance-blocker.md) proved the retained App cache and identified the inner readiness budget mismatch. The human authorized another 30 seconds of runtime headroom and one-CPU compute. Task 310 is correcting the App/platform cookie namespace collision and rerunning full hosted acceptance before the late Task 37 API audit. Historical native timeout evidence and measured command/navigation corrections remain in the task.

Authentication follow-up:

- [`278-app-authentication-recipe.md`](278-app-authentication-recipe.md) is now a **beta P0 parent plan**. App v1 may be mutated in place only under its explicit zero-Project-reference precondition; executable auth work is Tasks 303–310 below.

Required order:

```text
269
→ 273
→ 274
→ 275
→ 276
→ 277
→ optional database
→ App authentication
→ starter expansion
→ dashboard-only Project creation
→ Task 37 late API audit
→ Sentry
```

## Optional application database — complete

Parent: [`279-optional-application-database-plan.md`](279-optional-application-database-plan.md) — **complete**; children 280–285 and prerequisite 312 passed. Tasks 303–306 are complete; Task 307 was reset/superseded, Task 308 cancelled; Tasks 314–318 are complete; Task 309 is complete: guarded authenticated App v1 artifact/catalog cutover, local/development migration, native bootstrap and the 27-task/1,811-test gate passed; Task 319 cache/readiness correction passed startup; the human-authorized timeout/CPU change and Task 310 cookie correction await final hosted acceptance.

Database is no longer treated as an inevitable generated-application resource. The target model separates Project permission from exact source/checkpoint use: enabling database is a durable Project capability, while only checkpoints whose source actually configures the canonical DB binding carry a development DB snapshot and trigger production D1/migrations.

1. [x] [`280-project-database-capability-state.md`](280-project-database-capability-state.md) — **complete**; additive capability migration preserves historical Projects and retained template defaults, admission copies immutable defaults once, and Project resources/context expose capability truth. The 27-task/1,679-test deterministic gate and 15 AX scenarios passed; no deployment or development reset.
2. [x] [`281-optional-development-database.md`](281-optional-development-database.md) — **complete**; verified source-only checkpoints, capability/source admission, automatic retirement and physical recovery passed real PostgreSQL/native proof, 16 AX scenarios and the 27-task/1,692-test deterministic gate. No deployment or shared database reset; earlier filesystem assertion failures remain recorded.
3. [x] [`282-optional-production-database.md`](282-optional-production-database.md) — **complete**; exact checkpoint applicability, zero-attempt durable database/migrate skips, optional publication bindings and retained D1 reuse passed the 27-task/1,703-test deterministic gate, 8 native build tests, real WfP provider proof and 16 AX scenarios. No shared deployment or database reset; first-failure evidence is preserved in the task.
4. [x] [`283-project-database-enable-api.md`](283-project-database-enable-api.md) — **complete**; one idempotent PostgreSQL-only REST/MCP enable operation, authorization/archive races, modern/legacy content-only recovery and no-provider/source proof passed the 27-task/1,707-test deterministic gate and 16 AX scenarios. No deployment or shared database reset.
5. [x] [`284-project-settings-database.md`](284-project-settings-database.md) — **complete**; narrow scoped Database setting, exact BFF enable mapping and inspection-first recovery passed the 27-task/1,719-test deterministic gate and focused real local Chromium/Platform/PostgreSQL proof with owned cleanup; no deployment. Earlier broad-smoke Account focus failures remain recorded.
6. [x] [`285-optional-database-acceptance.md`](285-optional-database-acceptance.md) — **complete**; full real hosted lifecycle and fresh App regression passed with verified cleanup, including physical source/SQL recovery, five optional lifecycle releases, Settings Off/On and retained production D1. Final deterministic gate: 27 tasks / 1,731 tests. Development additive migrations/publication preserved existing selections without reset; prior failures remain recorded.
7. [x] [`312-checkpoint-recovery-after-idle-retirement.md`](312-checkpoint-recovery-after-idle-retirement.md) — **complete**; absent-marker/absent-checkout manual checkpoint selects exact current source/SQL truth under the existing Project lease. Warm edits and fail-closed state preserved; 39 workspace, 67 PostgreSQL, 21 adapter and 2 native tests passed, then published development and unchanged hosted acceptance passed. No timeout/retry changes or production publication.

Required order:

```text
280 → 281 → 282 → 283 → 284 → 285 acceptance → 312 → final 285 acceptance
(all optional-database tasks complete; Tasks 303–306 and 314–318/309 complete; next unfinished product acceptance is Task 310 after prioritized testing work)
```

## App v1 authentication — next beta P0 before additional starters

Parent: [`278-app-authentication-recipe.md`](278-app-authentication-recipe.md) — **beta parent plan; do not assign directly**.

The unused App v1 was mutated in place under a proven zero-reference guard to ship the completed Better Auth email/password baseline. App Accounts are required/included; public signup is closed by default in source; the human dashboard owns first-user creation/reset; agents never receive passwords or setup codes.

1. [x] [`303-app-accounts-capability-secret-derivation.md`](303-app-accounts-capability-secret-derivation.md) — **complete**; additive Accounts metadata/copy, Platform-only root projection and exact Working/Live HKDF vectors passed real PostgreSQL/workerd and the 27-task deterministic gate. No deployment or runtime injection.
2. [x] [`304-working-app-auth-runtime.md`](304-working-app-auth-runtime.md) — **complete by human acceptance**; managed Working auth inputs and narrow Vite/workerd binding projection passed the 27-task/1,739-test deterministic gate and focused native proof. Full native failure/interruption evidence and Docker restart context remain recorded; aggregate gate waived by human direction on 2026-10-07.
3. [x] [`305-live-app-auth-runtime.md`](305-live-app-auth-runtime.md) — **complete**; Project-owned Live `secret_text` key and exact public origin, build isolation, the 27-task/1,743-test deterministic gate and disposable real WfP key-continuity/non-readable-settings proof passed with verified cleanup. No shared deployment or App source change.
4. [x] [`306-app-v1-better-auth-source.md`](306-app-v1-better-auth-source.md) — **complete**; pinned Better Auth login/session/logout, source-owned closed signup, user-owned Notes, safe non-logging error boundaries, fresh standalone App check/Chromium and the 27-task/1,752-test deterministic gate passed. No deployment or catalog cutover.
5. [`313-dashboard-managed-app-accounts-plan.md`](313-dashboard-managed-app-accounts-plan.md) — **new parent**, human-only dashboard credentials, no code execution assigned to parent.
6. [x] [`314-app-first-user-internal-provisioning.md`](314-app-first-user-internal-provisioning.md) — **complete**; verifier-only signed internal App create/status, D1 replay/stale-owner fencing and partial-write recovery, final standalone Chromium and the 27-task/1,766-test deterministic gate passed; no deployment.
7. [x] [`315-app-first-user-password-recovery.md`](315-app-first-user-password-recovery.md) — **complete**; signed versioned first-user recovery through Better Auth, real D1 concurrency/unknown-outcome and preserved-session proof, fresh standalone App check and 27-task/1,771-test deterministic gate passed; no deployment.
8. [x] [`316-platform-app-account-provisioning.md`](316-platform-app-account-provisioning.md) — **complete**; private authorized Working/Live facade, public-only verifier projection, exact-target/no-replay and passive status proof passed real PostgreSQL/workerd/native tests and the 27-task/1,791-test deterministic gate; no deployment.
9. [x] [`317-dashboard-app-account-api.md`](317-dashboard-app-account-api.md) — **complete**; exact session-only BFF/contract/API seam, safe bodyless acknowledgements, inspect-first response loss, composed PostgreSQL proof and the 27-task/1,800-test deterministic gate passed; no deployment.
10. [x] [`318-dashboard-project-accounts-ui.md`](318-dashboard-project-accounts-ui.md) — **complete**; browser Web Crypto, one-time Working/Live credential creation/reset, honest unknown outcomes, scoped teardown/privacy, local Chromium and the 27-task/1,811-test deterministic gate passed; no deployment. Task 309 is complete: guarded authenticated App v1 artifact/catalog cutover, local/development migration, native bootstrap and the 27-task/1,811-test gate passed; Task 319 cache/readiness correction passed startup; the human-authorized timeout/CPU change and Task 310 cookie correction await final hosted acceptance.
11. [x] [`309-app-v1-auth-artifact-cutover.md`](309-app-v1-auth-artifact-cutover.md) — **complete**; real local/development zero references, exact authenticated 68-file retained App v1, additive guarded catalog migration, native bootstrap/rematerialization and the 27-task/1,811-test deterministic gate passed; no deployment.
12. [`310-app-authentication-acceptance.md`](310-app-authentication-acceptance.md) — **in progress**; corrected full hosted account/recovery/Live acceptance running after Task 319; prior failures and verified cleanup retained.
13. [`319-app-cold-start-acceptance-blocker.md`](319-app-cold-start-acceptance-blocker.md) — **in progress**; retained App cache/native/hosted startup proved; +30-second runtime headroom and 1-CPU compute authorized, resulting in a 210-second operation default. Full corrected Task 310 acceptance pending.

Required order:

```text
285
→ 303 → 304 → 305 → 306 → 314 → 315 → 316 → 317 → 318 → 309 → 319 → rerun 310
→ 311
→ starter-family expansion
```

## Basic, Website, and Game starter expansion

Parent: [`286-starter-family-expansion-plan.md`](286-starter-family-expansion-plan.md) — **parent plan; do not assign directly**.

After optional DB, authenticated App v1 Tasks 303–310, and Task 311's database-capability recipe standard are proven, add three explicit starter types while keeping `app` the default:

```text
basic    React/Vite/Hono, low ceremony, no DB
website  Astro static-first/SEO-first, no DB
game     Phaser 4 2D browser game, no DB
```

0. [`311-database-capability-recipe-standard.md`](311-database-capability-recipe-standard.md) — define the exact generated `docs/database.md` contract, lightweight AGENTS database guidance, README cross-link rule and MCP next-action wording so agents add persistence without source injection or reinventing D1/Drizzle boilerplate.
1. [`287-basic-starter-source.md`](287-basic-starter-source.md) — lightweight React SPA + stateless Hono seam; no D1/Drizzle or App-scale TanStack stack; ships the Task-311 Basic DB recipe without enabling DB by default.
2. [`288-basic-template-catalog-acceptance.md`](288-basic-template-catalog-acceptance.md) — immutable `basic` v1 and real source-only Working/Live/no-D1 acceptance.
3. [`289-astro-production-build-profile.md`](289-astro-production-build-profile.md) — add one explicit trusted Astro+Cloudflare production build profile without allowing arbitrary build commands.
4. [`290-public-site-origin-build-coordinate.md`](290-public-site-origin-build-coordinate.md) — provide provenance-bound `VIBEEASY_PUBLIC_URL` to production builds for canonical SEO metadata.
5. [`291-website-starter-source.md`](291-website-starter-source.md) — Astro 6 static-first site with SEO/canonical/social/sitemap/robots/image foundations and on-demand health seam; no DB/React baseline; ships the Task-311 Astro-specific DB recipe.
6. [`292-website-template-catalog-acceptance.md`](292-website-template-catalog-acceptance.md) — immutable `website` v1 with real Working/Live SEO and no-D1 proof.
7. [`293-game-starter-source.md`](293-game-starter-source.md) — Phaser 4 + Vite/Hono 2D starter with Arcade Physics, responsive canvas, keyboard/touch, lifecycle/HMR safety and no DB; ships the Task-311 Game/Hono DB recipe.
8. [`294-game-template-catalog-acceptance.md`](294-game-template-catalog-acceptance.md) — immutable `game` v1 with real desktop/mobile gameplay, HMR, source-only recovery, Live and no-D1 proof.

Deferred/non-blocking:

- [`295-game-multiplayer-rooms.md`](295-game-multiplayer-rooms.md) — post-v1 authoritative Durable Object/WebSocket rooms; P2P/WebRTC is not the Game v1 default.

Required order:

```text
285
→ 303 → 304 → 305 → 306 → 314 → 315 → 316 → 317 → 318 → 309 → 319 → rerun 310
→ 311
→ optional Accounts decision: 320 (if approved) → 321
→ 287 → 288
→ 289 → 290 → 291 → 292
→ 293 → 294
→ dashboard-only Project creation Tasks 297–302
→ Task 37 late API audit
→ Sentry
```

## Dashboard-only Project creation — after starter expansion, before late API audit

Parent: [`296-dashboard-project-creation-plan.md`](296-dashboard-project-creation-plan.md) — **parent plan; do not assign directly**.

Once App/Basic/Website/Game and optional capabilities exist, move top-level Project creation entirely to the authenticated dashboard. Humans choose the starter and initial real capabilities; agents develop existing Projects and may enable supported capabilities later.

1. [`297-project-creation-catalog-policy.md`](297-project-creation-catalog-policy.md) — server-owned selectable-template catalog, create-enabled policy and database required/default metadata; historical `starter` remains resolvable but is not selectable.
2. [`298-dashboard-project-creation-api.md`](298-dashboard-project-creation-api.md) — control-panel session-only atomic Project creation path; starter + initial DB selection commit together with no runtime/provider side effects.
3. [`299-dashboard-new-project-flow.md`](299-dashboard-new-project-flow.md) — compact `/projects/new` flow: starter → name/optional idea → capabilities/summary; App shows Database + Accounts included with public signup closed by default, while Game Multiplayer remains a disabled Coming later roadmap hint.
4. [`300-project-creation-handoff.md`](300-project-creation-handoff.md) — success-state assistant handoff prompt, New Project entry points and Guide rewrite to dashboard-first creation.
5. [`301-remove-agent-project-creation.md`](301-remove-agent-project-creation.md) — remove `projects.create` from MCP/manifest/general bearer REST, rewrite MCP instructions/docs and remeasure tool context; agents continue to manage existing Projects and capabilities.
6. [`302-dashboard-project-creation-acceptance.md`](302-dashboard-project-creation-acceptance.md) — integrated browser/MCP/AX proof across all four starters, atomic capabilities, response-loss recovery, dashboard-only creation and agent continuation.

Required order:

```text
294
→ 297 → 298 → 299 → 300 → 301 → 302
→ Task 37 late API audit
→ Sentry
```

## Phase M — Sentry observability and beta release proof

Parent: [`16-sentry-and-otel-export.md`](16-sentry-and-otel-export.md) — do not assign directly.

The previous generic maintenance/reconciliation Phase L (Tasks 34, 104–109) was cancelled by human direction on 2026-10-06. Current resource lifecycles remain owned by their existing domains; do not recreate a generic janitor/reconciler without a new measured need.

Task 110's Cloudflare→Sentry OTLP export plan is also cancelled for beta. Cloudflare native Workers Logs/traces remain the existing server diagnostic layer.

Execute after Task 302 and after Task 37's release-blocking findings are closed:

1. [`111-sentry-defect-capture-and-source-maps.md`](111-sentry-defect-capture-and-source-maps.md) — Auth + Platform Sentry defects, separate DSNs/projects, exact release source maps, strict privacy and tooling-only upload credentials.
2. [`112-control-panel-observability-and-privacy.md`](112-control-panel-observability-and-privacy.md) — control-panel React/browser Sentry through the existing reporting seam, exact Vite source maps, public browser DSN and strict auth/form/preview privacy.
3. [`113-beta-observability-alerts-and-runbook.md`](113-beta-observability-alerts-and-runbook.md) — minimal Sentry new-issue/regression alerts plus concise operator runbook; email is sufficient, no Slack/PagerDuty/custom metrics/APM.

Required order:

```text
302
→ Task 37 late API audit
→ 111
→ 112
→ 113
→ close Task 16
```

## Post-Sentry runtime investigation

1. [`260-python-development-sandbox-investigation.md`](260-python-development-sandbox-investigation.md) — evidence-only investigation into Python in the development Sandbox; measure image/startup cost and real agent value before any Dockerfile change.

Task 35 remains the separate final closed-beta acceptance specification after its other release prerequisites are satisfied. It is not another observability implementation phase.

## Launch assistant installation gate

Parent: [164 — Launch assistant integrations and installation](164-launch-assistant-integrations-and-installation.md). ChatGPT, Gemini and Claude are all required at launch. Replace avoidable manual developer setup with verified host-native distribution; retain honest host eligibility and consent requirements.

1. [ ] [165 — ChatGPT installable plugin package](165-chatgpt-installable-plugin-package.md).
2. [ ] [166 — Claude launch installation](166-claude-launch-installation.md).
3. [ ] [167 — Gemini launch installation](167-gemini-launch-installation.md).
4. [ ] [168 — Launch assistant onboarding](168-launch-assistant-onboarding.md), after verified host installation paths exist.

Completed Tasks 157–158 remain closed. Preparation/submission is not publication or observed interoperability. Task 164 stays pending until all three production installation/development journeys pass; reuse Task 35 for broader acceptance. This launch requirement does not interrupt unrelated in-flight development work.

## Proposed optional authentication capability and recipe

[319 — Optional Authentication Recipe Plan](319-optional-authentication-recipe-plan.md) — a parent, not executable. It complements [311](311-database-capability-recipe-standard.md) without modifying the completed App auth baseline.

1. [320 — Project Accounts Enablement](320-project-accounts-enable-api.md) — **BLOCKED on explicit human approval** to expand the original App-only Accounts policy; proposed provider-free, idempotent opt-in after database enablement.
2. [321 — Authentication Recipe Standard](321-authentication-capability-recipe-standard.md) — documentation/executable authoring task after Task 311, framework-specific `docs/auth.md`, exact App signed first-user protocol, no auth packages by default.
3. [322 — Optional Starter Authentication Acceptance](322-optional-starter-authentication-acceptance.md) — conditional after Basic/Website/Game catalog tasks 287–294 and approved Task 320. Real Working/Live proof; not a bundled implementation.

If Task 320 is declined, Basic/Website/Game remain without Accounts and agent messaging must recommend the existing App starter; no unimplemented MCP tool may be advertised. Preserve current Task 310 → 311 execution before revisiting the scope gate.
