# Task 302 — Dashboard-Only Project Creation Integrated Acceptance

**Status:** Complete — 2026-10-09; development cutover and integrated acceptance passed.
**Priority:** P0
**Parent:** [296 — Dashboard Project Creation and Human/Agent Boundary Plan](296-dashboard-project-creation-plan.md)
**Depends on:** Tasks 297–301.
**Successor:** [353 — Editable semantic theme](353-editable-semantic-theme-foundation.md) under [352 — Design-system plan](352-vibeeasy-design-system-plan.md), then Tasks 354–359, then late Task 37 API audit. This changes handoff order only; design implementation is not part of Task 302.

## Type
Integrated acceptance task. Architecture/product defects route to the smallest owning follow-up, then acceptance reruns.

## Goal
Prove the final human-create → assistant-continue model across dashboard, Platform, MCP and all four starters.

## Scenario A — empty human account
Real dashboard session/browser: no Projects; primary CTA New Project; Guide secondary; no prompt tells assistant to create a Project.

## Scenario B — create starter matrix
Exercise App, Basic, Website and Game with representative capability choices.
Prove catalog explanation, name validation, idea exclusion from request, database policy, coming-later presentation, one atomic request, success prompt, Project list visibility, and no Sandbox/provider side effect from creation.

Minimum matrix:
```text
App
→ DB required/on
→ Accounts required/included
→ ordinary App-owned signup enabled by default, consistent with completed Task 346
→ no Accounts form toggle

Basic
→ DB off
→ Accounts unavailable

Website
→ DB on (proves optional initial DB selection)
→ Accounts unavailable

Game
→ DB off
→ Accounts unavailable
→ Multiplayer Coming later
```

## Scenario C — response loss
Inject current dashboard mutation failure around committed creation. UI must inspect authoritative Projects and avoid duplicate/lost capability selection.

## Scenario D — agent boundary
Real MCP discovery/auth:
```text
projects.create absent
agent lists Projects
no Project → model-visible dashboard instruction
existing Project → agent selects/continues
projects.database.enable remains
```
Direct bearer/general REST creation fails while dashboard-session creation succeeds.

## Scenario E — handoff
Use copied success prompt in provider-neutral MCP/agent harness or highest-fidelity deterministic fixture. Agent must not create a second Project; it must search/select existing Project, inspect source/brief and continue.

## Scenario F — agent capability evolution
On an existing DB-disabled Project, request a feature needing shared persistence. Prove supported workflow can call `projects.database.enable` and continue source edits without recreating Project.

## Accessibility
Desktop/mobile, keyboard-only, light/dark, focus transitions, errors, copy feedback.

## Cleanup
Use exact owned cleanup. Creation itself should leave no provider resources.

## Design-system and Task 37 handoff
On pass, Task 353 becomes the next executable under parent 352. Preserve this task's feature/behavior evidence during the presentation-only sequence 353–359. Task 359 then hands off to Task 37 against the final machine surface. Do not add rail/theme implementation or additional design acceptance to Task 302 itself.

## Acceptance criteria
- [x] empty-state creation UX works;
- [x] four starters have correct explanations/policies;
- [x] initial DB selection is atomic;
- [x] App Accounts is shown as included/required with ordinary App-owned signup enabled by default and cannot be toggled off;
- [x] Game Multiplayer coming-later item is presentation-only;
- [x] creation itself causes no compute/provider effects;
- [x] lost response does not duplicate or lose selection;
- [x] MCP/general bearer creation unavailable;
- [x] dashboard session creation works;
- [x] handoff prompt leads agent to existing Project;
- [x] agent can enable capabilities later;
- [x] mobile/keyboard/light/dark pass;
- [x] full gates pass;
- [x] handoff identifies Task 353 next and Task 37 after design acceptance 359.

## Stop condition
Stop when dashboard-only creation and agent-existing-Project development are integrated and proven.

## Completion report
```text
Empty-account UX:
Starter matrix:
Initial capabilities:
Coming-later UI:
No-side-effect creation proof:
Lost-response recovery:
MCP tool inventory:
Bearer rejection:
Dashboard session creation:
Handoff agent behavior:
Agent DB-enable evolution:
Accessibility/mobile:
Cleanup:
Full gates:
Design-system / later Task 37 handoff:
Failures retained:
```

## Execution record — 2026-10-09

Docs impact: testing.md; added explicit hosted creation acceptance, with no product architecture change planned.

Authoritative path: dashboard Form/Query → same-origin BFF → cookie-only Platform admission → ProjectsService/PostgreSQL. Existing OAuth MCP handles only existing-Project development. PostgreSQL owns atomic template/capability admission and replay identity; response loss requires authoritative inspection. Browser idea/prompt and Project source remain untrusted data. Owned fixture identity scopes all observation/cleanup; no deployment/checkpoint is requested by this journey.

