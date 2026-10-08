# Task 348 — Retire Dashboard App-User Credential Management

**Status:** Queued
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

- [ ] Project Settings credential controls/status polling and their dead modules are removed;
- [ ] removed BFF routes cannot forward or acknowledge App credential mutations;
- [ ] VibeEasy Account/Security, Auth cookies, Database Settings and navigation remain functional;
- [ ] shared Query/race/CSRF protections remain and stale requests cannot resurrect credential UI;
- [ ] old browser cases are mapped, preserving retained workflow coverage and actual Worker denial proof;
- [ ] focused/affected/fresh gates, docs and debug-residue cleanup are reported truthfully.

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
