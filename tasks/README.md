# VibeEasy Remaining Work

This is the authoritative execution order. Take **one executable task at a time**; parent plans are indexes. Read [AGENTS.md](../AGENTS.md), the [documentation contract](../docs/README.md), [task-authoring rules](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md) and the selected task. Preserve already-admitted work and owned cleanup.

**Next: [450](450-diagnostic-correlation-through-sink-failure.md).** The initial [448 acceptance](448-error-diagnostics-hosted-acceptance.md) closed during this review, with its explicit host deferral preserved. [449](449-remaining-error-visibility-plan.md) owns the researched follow-ups and [470](470-remaining-error-visibility-acceptance.md) owns fresh acceptance of the expanded scope.

**Order:** **450–469 → 470** → **472–488 → 491–492 → 489 → 490** → **324–337** → resume 434 → **339–345** → 418–421. Source autosave follows 470 by human direction. Completed 448 is retained; 470 validates diagnostics and 490 validates the source redesign. Older next-task pointers do not override this index.

## 1. Remaining error visibility — next

[441](441-actionable-error-diagnostics-plan.md) retains the initial implementation record. [449](449-remaining-error-visibility-plan.md) contains the full source audit, official/pinned research and flow coverage. Use existing diagnostics; only 454 redesigns maintenance scheduling. Execute one child at a time in numbered order.

| Task | Outcome |
| --- | --- |
| [450](450-diagnostic-correlation-through-sink-failure.md) | Correlation survives sink failure |
| [451](451-lease-settlement-cause-preservation.md) | Lease and settlement causes |
| [452](452-checkpoint-recovery-cause-preservation.md) | Checkpoint and recovery causes |
| [453](453-workspace-preview-observation-diagnostics.md) | Workspace/preview observation |
| [454](454-maintenance-failure-scheduling.md) | Maintenance scheduling |
| [455](455-native-build-failure-diagnostics.md) | Native build evidence |
| [456](456-migration-runner-cause-preservation.md) | Migration process/RPC causes |
| [457](457-cloudflare-api-failure-evidence.md) | Cloudflare HTTP evidence |
| [458](458-candidate-health-failure-diagnostics.md) | Candidate-health reasons |
| [459](459-deployment-reconciliation-capture-ownership.md) | Deployment reconciliation capture |
| [460](460-auth-infrastructure-failure-diagnostics.md) | Auth infrastructure failures |
| [461](461-request-database-cleanup-cause-preservation.md) | Request DB cleanup precedence |
| [462](462-source-archive-stream-failure-diagnostics.md) | Source archive stream failures |
| [463](463-owned-public-error-explanations.md) | Owned REST/MCP explanations |
| [464](464-dashboard-bff-failure-diagnostics.md) | Dashboard BFF failures |
| [465](465-dashboard-api-error-reporting.md) | Dashboard API/Query reporting |
| [466](466-source-conversion-worker-diagnostics.md) | Browser conversion Worker |
| [467](467-production-dispatch-failure-diagnostics.md) | Production Dispatch failures |
| [468](468-semantic-tool-failure-diagnostics.md) | Semantic tool failures |
| [469](469-oauth-provider-failure-diagnostics.md) | OAuth provider failures |
| [470](470-remaining-error-visibility-acceptance.md) | Fresh integrated acceptance |

## 2. Durable background source saves — immediately after 470

Parent [471](471-background-source-autosave-plan.md) owns the researched source-only redesign: Cloudflare containers remain disposable, R2 holds saved file revisions, checkpoint flushes/pins source for deployment, and development DB snapshots are not required. Execute **472–488 → 491–492 → 489 → 490**. Remove DB snapshots completely, including legacy code/docs/resources; all VibeEasy development data may be wiped/recreated. No compatibility or data migration is required.

