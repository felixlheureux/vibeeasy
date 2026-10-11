# Task 393 — Migrate Preview Consumers and Prove the Hosted Private Boundary

**Status:** Pending integrated closure — 2026-10-11. Consumer migration and development rollout implemented; hosted human proof passed, unchanged full machine loop now passed after Task 384’s lease-clock repair. Resume final closure after 385–386 per queue direction.
**Priority:** P0 — complete the human-only Working policy before browser reliability work.
**Depends on:** [387](387-dashboard-only-preview-capability-issuance.md) and [388](388-agent-preview-url-nondisclosure.md).
**Queue direction — 2026-10-11:** Human instruction prioritizes the hosted browser reliability/source-recovery section (383 → 384 → 385 → 386) next. Resume this task’s pending machine acceptance afterward. This supersedes earlier queue-blocking instructions, without marking failed acceptance complete.

**Successor (original sequence):** [383](383-hosted-browser-open-positive-proof.md), then 384–386 and late Task 37.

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

- [x] All old consumers migrate; no compatibility leak or dropped retained assertions.
- [ ] Agent ensure/browser text, structured, ordinary REST and discovery omit issued
  preview URLs/origins; public readiness remains truthful.
- [x] Valid scoped bearer and mixed mint requests fail; authorized dashboard human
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
proof and resume full hosted acceptance after the human-prioritized 383–386 section; mark completion only after acceptance.

## Implementation and verification record — 2026-10-11

Authoritative path: existing public readiness/browser tools and Cookie-only
dashboard BFF. `tests/cloud/dashboard-preview.ts` logs in ordinarily at the
canonical development dashboard with a separate Playwright API cookie jar. Each
navigation gets one fresh warm-only capability; no OAuth Cookie/token is copied
into that context or the generated application browser. Responses are disposed,
navigation failures suppress credentials, and exact owned cleanup signs out before
provider/row deletion. PostgreSQL/coordinator/provider semantics and clocks are
unchanged. Diagnostics-only redaction now includes signed preview paths/cookies;
no product source, DOM or command output scrubber is introduced.

| Consumer family | Migrated/retained proof |
| --- | --- |
| browser-loop | Safe ensure and full discovery/MCP/REST nondisclosure replace agent URL/bootstrap assertions; private open/inspect/interact/screenshot, HMR, event/session history, injection-as-data, failure/recovery and image bounds retained. Bootstrap/cookie proof remains with human HMR. |
| basic-template | Human BFF navigation before/after physical recovery; exact source, health, HMR, D1 absence and release proof retained. |
| development-process-lifecycle | Human BFF navigation at startup/restart/checkpoint resume; role identity, two owned runs, timing and snapshot assertions retained. |
| optional-database | Human BFF navigation; safe readiness, capability enablement, paired recovery, no-DB/DB release assertions retained. |
| website-template | Human BFF navigation before/after recovery; HTTP/SEO/assets/HMR/keyboard/mobile/release assertions retained. |
| game-template | Human BFF navigation before/after recovery; real gameplay/inputs/lifecycle/HMR/health/release assertions retained. |
| development-db-recovery | Human BFF navigation after restoration; repeated exact source/D1/snapshot proof retained. |
| golden | Safe concurrent readiness/nondisclosure replace agent URL format assertions; fresh human capabilities retain rendered/HMR/physical source recovery and ephemeral-loss proof. |
| workspace-git-recovery | URL assertion replaced with readiness/nondisclosure; Git/source/checkpoint/physical recovery assertions retained. |
| app-authentication | Human BFF navigation before/after recovery; signup/login/users/cookies/Working-Live isolation/release continuity retained. |
| preview-hmr | Fresh human capabilities for both Projects; HTTP/assets/query/POST/real socket/HMR/isolation/bootstrap/control-cookie proof retained. |
| workspace-readiness | Raw MCP ensure nondisclosure added; cold/HEAD rejection/non-waking/status/browser rejection/restored reachability retained. |
| control-panel-preview | Existing real iframe journey retained; ensure nondisclosure and BFF no-store added; App/D1/HMR/CSP/release scope unchanged. |

Additional selected hosted boundary:
`tests/cloud/preview-private-boundary.cloud.test.ts` isolates human dashboard
iframe/HMR, one capability/no dashboard ensure, Cookie/CSP/parent isolation,
cold mint without waking compute, revocation, foreign account and account switch.
It uses one owned Basic Project, synthetic identities and no manual checkpoint or
production release. This is not Task 383's positive-before-checkpoint proof.

