# VibeEasy Remaining Work

This is the authoritative execution order. Take **one executable task at a time**, following numbered sections and rows from top to bottom; parent plans are indexes. Read [AGENTS.md](../AGENTS.md), the [documentation contract](../docs/README.md), [task-authoring rules](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md) and the selected task. Preserve already-admitted work and owned cleanup. Historical next-task pointers do not override this index.

**Next: [527](527-retirement-reconciliation-cause-preservation.md) → [528](528-auth-session-origin-diagnostics.md) → resume [470](470-remaining-error-visibility-acceptance.md).** The two local corrections must pass before 470 resumes final-candidate and hosted acceptance.

**Current admission — 2026-10-15:** The human lifted the prior stop before 470's development deployment/cloud verification. Its local audit then reproduced the two defects below; 470 remains blocked on their fixes and required acceptance. This does not resume suspended 513 or waive 434's named-host proof.

## 1. Diagnostic corrections and acceptance

[449](449-remaining-error-visibility-plan.md) owns the coverage inventory and completed local 450–469 handoffs; [441](441-actionable-error-diagnostics-plan.md) and [448](448-error-diagnostics-hosted-acceptance.md) retain earlier evidence and scoped deferrals. 470 owns fresh matched hosted proof. The corrections below close distinct uncovered boundaries, without reopening completed receiver, scheduling or OAuth work.

| Task | Outcome |
| --- | --- |
| [527](527-retirement-reconciliation-cause-preservation.md) | Preserve caller-side retirement and receipt-inspection failures |
| [528](528-auth-session-origin-diagnostics.md) | Retain Auth session database origins before library reduction |
| [470](470-remaining-error-visibility-acceptance.md) | Accept the corrected final candidate locally and at hosted boundaries |

## 2. Backend foundations — after 470

[514](514-backend-simplification-plan.md) owns the researched target design, complete Project archival removal and shared mechanics. 470 remains the required acceptance gate before these foundations. Existing Projects and data remain when archival is removed; future proper deletion is out of scope. These foundations and the runtime/source redesign ship together at 489, with no intermediate compatibility deployment.

| Task | Outcome |
| --- | --- |
| [515](515-remove-project-archival-interfaces.md) | Remove archive/reopen tools, REST contracts and UI |
| [516](516-remove-project-archival-state.md) | Remove archival state/guards while preserving Projects |
| [526](526-native-command-ownership-proof.md) | Prove native ownership, descendant settlement and recovery |
| [519](519-owned-postgres-connection-primitive.md) | One supported connected PostgreSQL owner |
| [520](520-auth-owned-database-lifetimes.md) | Adopt explicit connection ownership in Auth |
| [521](521-platform-owned-database-lifetimes.md) | Adopt explicit connection ownership in Platform |
| [522](522-retire-custom-postgres-client.md) | Delete custom driver subclass and remaining callers |

## 3. Reliable workspaces and durable source — after 522

Parents [493](493-agent-workspace-reliability-plan.md) and [471](471-background-source-autosave-plan.md) share this sequence. Establish one runtime owner and inspectable commands before autosave; then interleave recovery, guidance and resource retirement at their dependencies. R2 stores saved source, checkpoints pin releases, and development DB snapshots are removed completely. All VibeEasy development data may be reset without migration; separate production is excluded. 489 owns one coherent rollout.

| Task | Outcome |
| --- | --- |
| [494](494-native-command-receipts.md) | Record native command lifecycle independently of application success |
| [495](495-native-command-inspection-and-cancellation.md) | Inspect, wait for and cancel an exact native command |
| [496](496-single-owner-workspace-admission.md) | Replace Project-wide effect fences with runtime-owned mutation admission |
| [497](497-source-only-workspace-preparation.md) | Open and edit source without preparing the application runtime |
| [498](498-independent-workspace-observations.md) | Keep workspace diagnostics usable when optional roles fail |
| [499](499-resumable-workspace-exec.md) | Expose resumable command execution through REST and MCP |
| [500](500-website-development-validation.md) | Make Website validation appropriate for generated Projects |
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
| [501](501-source-preserving-workspace-recovery.md) | Source-preserving recovery without manual lock repair |
| [482](482-deployment-build-from-saved-source-revision.md) | Remote-revision build/migration inputs |
| [483](483-checkpoint-flush-and-pin-source-revision.md) | Checkpoint flush/pin and release intent |
| [484](484-saved-source-revision-download.md) | Saved-source ZIP without compute |
| [485](485-source-save-status-and-agent-contracts.md) | Shared source-save state and agent guidance |
| [502](502-simple-agent-development-guidance.md) | Concise agent workflow; no guidance admission receipts |
| [486](486-dashboard-source-save-visibility.md) | Dashboard saved/pending/failure visibility |
| [487](487-source-flush-before-idle-retirement.md) | Source flush before idle retirement/compute replacement |
| [488](488-source-revision-retention-and-cleanup.md) | Bounded safe retention and cleanup |
| [491](491-remove-development-db-snapshot-capability.md) | Remove DB snapshot code/schema/config and obsolete docs |
| [503](503-retired-workspace-coordination-removal.md) | Retire old coordination/maintenance resources and instructions |
| [492](492-development-db-snapshot-resource-retirement.md) | Clean development reset and snapshot resource removal |
| [489](489-source-autosave-clean-development-cutover.md) | Clean development cutover and old-code removal |
| [490](490-source-autosave-hosted-acceptance.md) | Fresh durability and exact-source release acceptance |
| [504](504-workspace-reliability-hosted-acceptance.md) | Continued development after execution/runtime failures |

