# Task 310 — App Authentication Working/Live Acceptance

**Status:** Queued — execute after Task 309.
**Priority:** P0
**Parent:** [278 — App Authentication Beta Plan](278-app-authentication-recipe.md)
**Depends on:** completed Tasks 303–306, new Tasks 314–318, and cutover Task 309.
**Successor:** Task 287 Basic starter source under starter-family expansion.

## Type
Integrated acceptance. Architecture defects route to the smallest owning follow-up, then rerun.

## Goal
Prove authenticated App v1 end-to-end in real development infrastructure, including closed signup, dashboard-created first users and password reset, Working/Live secret isolation, user-owned data and session persistence.

## Scenario A — fresh App Working
Create fresh App Project through current public/dashboard path available at execution time.
Prove:
```text
App source includes Better Auth
Working starts unauthenticated at login
public signup link hidden
direct sign-up API rejected
/health remains public/read-only
```

## Scenario B — Working first user via human dashboard

Use real authenticated Project Settings → Accounts → Working. Dashboard browser generates 24 random bytes using Web Crypto, sets email/name, creates initial user through same-origin BFF → Platform → trusted App endpoint → Better Auth, and displays/copies credentials exactly once. Verify refreshed Settings shows existing user **without** password; no MCP tool/code/LLM sees it. Confirm Working login/logout and host-only/HttpOnly/SameSite/Secure cookie behavior.

Inject committed-but-lost responses, two concurrent different first-user attempts, D1 claim recovery and wrong target/replay; only the authoritative target operation proof permits a success claim. Test explicit no-user same-password retry and unknown state. Reset password from dashboard; verify old password fails new login and new password works, unknown reset remains unknown without credential verification; session revocation claims require actual proof.

## Scenario C — two-user isolation
For deterministic App/Worker tests with signup temporarily enabled in test-only source fixture or using server test setup, prove two users cannot read/write each other's Notes.

Do not change production signup policy merely to create second Live test user.

## Scenario D — checkpoint/recovery
Create Working note/user session data, checkpoint, physically replace Sandbox, restore.
Prove Better Auth user + owned note persist in development DB checkpoint.
Session cookie may require re-login if browser/session timing changes; database identity must recover.

## Scenario E — first Live release and isolation

Checkpoint/release exact App. Verify distinct Live BETTER_AUTH_SECRET/origin and isolated users, D1 and sessions. Before a Live release, Accounts Settings cannot provision Live; opening Settings never creates Live D1. No Working account appears in Live, even if the email matches.

## Scenario F — Live first user from dashboard

After confirmed active Live App/DB, use dashboard Accounts → Live and create a separate first user with a distinct browser-generated password. Verify Live login/logout/protected Notes and reset from the dashboard; the Working password/account does not authenticate to Live. Test current-active deployment selection, target mismatch and no forwarding of human control cookies to App.

## Scenario G — subsequent Live release
Release a code-only change retaining auth schema.
Prove:
```text
same persistent production D1
same derived Live auth secret
existing Live user can still log in / existing session remains valid where Better Auth cookie lifetime permits
owned note persists
```

## Scenario H — source signup policy change
On disposable Working source, edit PUBLIC_SIGNUP_ENABLED=true and verify public signup appears/works in Working.
Do not make this part of retained App default.
Restore/discard fixture after proof.

## Secret/privacy checks
Search bounded logs/results/telemetry and inspect candidate settings:
```text
root secret absent
derived secret value absent
password absent
setup codes absent entirely, since no MCP bootstrap code exists
provider settings mark secret without value
```

## Security/browser acceptance
Prove CSRF/origin behavior under Better Auth defaults/exact trusted origin, login forms on mobile/desktop, keyboard/focus, error states, and no open redirect in post-login navigation.

## Cleanup
Exact Project/provider fixture cleanup only after diagnostics.

## Acceptance criteria
- [ ] fresh App is login-protected;
- [ ] public signup closed by default and API-enforced;
- [ ] Working user is created by the dashboard with browser-only password, once, without MCP;
- [ ] auth users/Notes recover with Working DB checkpoint;
- [ ] two-user ownership isolation passes;
- [ ] Working and Live secrets/users are isolated;
- [ ] separate Live user is created by the dashboard only after a confirmed release;
- [ ] subsequent release preserves Live auth/data;
- [ ] source-level signup enablement works when deliberately edited;
- [ ] reset password and lost-response/concurrent create cases pass;
- [ ] internal request signature/replay and target security are proven;
- [ ] no root/derived secret/password leakage and no projects.accounts.bootstrap tool;
- [ ] browser/security/full gates pass;
- [ ] owned cleanup verified.

## Stop condition
Stop when App v1 authentication is beta-ready. Do not add reset/email/social/2FA.

## Completion report
```text
Fresh App Project:
Working login/signup-closed proof:
Working dashboard create/reset:
Password boundary proof:
Session/cookie proof:
Ownership isolation:
Checkpoint/recovery:
Live secret/origin proof:
Working→Live data isolation:
Live dashboard create/reset/login:
Subsequent release/session/data:
Signup-policy edit proof:
No-leak proof:
Accessibility/mobile:
Cleanup:
Full gates:
Failures retained:
```
## Superseding design rule

Tasks 307/308 were cancelled/reset after Task 306. Task 313 and Tasks 314–318 are the normative account model. No /setup, codes or MCP account creation. Run the real dashboard/BFF/Platform/App/D1 end-to-end journey and keep deterministic UI mock evidence distinct from hosted proof. Acceptance defects route to the smallest owning follow-up, not to broad changes here.
