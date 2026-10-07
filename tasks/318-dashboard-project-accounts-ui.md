# Task 318 — Dashboard Project Accounts UI and One-Time Credentials

**Status:** Queued.
**Priority:** P0
**Parent:** [313 — Dashboard-Managed App Accounts](313-dashboard-managed-app-accounts-plan.md)
**Depends on:** Task 317.
**Successor:** [309 — Retained App v1 Artifact Cutover](309-app-v1-auth-artifact-cutover.md)

## Task-size gate / engineering-quality preflight

One UI outcome: human creates/resets only the first App account per environment. Keep one feature-local Project Settings composition, <=3 milestones; no backend/API redesign or multi-user product. If current Settings layout requires independently shippable navigation redesign, split first.

**Authoritative UI:** apps/control-panel/src/routes/_dashboard.projects.$projectId.settings.tsx currently renders ProjectDatabaseSettings; retain it. Reuse feature-local components under src/features/projects, existing shadcn/Vega treatment, account Form, Query account scope/cancellation, feature API and TanStack Router. Follow docs/control-panel-frontend.md and docs/task-authoring.md, not bespoke form/query/navigation frameworks.

**Ownership:** TanStack Form owns transient email/name and confirmation; Web Crypto in browser owns transient password; TanStack Query owns **status reads only**, scoped by authenticated human account + Project + Working/Live. Password POST bypasses Query mutations/cache. Router owns route selection. No Zustand unless legitimately shared UI-only state. Shared @vibeeasy/contracts schemas own semantic validation; server still validates independently.

**Trust/unknown:** Form/root state never leaks passwords to URLs, logs, telemetry, Sentry, browser storage, Query, developer event dumps or MCP. Route, Project, account-scope or identity transition aborts and clears sensitive state. A same-email user after a lost response is not necessarily proof of *this* password; show success only on the target's authoritative same-operation proof. Reset status unchanged after POST loss does not prove reset success; show explicit unknown/manual verification.

**Config:** Browser password generation length is the locked product invariant (Web Crypto 24 bytes), not a Vite/env preference; field caps derive from contract; existing query/CSRF/CSP and UI tokens remain canonical.

## Desired Project Settings experience

~~~text
Accounts

Working · Private
No users yet.
Create the first account for this app.
[Create first user]

Live · Public
No Live user created.
[Create first Live user]  (only if a confirmed current Live App exists)
~~~

After creation/reset, show email + random password once with Copy credentials, Save this password now; it will not be shown again. No auto-first-user on Project creation or Live release. Settings read alone must not wake Workspace or provision D1; unavailable/stopped Working and unreleased Live have truthful disabled/explanatory states.

Name and email are editable. Prefill email from verified VibeEasy Account email if available (convenience only); no fake admin name/username, no App/VibeEasy identity linkage.

## Locked credential mechanics

Use:
~~~ts
const bytes = crypto.getRandomValues(new Uint8Array(24));
// unpadded base64url -> 32-char random password
~~~
Generate **before POST** in the browser, retain the exact pending value across possible lost replies while this page is mounted. Do not have Platform generate or return passwords. Click Copy credentials only on explicit user action; clipboard failures have accessible feedback. Credentials appear **only once** during current transient UI state; refresh shows existing account without password, not stored credentials. A password length/character validation mismatch must fail before mutation.

Creation after a lost response: inspect status of exactly the attempted Project/target, match only target-authoritative operation/user proof, show the retained browser password only if committed. Definitely no account permits explicit same-password retry; an unknown result remains unknown and blocks blind new submissions. Do not silently rotate password.

Reset: fresh locally generated password; after unknown response do not pretend a non-changing first-user status proves new password. Offer explicit manual verification or a supported authoritative confirmation and no blind retry. A new reset is a deliberate new operation, never automatic reconciliation.

## Milestones

1. Project Settings includes responsive Working/Live Accounts sections alongside existing Database setting; scope/eligibility/read-only status, empty/loading/error/unknown/archive states and copy. Preserve current Settings navigation.
2. Accessible TanStack Form for name/email; browser-only password generation, direct POST, one-time credential display/copy; safe in-memory lifetime, pending duplicate-click/Enter fencing and inspect-first behavior. Implement reset narrowly without general user list.
3. Desktop/mobile/keyboard/light/dark proof, account-switch/navigation/focus teardown and network-loss injection. Run focused dashboard tests, actual local Chromium BFF/Platform/App fixture where available (distinguish mocks from backend proof), and corepack pnpm check.

## Acceptance criteria

- [ ] Accounts UI truthful for not-ready Working, no Live release, created, disabled, unknown and unauthorized Projects;
- [ ] unique high-entropy password generated only in browser and shown/copied once;
- [ ] valid Form sends one bounded request; invalid input sends none;
- [ ] creates/resets only target's initial user, never invokes MCP;
- [ ] unknown create/reset outcomes remain honest and recover safely;
- [ ] no plaintext in caches/storage/logs; route/account teardown clears it;
- [ ] existing Database Settings, accessibility/mobile and focused/root gates pass.

## Stop / non-goals

Stop at beta Project Accounts UI. No public-signup toggle, generic administration, invite/user list, automatic user creation, server-generated credentials, email delivery, separate auth UI/design system or deployment. Task 309 owns retained source cutover; Task 310 owns real hosted acceptance.

## Completion report

~~~text
Implemented:
Component/route/Form/Query owners:
Randomness and password lifetime:
Working/Live eligibility:
Create/reset/unknown response proof:
Desktop/mobile/keyboard/light-dark:
Real browser vs mock scope:
Focused/root gates:
Privacy/no-log evidence:
Docs:
Deviations / out of scope:
~~~
