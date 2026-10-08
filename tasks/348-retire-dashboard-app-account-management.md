# Task 348 — Retire Dashboard App-User Credential Management

**Status:** Complete — 2026-10-08. Dashboard/BFF retirement and fresh repository gate passed; broader connected browser smoke has a separately recorded unchanged menu-focus failure.
**Priority:** P0
**Parent:** [346](346-app-owned-authentication-simplification-plan.md).
**Depends on:** [347](347-app-owned-better-auth-source.md); do not deploy intermediate mixed state.
**Successor:** [349](349-retire-platform-app-account-provisioning.md).

## Task-size gate / goal

One dashboard vertical-slice removal: Project Settings no longer creates/resets/inspects application users and its BFF no longer forwards those operations. Two milestones within the current dashboard feature and Worker BFF. Keep the Platform service until the next child removes it; do not bundle provider/runtime/schema work here. Re-run size gate if more than this feature's direct callers are required.

## Context and exact owners

Read parent 346, frontend/testing/debugging guidelines. Start here:

```text
apps/control-panel/src/routes/_dashboard.projects.$projectId.settings.tsx
  ProjectSettings currently renders ProjectDatabaseSettings and ProjectAccountsSettings
apps/control-panel/src/features/projects/components/accounts-settings.tsx
  ProjectAccountsSettings, AccountTarget and status readiness reasons
apps/control-panel/src/features/projects/components/account-credentials.tsx
  follow its direct imports for credential Form/generation/copy/reset/lifetime helpers
apps/control-panel/src/features/projects/api.ts; queries.ts
apps/control-panel/src/lib/query/keys.ts
apps/control-panel/src/worker.ts
```

Search exact symbols `ProjectAccountsSettings`, `AccountCredentials`, `projectAccountsQuery`, `ProjectAccountTarget` and `/accounts/` in dashboard source/tests and current local-browser fixtures. Confirm every deletion is Project application-account-only, not the human's VibeEasy account. Preserve `features/account`, `/api/account` or equivalent human endpoints and their password/session controls.

## Engineering-quality preflight

**A/B:** existing Settings composition and explicit same-origin BFF route mapping are authoritative; remove the feature instead of hiding buttons while leaving callable credential forwarding. Retain current shadcn/Vega layout and Database Settings.

**C:** stale tabs/in-flight requests must not trigger new automatic mutations during removal. Unmount cleanup/aborts and existing account-scope isolation remain. Removed BFF URLs return canonical not-found/non-success and never fall through to arbitrary proxying. Do not add a fake successful response so an old tab thinks it created a user.

**D:** human Auth/OAuth cookies, BFF CSRF/Origin protections, Project authorization, preview capabilities and account/password data isolation remain. Do not forward users to the generated App with the human auth cookie or auto-fill password. A neutral help link can use the existing verified Working/Live navigation only; no signed setup link.

**E:** this is repository-owned removal. Verify installed TanStack Router/Query teardown behavior only when a changed shared lifecycle depends on it; do not research or upgrade unrelated frontend packages.

**F:** no new env flag, feature-toggle framework, quota, timeout or retry. Remove only dead query keys/policy constants dedicated to App credential management; do not disturb shared identity checks merely because the removed Form subscribed to them.

**G:** UI/Query ownership -> rendered Settings and no outgoing App-accounts reads; BFF removal -> actual Worker HTTP non-success without Platform invocation; human Account/Security and Database Settings -> retained existing regression paths. Do not claim all-mocked UI tests prove backend absence.

## Locked scope

Delete Project App-user creation/reset/one-time-password display/copy, status-query and direct mutation helpers when no consumer remains. Remove their explicit BFF route dispatch, body parsing and forwarding. Leave shared schemas temporarily if Platform still imports them; 349 removes final exports. Preserve Project `accounts_enabled` runtime capability and Database controls.

No replacement 'coming soon' admin panel or dashboard public-signup toggle. A short existing Guide/Settings explanation may state application accounts are managed in application source/UI and remain separate from VibeEasy login. Do not claim old uninitialized v1 Projects can self-register until their owner-approved transition occurs.

## Milestone 1 — Remove feature and transport access

Inventory imports and tests. Remove the Settings component/caller and App credential-specific modules, keys, API functions and query subscriptions. Remove exact BFF routes, preserving human account and all other Project routes. Replace relevant UI fixtures with absence/no-network assertions and retain Database/Account tests. On old App-account URLs prove no forwarding, password echo, redirect fallback or compute wake; use actual Worker dispatch with a narrow Platform invocation counter.