Research: installed Sandbox 1.0.0, Cloudflare Playwright 1.3.6, root Playwright
1.63.0 and Wrangler 4.147.0 inspected. Current official
[Browser binding](https://developers.cloudflare.com/browser-run/reference/browser-binding-api/),
[guardrails](https://developers.cloudflare.com/browser-run/features/guardrails/),
[Sandbox preview](https://developers.cloudflare.com/sandbox/previews/),
[Browser Run changelog](https://developers.cloudflare.com/browser-run/changelog/),
[Wrangler commands](https://developers.cloudflare.com/workers/wrangler/commands/) and
[Playwright request-context](https://playwright.dev/docs/api/class-apirequestcontext)
docs checked. Separate API contexts own isolated cookies; redirects are disabled,
default transport retries remain zero and response disposal releases retained
bodies. No upstream mechanism, dependency, timeout or guardrail changed.

First focused fixture run failed at loopback listen (`EPERM`), before HTTP/auth;
the missing listener error handler surfaced as a 10-second hook timeout. Added
explicit listen rejection/partial-setup teardown and reran with authorized
loopback access; 21/21 tests passed. No test deadline increased. Initial tooling
diagnosis also corrected local Project selectors and exact-optional fixture types;
final tooling typecheck passed. Cloud preflight initially lacked sandbox keychain
access; authorized execution passed with actual Auth/Platform release
`85eaa5fd6ddc60705b565a32645e53526c66c909`, contract 1. No provider mutation occurred.

Final acceptance run question: does the clean consumer/fixture candidate preserve
all deterministic owners before rollout? New evidence is passing focused fixture
and tooling checks and complete consumer inventory. `corepack pnpm check` is the
required fresh uncached local gate; narrow checks cannot establish cross-owner
acceptance. Target: local repository/Testcontainers/workerd only. Cleanup: owned
fixture finally blocks; scratch logs removed after retaining safe failure evidence.

Rollout/proof question: do the complete 387/388 product boundaries execute on the
matching development revision, with actual Browser Run and dashboard iframe/HMR?
Target: canonical development Auth/Platform/Dispatch/preview/dashboard via existing
`corepack pnpm deploy:development`, then explicit cloud preflight and selected
browser-loop, preview-private-boundary and preview-hmr journeys. Product code is
HEAD `cc71e2b8d23b034aff02a5bd2f4cb6176b146ec3`; the uncommitted diff changes only
tests/docs, not Worker behavior. Preflight above proves credentials/endpoint
availability, not browser behavior. Cost: existing Worker/container image deployment
and bounded owned development Sandbox/Browser Run sessions; no production rollout,
human Project or broad reset. Cheaper local checks cannot prove hosted bindings or
private navigation. Omitted: unrelated full release/gameplay/repeated-recovery
journeys and Task 383's separate gap. Unknown effects are inspected, never replayed;
all selected suites use exact existing finally/receipt teardown. Do not start a
replacement run until prior cleanup settles. Actual outcomes remain pending below.

Docs impact: testing.md describes the legitimate fixture and selected hosted
scope; agent-interface.md reconciles remaining retired URL guidance.

Focused final checks: loopback fixture/cleanup 21/21; BrowserService/HTTP and
modern/legacy MCP tools 53/53; architecture, conventions, docs and tooling types
passed. Fresh `corepack pnpm check` passed 32/32 tasks, zero cached, 5m44.702s.
While reviewing the hosted REST fixture, confirmed ordinary REST uses the existing
human session verifier, unlike MCP's OAuth resource-server path. REST serialization
checks now use the authorized synthetic human Cookie; real scoped OAuth remains
on MCP and bearer/mixed mint denial. The subsequent fresh tooling typecheck and
the gate's remaining static checks passed; no product authentication changed.
The canonical full development launcher is now selected for rollout. There are
no tracked application/config/schema changes in this task's diff; complete
387/388 product behavior is already committed at the recorded HEAD.

Rollout succeeded for all development services; fresh cloud preflight confirms
Auth and Platform `cc71e2b8d23b034aff02a5bd2f4cb6176b146ec3`, contract 1.
First hosted browser-loop attempt stopped before Sandbox/Browser Run: ordinary
Project creation HTTP 500 at 2026-10-11T16:06:16.441Z, error
`6f398b17-a646-42ce-a19f-e7bd2d8b6163`, operation
`bfc58370-2d80-4cf2-b87c-dde32f504504`. Existing bounded telemetry places failure
in PostgreSQL `ProjectsService.claimProjectIntent`. Read-only schema inspection
confirms `projects.description` absent and Drizzle journal ends at `0026`;
committed `0027_closed_darwin` adds exactly that nullable column/length constraint.
No Browser Run defect demonstrated. Owned synthetic user/workspace counts are
both zero after exact finally cleanup; no Project/provider resource was created.
The diagnostic CLI itself fails resolving `scripts/diagnose/cli.js`; a temporary
bounded read-only Observability query recovered the correlation, without any
product instrumentation or retry. That tooling defect is outside this migration.

Next experiment: apply only the existing pending additive migration through
`corepack pnpm db:migrate` against the same development/test database, verify
column/journal, then rerun browser-loop unchanged. Evidence above distinguishes
schema mismatch from authentication or preview behavior; local tests cannot
repair the hosted schema. Target: existing non-production database; no reset,
new migration, source/provider change or production operation. Migration outcome
must be inspected before repetition. Subsequent fixture cleanup remains exact.
Cookie/bootstrap assertions additionally compare safe booleans/attribute-only
projections so failure output cannot print signed capabilities or cookie values.

Existing migration applied successfully; independent read confirms description
and journal `0027` (id 28). Second browser-loop: real private `browser.open`,
valid bearer/mixed mint denial and discovery nondisclosure passed, then the
following `workspace.ensure` failed `workspace.unavailable`, error
`064e0b96-c11d-40bd-81c1-b5cb5900ee2e`, around 16:10:35Z. Machine loop therefore
remains failed, not a complete browser proof. Exact provider cleanup receipt:
`prj_01m4nvm70wes6b4g6n0qt44208`, 16:10:42.887Z; finally row/identity cleanup
completed without aggregate errors.
Next selected experiment: independent human-only `preview-private-boundary`,
which never uses Browser Run. Question: can ordinary dashboard iframe/HMR/security
execute on the same ready workspace? New evidence is successful private open but
subsequent ensure failure; cheaper local/browser-tool checks cannot prove iframe
cookies/CSP. Scope omits production/recovery and full machine loop. Same bounded
owned Basic fixture cost/cleanup as planned; no retries or provider changes.

Human selected proof passed 1/1 in 65.402s (16:11:38–16:12:44Z): cold non-waking
mint denial; ordinary human dashboard one BFF mint/no ensure; safe agent readiness;
null current Live; real iframe/CSP/host-only secure HttpOnly control-cookie/no
platform auth forwarding/parent isolation; source edit through MCP and real HMR
with retained document/frame; no share/full-size links; logout/revoked Cookie
mint denial; foreign Project denial and account switch. Owned Project cleanup
receipt `prj_01m4nvr3b4fajtxnyn6kj07q8m` at 16:12:44.008Z; both synthetic identities
and all owned worlds settled successfully. No checkpoint/release was added.
Next experiment: retained preview-hmr HTTP/assets/query/POST/socket/HMR/cross-Project
journey with the new legitimate BFF fixture. New evidence: human path independently
passes, while browser-loop fails after open at lease admission. This checks the
migrated old navigation assertions at actual ingress; local fixture proof cannot
establish sockets/headers/isolation. Scope omits release/gameplay/repeated recovery;
bounded two owned Basic Projects under one synthetic human, original cleanup.

Read-only correlated machine-loop telemetry: operation
`acdb7397-a71c-4278-ab8a-dcf916a9ce83`, exact error above, cause `TypeError: Invalid
admission deadline`, `acquireProjectLease → cancelOnce → workspace.unavailable`
at 16:10:35.154Z. The last-good boundary is private browser.open; next ensure
fails acquiring the shared Project lease. This does not prove browser navigation,
CDP or guardrail failure. Repair is routed to Task 384's confirmed lease track;
no clock, fencing, provider or speculative product correction in Task 393.

Final candidate hygiene: all readiness/nondisclosure and bootstrap/cookie assertions
use credential-safe boolean or attribute-only projections. Human cookie assertion
now explicitly checks the exact preview hostname. No substantive invariant was
removed. Post-cleanup loopback fixture/cleanup regression again passes 21/21;
tooling typecheck passes. Read-only HMR activity at 16:16:40Z confirms the journey
reached its second Project after HTTP/assets/query/POST/socket/HMR for Project A;
this is progress evidence, not a final pass.
Final human proof question: does the clean candidate retain all security assertions
including explicit exact-host cookie checking? Change since passing run: safe
failure projections and stronger exact-host assertion only. Same selected hosted
scope/cost/owned cleanup; local tests cannot prove accepted cookie domain. Run only
after current HMR teardown settles. Then final fresh `corepack pnpm check` proves
all deterministic owners after the completed test/docs/handoff diff; no same failed
broad gate is being repeated. No further product deployment is needed because
there are no application/config/schema source changes in the uncommitted diff.

Retained hosted preview-hmr passed 1/1, 230.544s, 16:13:44–16:17:35Z. Real
HTTP/SPA/assets/query/non-replayed POST, bootstrap/cookie attributes, live socket,
source/HMR/document continuity and cross-Project isolation all retained. Exact
cleanup receipts: B `prj_01m4nw11t7e9jvnstta7b9njr8` at 16:17:30.007Z;
A `prj_01m4nvvx80fgyb3b0gyhv3v57e` at 16:17:35.481Z, identity teardown successful.
Final selected human proof starts only after this settled teardown.

Final human candidate proof passed 1/1, 69.186s, 16:18:15–16:19:25Z; explicit
exact-host cookie assertion plus credential-safe failure projections included.
Exact receipt `prj_01m4nw46sfe7qac12ja8exkmdt` at 16:19:25.366Z; nested foreign
world/identity and main world teardown succeeded. Fresh full deterministic gate
now executes after all hosted sessions/cleanup settled; no overlapping browser
acceptance/local build contention. Final focused fixture/cleanup 21/21 remains
fresh. All four temporary read-only/schema/migration scripts removed after safe
bounded evidence was preserved here. No instrumentation, bypass, timeout change,
trace/HAR/screenshot or scratch test remains in the repository. Private task logs
will be removed after recording final gate outcome.

Published version receipts (development only): Auth
`60258228-92b3-4c2c-9fd9-ae91e5fe9d71`; Platform
`325f37b3-1410-4114-8c60-8864eb335a0c`; Dispatch
`7f5418ba-7c18-49c8-b2bd-60b1d39ea55c`; preview
`dc2504b5-7626-4a9d-945b-8df3dbaf479f`; dashboard
`a7cc6d3b-e7bd-4210-b94d-65601e625e0b`. Actual Auth/Platform serving revision
and contract rechecked at every selected hosted preflight. No production rollout.

Final fresh `corepack pnpm check` passed: 32/32 successful, zero cached,
5m39.166s. Includes final tooling types, root shared fixture/cleanup regression,
589 Platform unit and 487 real PostgreSQL integration tests, pinned Worker suites,
dashboard tests/builds and repository/docs/config/convention checks. The final
credential absence guards run before readiness matching so a stale credential
cannot enter a readiness assertion failure. Invariants/assertions are unchanged.

Acceptance disposition: migration/local deterministic work and full matching
development rollout are implemented; both selected human journeys pass. Scoped
bearer/mixed denial, discovery and private browser.open pass. Full machine loop
(ordinary REST ensure/browser, inspect/interact/screenshot/session continuity)
remains pending after the recorded Project admission error. Confirmed-current Live
contracts/guidance remain intact and deterministic tests pass; no production
release cloud suite was selected in this task. Do not treat unexecuted hosted
assertions as passes or advance the queue to 383. No speculative fix in 393.

Debug residues: removed. Exact temporary scripts and twelve private task logs
removed after bounded evidence/receipts were preserved in this task and 384.
No unresolved owned Sandbox/Browser Run/Project/D1/R2/identity cleanup, tracing,
probes, temporary overrides, screenshots or scratch files remain. The intended
development deployment and applied committed additive migration remain in place.
Tracked/untracked review contains only intentional test/fixture/docs/task changes.
Post-residue-removal focused fixture/cleanup rerun passed 21/21 (1.15s);
docs check and diff whitespace checks pass. Exact task scratch inventory is empty.

## Task-384 repair handoff — 2026-10-11

The unchanged retained `browser-loop.cloud.test.ts` passed 1/1 after the
coordinator-clock correction, including former post-open ensure admission, all
nondisclosure/authorization, HMR, interaction, observer continuity, failure/recovery
and JPEG/event bounds assertions. Platform version
`4859f7de-f506-4820-9393-19ca9cb76644`, base release
`dc4b1923d87232754b331ccf251ffcf085d46428` plus the exact code diff recorded in
[Task 384](384-browser-run-open-failure-repair.md); Auth unchanged. Exact cleanup
`prj_01m4nz0h55f67sjatmtjzz8d7w` at 17:10:17.351Z, all teardown settled.
Fresh deterministic gate passed 32/32 tasks, zero cached. Preserve the earlier
failures above; this removes the recorded lease-admission blocker, without
executing Task 393 final integrated closure or changing its queued order.