| Task | Outcome |
| --- | --- |
| [472](472-source-revision-format-and-policy.md) | Source manifest and inclusion policy |
| [473](473-native-source-capture.md) | Bounded native source capture |
| [474](474-r2-source-revision-store.md) | Immutable R2 files/manifests |
| [475](475-source-revision-publication-ledger.md) | Fenced revision publication |
| [476](476-background-source-save-service.md) | One background save attempt |
| [477](477-durable-source-autosave-scheduling.md) | Durable coalescing and retry policy |
| [478](478-source-mutation-and-command-autosave.md) | Edit/command/background writer coverage |
| [479](479-production-database-applicability-without-dev-snapshot.md) | Production DB applicability without snapshots |
| [480](480-disposable-development-database-recovery.md) | Disposable development database |
| [481](481-workspace-recovery-from-latest-source-save.md) | Latest saved-source recovery |
| [482](482-deployment-build-from-saved-source-revision.md) | Remote-revision build/migration inputs |
| [483](483-checkpoint-flush-and-pin-source-revision.md) | Checkpoint flush/pin and release intent |
| [484](484-saved-source-revision-download.md) | Saved-source ZIP without compute |
| [485](485-source-save-status-and-agent-contracts.md) | Shared source-save state and agent guidance |
| [486](486-dashboard-source-save-visibility.md) | Dashboard saved/pending/failure visibility |
| [487](487-source-flush-before-idle-retirement.md) | Source flush before retirement/archive |
| [488](488-source-revision-retention-and-cleanup.md) | Bounded safe retention and cleanup |
| [491](491-remove-development-db-snapshot-capability.md) | Remove DB snapshot code/schema/config and obsolete docs |
| [492](492-development-db-snapshot-resource-retirement.md) | Clean development reset and snapshot resource removal |
| [489](489-source-autosave-clean-development-cutover.md) | Clean development cutover and old-code removal |
| [490](490-source-autosave-hosted-acceptance.md) | Fresh durability and exact-source release acceptance |

## 3. Local/deterministic test performance — after 490

Parent [323](323-test-performance-without-coverage-loss-plan.md) owns the current-source review, preservation ledger and sequencing. Start with 324; execute 325–336 in numbered order subject to their technical dependencies; 337 owns final local acceptance. Preserve all current assertions, real boundaries, failure detection and complete fresh validation. Unsafe or unhelpful cache/concurrency/consolidation candidates may remain unchanged with evidence.

- [ ] [324](324-test-performance-baseline-and-proof-inventory.md) — Measure the accepted post 490 baseline and inventory current proof owners.
- [ ] [325](325-reuse-immutable-workflow-test-bundles.md) — Reuse immutable Workflow fixture bundles; keep mutable state fresh.
- [ ] [326](326-single-execution-ax-baseline-results.md) — Reuse real AX baseline results while preserving detailed and fault/state assertions.
- [ ] [327](327-static-checker-positive-fixture-isolation.md) — Use controlled positive checker fixtures; retain one real-checkout scan per gate.
- [ ] [328](328-mcp-instruction-and-discovery-test-consolidation.md) — Consolidate instruction/discovery setup while retaining the full guidance and wire proof.
- [ ] [329](329-workflow-recovery-proof-consolidation.md) — Merge only proven-equivalent Workflow recovery journeys.
- [ ] [330](330-independently-selectable-project-integration-tests.md) — Make Project integration cases independently selectable.
- [ ] [331](331-focused-test-graph-and-complete-gate.md) — Keep focused test selection narrow and the complete gate complete.
- [ ] [332](332-content-correct-local-validation-cache.md) — Allow only audited, content-correct local caching with verified fresh execution.
- [ ] [333](333-notes-authenticated-fixture-cost-reduction.md) — Reduce current App-owned signup/session fixture cost without an auth bypass.
- [ ] [334](334-bounded-wrangler-d1-fixture-invocations.md) — Batch compatible Wrangler D1 work without losing actual CLI observations.
- [ ] [335](335-postgres-migration-proof-query-consolidation.md) — Consolidate migration-proof queries; preserve current catalog and retired-Starter absence.
- [ ] [336](336-measured-validation-concurrency-policy.md) — Measure one safe concurrency candidate or retain current policy.
- [ ] [337](337-test-performance-and-coverage-preservation-acceptance.md) — Accept preserved coverage/isolation and measured performance; then resume 434.

## 4. Native browser and human preview — resume after 337

Parents [428](428-container-browser-verification-plan.md) and [435](435-human-controlled-preview-plan.md) retain their implementation records. Tasks 429–433/436–440 are implemented; development is deployed, but integrated acceptance is incomplete.

- [ ] [434](434-container-browser-hosted-acceptance.md) — Finish remaining native/browser/Basic and active-only human-preview acceptance. Preserve failed evidence and the recorded human deferral of its assistant-host check.

The preview can start only on an already-active Project workspace after a human click; it cannot create, wake or hydrate a workspace. Agents verify through container Playwright/Chromium. A rollout shared with 470 is allowed only for a matching candidate; neither task's acceptance substitutes for the other. Do not restart admitted operations or repeat settled cleanup because the queue moved.

## 5. Cloud E2E performance — immediately after 434