**Gate:** selected dashboard UI/BFF tests and typecheck pass; the removed feature is unreachable, not CSS-hidden. Shared contracts needed by the still-existing Platform service compile.

## Milestone 2 — User workflow and residue proof

Review Settings/Guide copy and local Chromium fixtures for references to dashboard-created App users. Adapt only the retired feature steps; keep VibeEasy sign-in, human password/session security, preview navigation, mobile/keyboard and database-capability coverage. Do not delete a whole browser smoke file because it included one retired section. A hosted App-authentication journey is revised under 310; do not run its obsolete dashboard ceremony to close this task.

Remove unused helpers/debug logs/screenshots/credential artifacts, preserving redacted historical evidence. Verify no signup/password input or App credential network body persists in Query/browser storage. Run focused regressions after cleanup and complete the dashboard and repository gate once the candidate is coherent.

## Failure/recovery cases

Stale route request -> safe non-success, zero App-user mutation. Foreign/no session -> existing deny/not-found behavior without secret details. Old tab response arriving after unmount -> no credential-state resurrection. Human account password changes and session cleanup -> unchanged. Unknown previous cloud mutation -> settle/inspect owned state before rollout, not through a deleted forwarding shim.

## Verification and documentation

```bash
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
```

Inspect actual focused UI and Worker project selectors and use them in the inner loop. Run the existing local Chromium Settings/Account proof when its prerequisites are available; report exact scope. No cloud deployment here. Update `docs/control-panel-frontend.md` and relevant implemented local-test guidance, with links to App-owned behavior and legacy limitations; do not rewrite completed 317/318 evidence.

## Acceptance criteria

- [x] Project Settings credential controls/status polling and their dead modules are removed;
- [x] removed BFF routes cannot forward or acknowledge App credential mutations;
- [x] VibeEasy Account/Security, Auth cookies, Database Settings and navigation remain functional;
- [x] shared Query/race/CSRF protections remain and stale requests cannot resurrect credential UI;
- [x] old browser cases are mapped, preserving retained workflow coverage and actual Worker denial proof;
- [x] focused/affected/fresh gates, docs and debug-residue cleanup are reported truthfully.

## Stop / non-goals

Stop at dashboard and BFF retirement. No Platform signer/runtime removal, credential migration, new admin UI, redesign, cloud run or production mutation.