Preflight: sandboxed Doppler could not access its keyring; approved local keyring/network access passed. Auth served `5d7ba96b65e5267c673e3e2906b1061330472799`; Platform served `d6b9960728d86e163aa1d0eeef677d414519a58a`, contract version 1. No provider mutation from preflight.

First hosted experiment: determine the actual serving creation boundary before rollout. New evidence: Task 301 explicitly left hosted rollout to 302, and serving releases differ from the repository candidate. Run only `tests/cloud/dashboard-project-creation.cloud.test.ts` against canonical development through the test-config preflight. Cheaper static proof cannot establish hosted OAuth discovery/BFF/DB/provider behavior. Budget: one synthetic human identity, four metadata-only Projects, one Basic development runtime for source/DB-enable continuation; no release or checkpoint. Cleanup: inspect exact identity-owned Projects, remove metadata-only rows after no-effect proof; standard world teardown removes Basic runtime and identity. Failure evidence must preserve the first failing boundary before any rollout or retry.

First observed failure: run `cloud-e9541c83`, 2026-10-09 15:30 UTC, real OAuth succeeded, discovery returned 32 tools including retired `projects.create`. No Project or compute created. Standard teardown completed without cleanup failure. Hypothesis confirmed: the serving Platform predates Task 301; no product patch warranted.

Fresh full-gate question: is the repository candidate ready for the development rollout and integrated hosted proof? New inputs: bounded creation acceptance and MCP instruction observation, cloud-tooling TypeScript passed. Run `corepack pnpm check` with the standard deterministic graph; focused tests cannot certify all required owners. Local Docker/Worker/browser fixture resources only, standard teardown. Then deploy the existing development script (no production or data reset), verify actual releases and rerun the selected hosted journey. The rollout is required by 301's explicit handoff to 302; it publishes existing completed product changes, not design-system work.