## 4. Shared backend simplification — after 504

Reuse accepted diagnostics and source/runtime ownership. Keep domain authorization, privacy, retry and external-effect policy at their existing owners; share only equivalent mechanics. 525 must accept this final candidate before performance work measures it.

| Task | Outcome |
| --- | --- |
| [517](517-shared-backend-diagnostic-primitives.md) | Share redaction/cause mechanics without merging sink policies |
| [518](518-bounded-backend-response-reading.md) | Share bounded response reading with explicit adapter policies |
| [523](523-deployment-phase-state-ownership.md) | Short SQL phases and one deployment eligibility policy |
| [524](524-project-resource-ownership-inventory.md) | Read-only resource/reference inventory for future deletion |
| [525](525-backend-simplification-acceptance.md) | Final integrated backend acceptance |

## 5. Local/deterministic test performance — after 525

Parent [323](323-test-performance-without-coverage-loss-plan.md) owns the current-source review, preservation ledger and sequencing. Start with 324; execute 325–336 in numbered order subject to their technical dependencies; 337 owns final local acceptance. Preserve all current assertions, real boundaries, failure detection and complete fresh validation. Unsafe or unhelpful cache/concurrency/consolidation candidates may remain unchanged with evidence.

| Task | Outcome |
| --- | --- |
| [324](324-test-performance-baseline-and-proof-inventory.md) | Measure the accepted post 525 baseline and inventory current proof owners. |
| [325](325-reuse-immutable-workflow-test-bundles.md) | Reuse immutable Workflow fixture bundles; keep mutable state fresh. |
| [326](326-single-execution-ax-baseline-results.md) | Reuse real AX baseline results while preserving detailed and fault/state assertions. |
| [327](327-static-checker-positive-fixture-isolation.md) | Use controlled positive checker fixtures; retain one real-checkout scan per gate. |
| [328](328-mcp-instruction-and-discovery-test-consolidation.md) | Consolidate instruction/discovery setup while retaining the full guidance and wire proof. |
| [329](329-workflow-recovery-proof-consolidation.md) | Merge only proven-equivalent Workflow recovery journeys. |
| [330](330-independently-selectable-project-integration-tests.md) | Make Project integration cases independently selectable. |
| [331](331-focused-test-graph-and-complete-gate.md) | Keep focused test selection narrow and the complete gate complete. |
| [332](332-content-correct-local-validation-cache.md) | Allow only audited, content-correct local caching with verified fresh execution. |
| [333](333-notes-authenticated-fixture-cost-reduction.md) | Reduce current App-owned signup/session fixture cost without an auth bypass. |
| [334](334-bounded-wrangler-d1-fixture-invocations.md) | Batch useful retained D1 fixtures or document why no change is needed. |
| [335](335-postgres-migration-proof-query-consolidation.md) | Consolidate migration-proof queries; preserve current catalog and retired-Starter absence. |
| [336](336-measured-validation-concurrency-policy.md) | Measure one safe concurrency candidate or retain current policy. |
| [337](337-test-performance-and-coverage-preservation-acceptance.md) | Accept preserved coverage/isolation and measured performance; then resume 434. |

## 6. Native browser acceptance — resume after 337

[428](428-container-browser-verification-plan.md) retains native tooling/image/auth implementation evidence. [505](505-hosted-preview-removal-plan.md) supersedes the human-preview portion of 435/434; completed evidence is not retroactively changed.

| Task | Outcome |
| --- | --- |
| [434](434-container-browser-hosted-acceptance.md) | Finish remaining native browser/App/Basic and named-host image acceptance. Preserve failed evidence and the recorded human deferral of its assistant-host check. |

