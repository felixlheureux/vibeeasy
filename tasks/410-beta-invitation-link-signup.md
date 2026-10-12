# Task 410 — Invite Link for Existing Dashboard Signup

**Status:** Queued — 2026-10-12
**Priority:** P0 — required before the first friend receives a beta invite.
**Scope:** **One small executable task**, two milestones. Development beta only; **no production infrastructure yet**.

## Task-size gate

[x] One outcome: \`corepack pnpm admission issue --env development --generate-token --expires-in 7d\` returns a **copyable signup URL**; a friend follows it, enters normal email/password on the **existing dashboard signup page**, and the token accompanies that request and admits one account.
[x] Reuse existing CLI, Auth Worker/Better Auth admission lifecycle, strict signup schema, Dashboard BFF and Platform session forwarding. No extra route, invitation UI, email service, DB migration, paid/production system or follow-up implementation task.
[x] Two milestones and **a few focused tests in existing fixtures**. If a bigger auth design seems necessary, inspect the pinned APIs and return evidence rather than silently expanding scope.

## Engineering-quality gate — owners, races and trust

**A — authoritative flow:** \`scripts/admission/{cli,render}.ts\` → existing \`createBetaAdmission\` (256-bit \`vbe_beta_\` token, SHA-256 verifier in \`beta_admissions\`) → \`ENVIRONMENTS.development.dashboardUrl\` → **\`https://dash.vibeeasy.dev/signup?invite=<token>\`** → current \`apps/control-panel/src/routes/signup.tsx\` / \`CredentialsForm\` → strict \`ControlPanelSignUpSchema\` → \`/api/sign-up\` in \`apps/control-panel/src/worker.ts\` → \`/session/sign-up\` in \`apps/platform/src/http/session-facade.ts\` → Auth Worker Better Auth \`/api/auth/sign-up/email\`.

**B — reuse:** \`packages/db/src/admission.ts\` already has \`verifyBetaAdmission({token,email})\`, \`consumeBetaAdmission\` (atomic one-time claim), expiry/revocation, plus \`ensureUserWorkspace\`. \`apps/auth/src/lifecycle.ts\` currently verifies **email only** in \`user.validateUserInfo\` and consumes by email in \`user.create.after\`: **token-only signup is not currently wired**. Extend that existing lifecycle with the submitted request token. Keep ordinary email-bound admission and returning sign-in working.

**C — state and recovery:** A token is a one-time *invitation*, not a session. Token-only invitation permits the first eligible signup email; if admission is also email-bound, require matching signup email. Token check occurs before allowing user creation, but **consume only after successful account creation** using the current atomic DB helper; session/Workspace convergence must still see the claimed admission. Two different accounts cannot successfully redeem the same token. A response lost after successful signup is inspected via the existing session recovery, not blindly replayed or converted into a second account. No Project, Sandbox, checkpoint or deployment is created by admission.

**D — trust:** URL token is a bearer secret. Pass \`invite_token\` only as a **bounded signup JSON field**, not as password, persisted user field, cookie, query to Auth Worker, or global mutable variable. Do not log/telemetry/Sentry-report the raw token or echo it in error messages. Preserve existing same-origin and no-store protections; avoid third-party referrer leaks from signup. Invalid/expired/revoked/used tokens get safe non-enumerating signup failure. User does not paste token into any form.

**E — pinned Better Auth:** Current \`better-auth@1.7.7\` supports request hooks and user-create lifecycle. Check the installed hook types/source and use the **smallest request-scoped seam** to make the token available to both admission validation and consumption; don't assume an arbitrary extra body field survives parsing and **do not** add it as persistent \`user.additionalFields\`. Official reference: https://better-auth.com/docs/concepts/hooks . No new auth provider/plugin or external infrastructure.

**F — configuration:** Use \`getEnvironmentConfig("development").dashboardUrl\`, never a hardcoded production URL. Existing CLI \`--env\` remains mandatory and its production mutation guard untouched. Existing token generation/expiry and signup size caps remain owners; no new timeout, quota, secret or environment flag. For production, **do not advertise a functional invitation link** before that infrastructure exists.

**G — proof owners:** existing CLI unit/real PostgreSQL tests, Auth admission lifecycle integration, one Dashboard/Platform signup-forwarding assertion. No new test framework, separate token exchange service, secondary signup implementation or multi-provider browser suite.

## Goal

You run one command, copy its **Invite URL**, and send it to a friend. They open the normal VibeEasy Dashboard **Create Account** form; the already-present token is forwarded with their email/password and atomically claimed. That's the complete beta invitation flow.

## Required context

Read \`AGENTS.md\`, \`docs/README.md\`, \`docs/task-authoring.md\`, \`tasks/TEMPLATE.md\`, \`docs/architecture.md\`, \`docs/code-architecture.md\`, \`docs/control-panel-frontend.md\`, \`docs/testing.md\`, \`docs/debugging.md\`, \`docs/configuration.md\` and this task. Inspect current \`scripts/admission/*\`, \`packages/db/src/admission.ts\`, \`packages/config/src/environments.ts\`, \`packages/contracts/src/auth.ts\`, Dashboard \`signup.tsx\` and \`credentials-form.tsx\`, BFF \`worker.ts\`, Platform \`session-facade.ts\`, Auth \`{index,auth,lifecycle}.ts\`, and existing CLI/real Auth integration tests.

## Locked implementation and playbook

**Milestone 1 — link and ordinary signup request.** CLI \`issue --generate-token\` prints **one copyable invitation URL** using the typed **development dashboard** origin and the generated token as URL-encoded \`invite\` query. Preserve optional \`--email\`, \`--expires-in\`, inspect/revoke and one-time secret output semantics; \`--json\` may add \`invite_url\` to **issue only**. The existing Dashboard \`/signup\` route reads \`invite\` and passes optional, length-bounded \`invite_token\` to \`ControlPanelSignUpSchema\`, then unchanged BFF → Platform → Auth signup. Sign-in and ordinary form validation are unchanged. No new "redeem" page or mandatory manual token field.

**Milestone 2 — use existing Auth admission.** Use pinned request-local Better Auth mechanism so existing \`validateUserInfo\` verifies \`verifyBetaAdmission({token,email})\` and existing \`user.create.after\` consumes that same admission for the created user. Preserve existing session-before admission gate/Workspace convergence. Keep any previous email-only admissions and returning sign-in compatible. Do not store plaintext token.

## Simple required tests

- CLI: \`--env development --generate-token\` creates a real admission and prints a URL targeting current Dashboard \`/signup?invite=\`; production not assumed; inspect never prints raw token.
- Signup: one token-only link completes real Better Auth signup and creates one admitted user + personal Workspace; a second user cannot reuse it.
- Negative: invalid, expired/revoked or wrong email-bound token refuses signup; existing email-admitted signup still works.
- Request: a focused dashboard/BFF/Platform test asserts \`invite_token\` arrives at Auth **only on signup** without appearing in error/output.

Use current \`tests/admission.test.ts\`, \`apps/platform/tests/integration/admission-cli.integration.test.ts\`, \`apps/auth/tests/admission-lifecycle.integration.test.ts\`, and existing \`session-facade.test.ts\`/\`worker.test.ts\`; **add only the smallest missing cases**. Run focused tests, affected typecheck, \`check:architecture\` and \`docs:check\`, then the repository-required fresh \`corepack pnpm check\`. No new cloud E2E framework or production deploy.

## Acceptance and stop

- [ ] One CLI command outputs a usable development Dashboard signup URL; secret stored only as existing verifier.
- [ ] Existing form automatically sends token with normal signup, with correct Auth one-time claim and Workspace creation.
- [ ] Invalid/reused/expired/revoked/email-mismatched tokens denied; previously supported email admission and sign-in unchanged.
- [ ] No new UX flow, token persistence/log leakage, extra Auth service, DB table, production infrastructure or Project mutation.
- [ ] Focused tests and fresh deterministic gate recorded with exact result; any development deployment status stated accurately.

**Stop after this single beta invitation flow.** No email delivery, user management panel, extra token exchange, checkout, password reset, cohort automation, production rollout or additional tasks.

## Completion report

Actual files; **redacted** example invite link (never commit real token); verified request/DB claim path; tests passed/failed/unrun; errors/cleanup; deployment not claimed unless separately verified.