## Completion report

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
Debug residues: removed / retained with reason and owner / unresolved:
```

## Execution notes — 2026-10-08

Authoritative path: Settings route composition and explicit Worker BFF mapping.
PostgreSQL/Platform services, shared identity/session lifecycle and provider runtime
are unchanged. Retired routes use the existing no-store API 404 fallback, so stale
or duplicate requests cannot begin provider work or acknowledge a password write.
No new configuration, retries, timers or dependencies.

Proof map: App credential Forms/generation/copy/status/API-only tests are removed
with the feature; old URL dispatch migrates to actual Worker non-forwarding proof.
Database Settings, human Account/Security, session/cache isolation and preview
regressions remain. The one BFF-consuming PostgreSQL test migrates to direct
Platform Hono/authorization until Task 349; shared schemas remain for Platform.

Costly-run checkpoint: focused Worker/Settings tests passed (45 tests).
The coherent candidate now needs fresh dashboard/repository gates to establish
retained scope across owners; focused tests cannot answer this. Target is local
checkout, uncached deterministic execution, no deployment/cloud mutation. Real
PostgreSQL fixtures own their temporary DB/container cleanup; local browser/dev
processes will be stopped by their ownership handles. Existing Docker sandbox
access is denied, so required runtime access may need the normal auto-review
escalation. Chromium fixture targets only local dashboard and synthetic read
state, with actual Worker old-route requests. Complete local smoke, if available,
retains actual human auth/security/database flows and its exact owned cleanup.

Connected browser first failure: real Account/Security completed successfully;
then unchanged `control-panel-smoke.ts:1054` expected Account trigger focus after
Escape but observed inactive for its existing 5-second assertion. Actual local
Auth/Platform/dashboard use this checkout; no deployment/template selection was
changed. The failing global shell boundary precedes real Database Settings in the
broad smoke. No timeout, retry, session guard or assertion change is justified by
this observation. The independently run Settings Chromium fixture passed all
sizes/themes/keyboard/navigation/storage/actual old-route denial checks. Broad
smoke's existing finally owns browser and exact Project/workspace/user cleanup.
Full smoke is failed, not waived or reported green; preserve this bounded note
when removing temporary logs/screenshots. No repeated broad browser experiment.

Final-gate checkpoint: dashboard suite (176), typecheck, architecture/docs and
affected real PostgreSQL suite (12) passed. No product correction is needed for
the retirement proof. Run one fresh `corepack pnpm check` on the cleaned candidate
because cross-package contracts/builds and retained native/Worker paths cannot be
proved by these focused checks. Scope is repository deterministic gate; no cloud
acceptance/deployment. Stop owned dev services before it to avoid contention;
provider test containers and temporary files use existing teardown. Shared local
Compose PostgreSQL is retained as developer state, not deleted/reset.

## Implementation evidence

- Removed Settings App-account composition, both credential/status components,
  their API/query/key owners and the unused credential-only JSON/204 helper.
  No replacement admin/sign-up controls or runtime capability changes.
- Actual Worker dispatch covers Working/Live/invalid targets, old status/create/reset
  and unknown suffixes, GET/POST/PUT and anonymous/session/foreign-origin callers:
  404/no-store, zero Platform and ASSETS calls, no redirects/cookies/password echo.
- Settings route UI regression preserves Database across navigation/focus/reconnect
  with no App-account network calls, inputs or credential storage. Existing
  Database late-response/access-loss tests and shared identity isolation remain.
- Migrated the direct BFF-consuming PostgreSQL regression to the still-supported
  Platform Hono path; retained canonical normalization and membership revocation.
- Local Chromium fixture retains responsive/light-dark/keyboard/navigation/reload
  checks and now exercises actual BFF 404 through APIRequestContext. Removed only
  the feature-exclusive create/reset/copy/unknown-password fixture steps. Complete
  connected smoke file and human Account/Security/Database/preview helpers remain.

Research: internal repository removal; no external API, provider behavior or shared
TanStack lifecycle changed. Task 348's research exception applies; inspected installed
frontend configs/pins and reused existing dispatch/teardown/test owners. No upgrade
or inferred provider guarantee. Platform service/contracts remain for Task 349.

Validation so far: focused Worker/Settings 45 tests passed, then 45 passed again
after residue cleanup; complete dashboard 13 files/176 tests passed; dashboard
browser/Worker/tooling typecheck passed; affected Platform PostgreSQL 12 tests
passed; architecture and docs checks passed. Standalone local Chromium retirement
proof passed. Connected broad browser smoke failed at unchanged menu-focus boundary
after real Account/Security passed, before Database (see preserved first failure).
Cloud/provider/AX acceptance not executed: no hosted rollout is authorized here.

Docs impact: updated frontend, architecture/code-boundary, configuration and
local-testing/development guidance to describe removal, retained Platform scope,
legacy-source limits and historical hosted harness restrictions. No completed
317/318 evidence was changed. Task 349 removes Platform provisioning; Task 350
owns coherent immutable publication/rollout; Task 310 owns revised hosted proof.

Debug residues: owned browser contexts and dev services closed; temporary
screenshots/browser log and exact launcher log directory removed after preserving
bounded failure evidence above. Existing local Compose PostgreSQL and normal
ignored tooling outputs are retained developer state, not customer/test resource
cleanup targets. No probe, bypass, timeout/retry change or credential artifact was
introduced. Repository gate's temporary log will be removed after summarizing its
result; final worktree inspection still required.


## Final verification and handoff

`corepack pnpm check` passed freshly: **27 successful tasks, 0 cached**, 2m49.607s.
It included control-panel production build/typecheck/tests, shared package tests,
Platform unit/Worker/PostgreSQL/CLI tiers, root fixtures, local App live-D1 proof,
and static architecture/docs/lint/config/Sandbox checks. Expected failure-injection
runtime diagnostics and existing lint/UI warnings did not fail the gate. This
was not a real-cloud, independent native-container acceptance, or connected-browser
pass. Standalone Settings Chromium passed; broader connected smoke remains failed
at the unchanged Account-menu focus assertion as documented above. No claim of
complete hosted App acceptance or data/template migration.

Final diff/worktree audit: only intentional feature deletion, proof migration,
negative regressions, docs/task/queue evidence. No untracked scratch changes,
debug probes, disabled checks or secret artifacts. Temporary repository-gate log
removed after extracting this summary. Owned dev processes/browser resources are
closed; existing shared local PostgreSQL/tooling state retained by design. Debug
residues: removed; bounded first-failure evidence intentionally retained in this
Task 348 record. No unresolved owned resource cleanup.

Deviations: one direct caller test outside the dashboard migrated to the retained
Platform boundary to preserve authorization proof; no Platform product code changed.
The complete connected browser smoke was run but did not pass; its unchanged global
menu focus defect remains an explicit follow-up, without weakening its test.
Successor: Task 349 only. No deployment/rollout, signer/runtime removal, optional
Accounts enablement, legacy source/data changes or new privileged signup path.
