# Task 318 — Dashboard Project Accounts UI and One-Time Credentials

**Status:** Complete — browser-only credentials, eleven focused UI cases, real PostgreSQL composition, local Chromium and the 27-task/1,811-test deterministic gate passed. No deployment.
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

- [x] Accounts UI truthful for not-ready Working, no Live release, created, disabled, unknown and unauthorized Projects;
- [x] unique high-entropy password generated only in browser and shown/copied once;
- [x] valid Form sends one bounded request; invalid input sends none;
- [x] creates/resets only target's initial user, never invokes MCP;
- [x] unknown create/reset outcomes remain honest and recover safely;
- [x] no plaintext in caches/storage/logs; route/account teardown clears it;
- [x] existing Database Settings, accessibility/mobile and focused/root gates pass.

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

## Implementation and evidence (2026-10-07)

Implemented: Settings retains Database and composes one feature-local Accounts section with independent Working/Live status and initial-account create/reset. Existing canonical BFF/API and Platform semantics are reused without backend changes, deployment or provider provisioning.

Component/route/Form/Query owners: the Settings file route composes `ProjectAccountsSettings`; `AccountCredentials` owns transient operation state and canonical TanStack Form name/email/reset confirmation. `projectAccountsQuery` and central keys scope status reads by human account, Project and target and propagate cancellation. Direct feature API password POSTs never create Query mutation entries. The authenticated Account email is only an editable convenience.

Randomness and password lifetime: browser `crypto.getRandomValues(new Uint8Array(24))` produces 32 unpadded base64url characters, independently checked against the password contract before POST. Passwords stay in local React/ref state, outside Form values, Query, URLs, storage, logs and MCP. Explicit copy handles clipboard failure. Dismiss, route/Project/account replacement, background identity verification and refresh remove the sensitive owner; pending writes abort and late completions cannot publish credentials. Form open/cancel and acknowledged completion own keyboard focus.

Working/Live eligibility: passive service status owns available/created/unavailable/unknown; stopped Working, missing Live release, disabled capability and absent database explain disabled actions. Current Live not-ready has separate truthful copy. Archive/access loss removes actions and sensitive state. Settings does not wake or enable resources.

Create/reset/unknown response proof: only bodyless successful acknowledgements display confirmed credentials. Lost create/reset replies inspect status without replay and retain explicitly unconfirmed manual-verification credentials. Same email and changed reset version never prove password success. An authoritative empty-account read permits only explicit exact-input creation retry. Reset requires Form confirmation and a ready version; manual verification/discard is a deliberate precursor to another operation. No generic user management or session-revocation claim was added.

Research: repository resolutions/pinned mechanisms were checked against official [TanStack Form standard-schema validation](https://tanstack.com/form/latest/docs/framework/react/guides/validation), [Query cancellation](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation) and [Web Crypto specification](https://www.w3.org/TR/webcrypto/#Crypto-method-getRandomValues). The browser visibility fixture was corrected against pinned Query 5.104 source: its listener is on `window`, not a non-bubbling `document` event. No dependency upgrade or additional framework.

Desktop/mobile/keyboard/light-dark: actual local Chromium reviewed 1280/375/320px in light/dark, with screenshots of empty forms only (`/tmp/vibeeasy-318-*.png`). No horizontal document overflow; keyboard creation, reset confirmation, status focus, navigation/reload clearing, focus-triggered account replacement and network-loss unknown reset passed. Actual Web Crypto produced distinct 32-character create/reset values. The browser HTTP boundary uses explicit fixtures; it does **not** claim connected BFF/Platform/App or hosted account proof.

Focused gates: eleven Accounts UI cases, unchanged feature API coverage and Database Settings coverage pass; the focused real PostgreSQL integration file passes 12 tests, including actual BFF → Platform service → PostgreSQL composition with narrow Auth/App fixture ports. Static architecture/lint/docs/config checks passed. The final `corepack pnpm check` passed all 27 tasks and 1,811 tests with cache disabled. Final responsive wrapping changes additionally passed 21 focused Accounts/Database tests, Biome and the repeated actual Chromium journey, including confirmed/unknown credential states at 375/320px.

Privacy/no-log evidence: tests inspect Query and mutation caches and browser storage without printing password values; Chromium checks console output, navigation, reload and identity replacement. Screenshots never contain generated credentials. No telemetry, logging, MCP or backend credential path was added.

Failure evidence: initial local listener/Docker checks were blocked by sandbox access and succeeded with local permissions. Initial Chromium navigation used a desktop-only Guide link at 320px and timed out at its 30-second locator clock; the fixture now selects desktop before desktop navigation. The focus fixture's 30-second response wait lacked an event because it dispatched to the wrong listener target; pinned source guided the correction. Neither deadline changed. The first root gate passed 26/27 tasks but App/D1 fixture login failed: the owned dashboard occupied the fixture's fixed 5173 endpoint. It was stopped; unchanged isolated App/D1 migration/restart proof then passed, and the final 27/27 gate passed with the port free. Both failures and owned cleanup remain recorded; no background review server is left running. No App test, product timeout or retry policy was weakened.

Docs: updated control-panel frontend behavior, architecture implementation status, configuration's locked password invariant and testing proof scopes; the browser journey participates in tooling typechecking. Parent/queue retain Tasks 309/310 as separate artifact cutover and hosted acceptance.

Deviations / out of scope: the current public status contract has no same-operation password proof, so creation after ambiguous commit remains unknown even for the same email. No API redesign, retained artifact mutation, deployment, generic account administration or hosted acceptance. Task 309 is next.