Parent [338](338-cloud-e2e-performance-plan.md) owns this track; its technical proof is independent of 323. Start 339 when 434 is accepted; execute 340–344 in order, then 345 before agent guidance. Cloud access does not block the earlier local workstream, and 337 does not satisfy 345.

- [ ] [339](339-cloud-e2e-baseline-and-proof-inventory.md) — Inventory the cloud suite after 434, including native verification and active-only human preview.
- [ ] [340](340-cloud-preview-readiness-without-networkidle.md) — Replace incidental network-idle waits with real rendered readiness.
- [ ] [341](341-cloud-oauth-fixture-ownership.md) — Own and reuse the world-scoped OAuth/PostgreSQL fixture safely.
- [ ] [342](342-cloud-browser-process-ownership.md) — Reuse a world-owned Chromium process with isolated sessions/contexts.
- [ ] [343](343-cloud-diagnostic-cancellation-and-settlement.md) — Settle diagnostics and timers before dependent cleanup.
- [ ] [344](344-cloud-focused-selection-and-complete-suite.md) — Make focused selection truthful while retaining a complete suite.
- [ ] [345](345-cloud-e2e-performance-and-coverage-acceptance.md) — Accept complete fresh real-cloud coverage, measurements and cleanup; then start 418.

## 6. Mandatory agent guidance — after 345

Parent [417](417-required-agent-guidance-plan.md) owns the guide, caller/version-bound work context and pre-effect enforcement.

- [ ] [418](418-versioned-agent-guidance-context.md) — Deliver the canonical full guide and verifiable work context.
- [ ] [419](419-required-guidance-agent-admission.md) — Require valid guidance context before protected delegated operations.
- [ ] [420](420-required-guidance-and-product-clarification.md) — Align requirements-first, resumed-conversation and error-recovery guidance.
- [ ] [421](421-required-guidance-hosted-acceptance.md) — Accept enforcement and actual supported-agent behavior; keep hosted limits explicit.

## Deferred work and independent prerequisites

These are retained, **not automatically admitted by reaching the end of the sequence above**. Read each task's current prerequisites and any human hold before starting.

| Work | Current disposition |
| --- | --- |
| [37 — API ergonomics audit](37-agent-first-api-ergonomics.md) | Human-deferred; do not silently resume. |
| [260 — Python Sandbox investigation](260-python-development-sandbox-investigation.md) | Later, evidence only; no runtime replacement authorized. |
| [295 — multiplayer rooms](295-game-multiplayer-rooms.md) | Optional and non-blocking. |
| [35 — closed-beta product acceptance](35-closed-beta-product-golden-e2e.md) | Separate release specification and original prerequisites; [closed-beta contract](CLOSED_BETA.md) still applies with recorded supersessions. |
| [164 — assistant installation plan](164-launch-assistant-integrations-and-installation.md); [165 — ChatGPT](165-chatgpt-installable-plugin-package.md); [166 — Claude](166-claude-launch-installation.md); [168 — onboarding](168-launch-assistant-onboarding.md) | Independent host prerequisites; revalidate plans against [427's current support scope](427-supported-assistants-connect-guidance.md) before execution/publication. |
| [167 — Gemini installation](167-gemini-launch-installation.md) | Held outside the current ChatGPT/Claude official-support scope; not an active launch prerequisite. Retain its historical proposal without restoring Gemini to the dashboard. |
| [184 — reference OAuth host acceptance](184-reference-mcp-oauth-host-acceptance.md) | Retains its tagged-release prerequisite; inspect current upstream status when resumed. |
| [Pre-415 Project-state cleanup](428-pre415-project-state-resolution.md) | Retained private DO-state cleanup remains unresolved; preserve exact operator ownership/receipts. No unrelated Project cleanup or automatic retry. |

## Queue maintenance and history

Keep this index short: one entry per unfinished executable, parent links for scope, and only material blockers. On completion, retain evidence in the task file and remove its active queue row; update the next pointer. Do not append another competing priority/history block or copy test totals into this index.

Unrelated completed, cancelled and superseded tasks are unchanged. For the source/snapshot redesign, 491/489 explicitly delete obsolete feature docs and task/history files and repair links; no legacy archive is required. Tasks 424–426 remain superseded by 428/434; generic maintenance 34/104–109 and OTLP 110 remain cancelled. Historical waivers and failed/unrun proof are not converted to passes.

[Queue snapshot before this cleanup](queue-record-before-2026-10-14-cleanup.md) preserves the removed summaries, exact evidence and prior-history links. Individual task files remain the detailed records; historical “next” pointers are not executable instructions.