Research: pinned Wrangler 4.147.0, Playwright 1.63 and MCP client 2.0.0. Checked [Playwright route fetch/fulfill](https://playwright.dev/docs/api/class-route), [modern MCP tools](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/server/tools.mdx), [SDK client API](https://ts.sdk.modelcontextprotocol.io/v2/api/%40modelcontextprotocol/client/client/client.html) and [Wrangler deployment commands](https://developers.cloudflare.com/workers/wrangler/commands/workers/). `route.fetch` forwards to the actual server; `route.fulfill` replaces the browser acknowledgement. Explicit zero network retries preserves inspect-first mutations. The pinned SDK exposes `getInstructions`; actual discovery checks the deployed tool inventory and model-visible guidance. Existing provider inventory and exact world cleanup are reused; no provider mechanism, dependency, timeout or trust change.

Chromium matrix question: do all four starters preserve keyboard selection/focus, validation, request/privacy, copy/reload and reflow across desktop/375px/320px and light/dark? Run the existing `tests/local/project-creation-ui.ts` against an owned loopback Vite dashboard with bounded HTTP fixtures. The hosted journey uses representative widths/themes; this broader inexpensive presentation matrix covers every combination. No provider resources, standard browser teardown, stop the owned Vite process afterward.

Local acceptance: fresh full gate passed 32/32 tasks, zero cached, 1,848 Vitest tests, 3m11.43s. Chromium passed the full 24-combination starter/width/theme matrix; its browser and owned loopback Vite closed. Focused AX dashboard handoff passed 1/1 with four calls, zero invalid calls/unsafe retries. The hosted assertions were then strengthened (exact 404/401 bearer rejection, canonical empty-account instruction, source/DB artifact absence and pointers, actual application source edit after DB enable, post-cleanup row absence); affected cloud TypeScript and Biome passed. This does not change any ordinary test or shipped product input; the completed full deterministic owners remain applicable.

Development rollout succeeded: Auth `51624465-dc0a-483e-a32c-ffa99f51a34e`, Platform `b92d7321-8430-4302-af01-30e04fc0236c`, Dispatch `640bf36f-4430-4b2a-a866-ba1cbcac62d2`, preview ingress `96af0598-7517-4d57-af34-eb357c550163`, dashboard `2e6c34ce-a2fb-41a8-b5b3-1adf5500cd01`. Postflight Auth/Platform release `46f7adea58962d3f74b89dbcdfb349526185b852`, contract version 1.

Second hosted run `cloud-a6716043`, 2026-10-09 15:36 UTC: OAuth/discovery removal, empty MCP list, dashboard login and empty human UX succeeded. First failing boundary: real dashboard catalog GET returned 500, before any Project/provider creation. Identity cleanup succeeded. Falsifiable hypothesis: development is missing Task 297's additive migration 0025 (that task intentionally performed no rollout). Cheapest next experiment: read-only information_schema and migration-journal observation against the existing test-config development DB; no new browser journey or speculative product patch. If required columns exist, investigate the actual catalog error instead of migrating blindly.

Read-only observation confirmed both `project_template_versions.database_required` and `project_templates.create_enabled` absent; Drizzle journal has 25 rows through 0024, matching Task 351's rollout receipt. Correction: apply only the already committed pending migration through the standard Drizzle migration command against that same configured development DB. No reset, source change or provider provisioning. This is a required schema rollout, not a speculative code fix. Verify the journal/columns after acknowledgement; an unknown migration response must be inspected before any replay. Then repeat the hosted journey with the newly verified schema; smaller tests cannot prove the remaining integrated criteria.

Migration acknowledged success. Independent postflight: 26 journal rows; App/Basic/Game/Website eligible; App DB required/on and Accounts on, others optional/off and Accounts off. No other catalog key. Third hosted run is justified by the confirmed new schema evidence; unchanged assertion/clock/fixture ownership, same development target and exact cleanup budget.


## Completion report — 2026-10-09

```text
Empty-account UX: real OAuth-issued identity, empty MCP list, ordinary dashboard login and New Project CTA passed.
Starter matrix: App required/on + included Accounts/open signup policy; Basic off; Website optional/on; Game off + presentation-only Multiplayer.
Initial capabilities: exact single three-field request and independent durable template/DB/Accounts row checked for each starter.
Coming-later UI: non-toggle text only; exactly one Database checkbox and no roadmap request field.
No-side-effect creation proof: no instance, source archive metadata, DB snapshots/checkpoints, release/artifact/candidate/activation/production D1 or active/desired pointers before workspace access.
Lost-response recovery: Website real BFF commit then failed browser acknowledgement; Create locked, authoritative search found one Project, optional DB/on retained, no replay.
MCP tool inventory: actual OAuth discovery omits projects.create; database enable and canonical dashboard-first instructions present.
Bearer rejection: general REST POST 404; cookie-only control-panel POST with bearer 401; owned Project count remains four.
Dashboard session creation: hosted browser BFF/Platform/PostgreSQL path passed for all four starters.
Handoff agent behavior: copied Basic prompt consumed by provider-neutral scripted harness; search/select/inspect/read starter and missing brief; no second Project. Deterministic empty/new-game AX passed separately.
Agent DB-enable evolution: same Basic ID enabled, no provider D1, canonical recipe read, actual application source optimistically edited and brief authored/edited/read. This proves supported workflow, not completed persistence implementation or inference-model behavior.
Accessibility/mobile: hosted representative keyboard-only creation/focus/error/copy; separate 24-combination Chromium four-starter × desktop/375px/320px × light/dark matrix passed.
Cleanup: metadata-only Projects removed after repeated no-effect inspection; Basic runtime removed by exact world cleanup; independent DB assertions verify all four Projects, ownership Workspace and synthetic user absent. Both earlier failed runs cleaned their identities before replacement.
Full gates: fresh pnpm check 32/32, zero cached, 1,848 Vitest tests, 3m11.43s; final affected cloud types/Biome/docs checks passed.
Hosted acceptance: 1/1 passed against release 46f7adea58962d3f74b89dbcdfb349526185b852 and migration 0025; 2026-10-09 15:38 UTC, 87.81s.
Development cutover: existing complete deploy script succeeded; migration journal independently verified 26 entries and exact catalog/capability policy. No reset or production rollout.
Design-system / later Task 37 handoff: Task 353 next under 352; continue 354–359, then late Task 37. Parent 296 complete.
Failures retained: prior serving MCP exposed creation; then missing migration caused catalog 500. Both first failures and exact corrections recorded above; no assertion/timeout/retry/trust weakening.
```

Docs impact: updated docs/testing.md to describe the explicit integrated hosted proof and its scripted-agent limit. Queue and parent completion reflect actual evidence. No shipped product source needed correction.

Clean-candidate closing checks: cloud TypeScript, complete `check:static`, `git diff --check` and focused dashboard-handoff AX passed after closing owned resources and removing prior temporary logs. Task/parent/queue completion required only final docs validation, not another unchanged cloud run.

Debug residues: removed owned temporary full-gate/browser/cloud/deploy/static logs after preserving redacted evidence here; owned browser/loopback Vite/cloud runtime and synthetic account resources settled. No temporary diagnostics, bypasses, secret files, clock changes, screenshots/traces or unresolved resources retained. Standard ignored build/generated configuration outputs remain in their ordinary tooling owners.
