# Task 393 — Migrate Preview Consumers and Prove the Hosted Private Boundary

**Status:** Queued — 2026-10-11
**Priority:** P0 — complete the human-only Working policy before browser reliability work.
**Depends on:** [387](387-dashboard-only-preview-capability-issuance.md) and [388](388-agent-preview-url-nondisclosure.md).
**Successor:** [383](383-hosted-browser-open-positive-proof.md), then 384–386 and late Task 37.

## Task-size gate

[x] One test/fixture migration outcome: existing hosted navigation assertions use
human-only capabilities or internal browser tools, with matched development proof.
[x] Two milestones, one shared cloud fixture boundary, no product/provider rewrite.
[x] Created by Task 388's mandatory pre-implementation consumer inventory split.

## Engineering-quality gate and context

Read AGENTS, docs/README, project-vocabulary, agent-interface, architecture,
code-architecture, testing, debugging, local-development, resource-naming,
external-dependency-research and Tasks 387–388 completely.

Authoritative paths: safe workspace.ensure readiness; private IDE ensureForBrowser
→ BrowserService → Browser Run; human Cookie-only Platform preview-url and same-origin
dashboard BFF → private iframe. Reuse CloudAcceptanceWorld, CloudMcpClient, existing
ordinary human login/session fixture and exact resource receipts. PostgreSQL
owns Project authorization; coordinator/quota records own session fencing.
Do not mint from OAuth bearer, call a new test endpoint, forge sessions, recover
capabilities from logs, or restore preview_url/browser.url aliases.

Signed URLs and cookies are credentials; keep them transient/private, out of
failure messages and telemetry. Public schema/discovery/text/structured/REST
must omit platform navigation URLs. Application-authored text is untrusted data,
not globally scrubbed. Internal host/session/lease controls remain mandatory.
Only production.inspect's confirmed current Live URL is agent-shareable.
Inspect pins/current official Browser Run/Sandbox docs before provider tests;
existing API behavior and clocks remain unchanged. No timeout/retry change is
authorized without the documented diagnosis. Source/recovery unknown writes are
inspected before replay; cleanup settles exact owned operations first.

## Milestone 1 — one legitimate fixture, migrated consumers

Inventory all remaining preview_url/browser result URL consumers. Migrate actual
HTML/HMR/human navigation to a shared real human-cookie-authorized dashboard/BFF
fixture, reusing existing human login. Migrate machine browser tests to readiness
and open/inspect/interact/screenshot, never an agent navigation link. Keep every
unrelated recovery, isolation, HMR, D1, gameplay and release assertion.

Starting families: tests/cloud/browser-loop.cloud.test.ts,
basic-template.cloud.test.ts, development-process-lifecycle.cloud.test.ts,
optional-database.cloud.test.ts, website-template.cloud.test.ts,
game-template.cloud.test.ts, development-db-recovery.cloud.test.ts,
golden.cloud.test.ts, workspace-git-recovery.cloud.test.ts,
app-authentication.cloud.test.ts, preview-hmr.cloud.test.ts,
workspace-readiness.cloud.test.ts and control-panel-preview.cloud.test.ts.
Task 383 still owns its separately selectable positive-before-checkpoint gap;
this task migrates old consumers without claiming that later task complete.

Record retained/migrated/retired assertions per family. Removing the retired
navigation field assertion requires a safe-readiness/nondisclosure replacement;
do not remove real human preview assertions. Run tooling typechecks, focused
fixture/unit/contract proof and the fresh deterministic gate on the clean candidate.

## Milestone 2 — staged matching development cutover and proof

Before rollout, record exact revision/diff, question, new evidence, target,
preflight, omitted coverage, expected provider cost and owned cleanup. Stage the
complete 387/388 change; never deploy an intermediate capability leak as fixed.
Use the existing explicit development deployment/preflight path only. Verify
actual serving revision and run a selected real Browser Run + dashboard iframe/HMR
security journey against that revision. Preserve first failure phase/provider
correlation if browser reliability fails; route demonstrated fixes to 384 and
leave failed acceptance pending. HEAD success alone is not browser proof.

## Acceptance

- [ ] All old consumers migrate; no compatibility leak or dropped retained assertions.
- [ ] Agent ensure/browser text, structured, ordinary REST and discovery omit issued
  preview URLs/origins; public readiness remains truthful.
- [ ] Valid scoped bearer and mixed mint requests fail; authorized dashboard human
  gets one fresh warm-only capability; expired/revoked/foreign Project fails.
- [ ] Real browser tools navigate privately with existing session/guardrail/quota
  behavior; dashboard iframe/CSP/cookie isolation/account switch and HMR pass.
- [ ] Confirmed current Live alone remains shareable; queued/candidate states do not
  supply substitutes.
- [ ] Matching development rollout, selected hosted proof, fresh deterministic gate
  and exact owned cleanup recorded; debug residues removed or explicitly retained.

Missing prerequisites/failed provider proof are pending, never passes. Do not use
an existing human Project or destroy unowned resources. Historical links can
remain valid until expiry; no retroactive revocation or impossible-copy guarantee.
No OAuth/preview routing/DNS/TLS/provider redesign or extra UI feature.

## Completion evidence

Record fixture paths, consumer/coverage ledger, exact focused/fresh commands and
results, matched serving revision, first failing boundary if any, cleanup receipts,
research and docs impact. Update Task 388's original policy ledger only with real
proof and advance the queue to 383 only after acceptance.