Hosted-preview code is removed by 506–512 and 513 retired the exact development preview resources; its retained-product acceptance remains suspended. Agents verify locally through optional container Playwright/Chromium; humans review confirmed Live releases. A run shared with 513/470/490/504 is usable only for an identical candidate and exact assertion; none substitutes for 434's separate host evidence. Do not restart admitted operations or repeat settled cleanup because the queue moved.

## 7. Cloud E2E performance — immediately after 434

Parent [338](338-cloud-e2e-performance-plan.md) owns this track; its technical proof is independent of 323. Start 339 when 434 is accepted; execute 341–344 in order, then 345. Local performance acceptance 337 does not satisfy the separate hosted proof in 345.

| Task | Outcome |
| --- | --- |
| [339](339-cloud-e2e-baseline-and-proof-inventory.md) | Inventory the cloud suite after 434, including native verification, retired-preview absence and confirmed Live review. |
| [341](341-cloud-oauth-fixture-ownership.md) | Own and reuse the world-scoped OAuth/PostgreSQL fixture safely. |
| [342](342-cloud-browser-process-ownership.md) | Evaluate shared Chromium ownership for surviving consumers; preserve isolated sessions/contexts. |
| [343](343-cloud-diagnostic-cancellation-and-settlement.md) | Settle diagnostics and timers before dependent cleanup. |
| [344](344-cloud-focused-selection-and-complete-suite.md) | Make focused selection truthful while retaining a complete suite. |
| [345](345-cloud-e2e-performance-and-coverage-acceptance.md) | Accept complete fresh real-cloud coverage, measurements and cleanup; then return to this queue. |

## Suspended, deferred and independent work

These are retained, **not automatically admitted by reaching the end of the sequence above**. Read each task's current prerequisites and any human hold before starting.

| Work | Current disposition |
| --- | --- |
| [513 — preview-removal acceptance](513-preview-removal-development-acceptance.md#suspended-handoff--2026-10-14) | Human-suspended. Code/publication and exact resource retirement settled; retained App acceptance failed and remains incomplete. Explicit resume required; [505](505-hosted-preview-removal-plan.md) remains incomplete. |
| [37 — API ergonomics audit](37-agent-first-api-ergonomics.md) | Human-deferred; do not silently resume. |
| [260 — Python Sandbox investigation](260-python-development-sandbox-investigation.md) | Later, evidence only; no runtime replacement authorized. |
| [295 — multiplayer rooms](295-game-multiplayer-rooms.md) | Optional and non-blocking. |
| [35 — closed-beta product acceptance](35-closed-beta-product-golden-e2e.md) | Separate release specification and original prerequisites; [closed-beta contract](CLOSED_BETA.md) still applies with recorded supersessions. |
| [164 — assistant installation plan](164-launch-assistant-integrations-and-installation.md); [165 — ChatGPT](165-chatgpt-installable-plugin-package.md); [166 — Claude](166-claude-launch-installation.md); [168 — onboarding](168-launch-assistant-onboarding.md) | Independent host prerequisites; revalidate plans against [427's current support scope](427-supported-assistants-connect-guidance.md) before execution/publication. |
| [184 — reference OAuth host acceptance](184-reference-mcp-oauth-host-acceptance.md) | Retains its tagged-release prerequisite; inspect current upstream status when resumed. |
| [Pre-415 Project-state cleanup](428-pre415-project-state-resolution.md) | Retained private DO-state cleanup remains unresolved; preserve exact operator ownership/receipts. No unrelated Project cleanup or automatic retry. |

## Queue maintenance and history

Keep this index short: one row per active executable, parent links for scope, and only material blockers. Put suspended/deferred work in the separate section above. Section order and row order are the sequence; do not maintain a second full arrow list. On completion, retain evidence in the task file and remove its active queue row; update the next pointer. Do not append another competing priority/history block or copy test totals into this index.

Task 340's preview-only optimization is canceled by 505; no executable preservation work remains there. Guidance receipt-gate proposals 417–421 are removed; their useful workflow requirements now belong to 502. Unrelated completed, cancelled and superseded tasks are unchanged. For the source/snapshot redesign, 491/489 explicitly delete obsolete feature docs and task/history files and repair links; no legacy archive is required. Tasks 424–426 remain superseded by 428/434; generic maintenance 34/104–109 and OTLP 110 remain cancelled. Historical waivers and failed/unrun proof are not converted to passes.

[Earlier queue snapshot](queue-record-before-2026-10-14-cleanup.md) preserves prior summaries, exact evidence and history links. Individual task files remain the detailed records; historical “next” pointers are not executable instructions.
