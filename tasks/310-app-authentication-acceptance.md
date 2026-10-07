# Task 310 — App Authentication Working/Live Acceptance

**Status:** Queued — execute after Task 309.
**Priority:** P0
**Parent:** [278 — App Authentication Beta Plan](278-app-authentication-recipe.md)
**Depends on:** Tasks 303–309.
**Successor:** Task 287 Basic starter source under starter-family expansion.

## Type
Integrated acceptance. Architecture defects route to the smallest owning follow-up, then rerun.

## Goal
Prove authenticated App v1 end-to-end in real development infrastructure, including closed signup, first-user bootstrap, Working/Live secret isolation, user-owned data and session persistence.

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

## Scenario B — Working first user
Use real `projects.accounts.bootstrap(target=working,email,name)`.
Prove returned code can be entered on `/setup` with a password chosen only in browser.

Then:
```text
account created
session cookie host-only/HttpOnly/SameSite/Secure behavior correct for Working HTTPS
user enters protected app
logout/login work
```

Inspect logs/tool outputs to prove password never crossed MCP/Platform.

## Scenario C — two-user isolation
For deterministic App/Worker tests with signup temporarily enabled in test-only source fixture or using server test setup, prove two users cannot read/write each other's Notes.

Do not change production signup policy merely to create second Live test user.

## Scenario D — checkpoint/recovery
Create Working note/user session data, checkpoint, physically replace Sandbox, restore.
Prove Better Auth user + owned note persist in development DB checkpoint.
Session cookie may require re-login if browser/session timing changes; database identity must recover.

## Scenario E — first Live release
Checkpoint/release exact App.
Prove:
```text
Live candidate has distinct BETTER_AUTH_SECRET binding
exact Live origin binding
Working credentials/users are absent in Live D1
Working setup code fails on Live
Live login has no users initially
```

## Scenario F — Live first user
Issue `projects.accounts.bootstrap(target=live,...)`.
User completes `/setup` in Live with password entered only there.
Prove protected Notes and logout/login.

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
setup code absent except explicit MCP result supplied to user
provider settings mark secret without value
```

## Security/browser acceptance
Prove CSRF/origin behavior under Better Auth defaults/exact trusted origin, login forms on mobile/desktop, keyboard/focus, error states, and no open redirect in post-login navigation.

## Cleanup
Exact Project/provider fixture cleanup only after diagnostics.

## Acceptance criteria
- [ ] fresh App is login-protected;
- [ ] public signup closed by default and API-enforced;
- [ ] Working first-user bootstrap works without password in MCP;
- [ ] auth users/Notes recover with Working DB checkpoint;
- [ ] two-user ownership isolation passes;
- [ ] Working and Live secrets/users are isolated;
- [ ] Live first-user bootstrap works;
- [ ] subsequent release preserves Live auth/data;
- [ ] source-level signup enablement works when deliberately edited;
- [ ] no root/derived secret/password leakage;
- [ ] browser/security/full gates pass;
- [ ] owned cleanup verified.

## Stop condition
Stop when App v1 authentication is beta-ready. Do not add reset/email/social/2FA.

## Completion report
```text
Fresh App Project:
Working login/signup-closed proof:
Working setup tool/code:
Password boundary proof:
Session/cookie proof:
Ownership isolation:
Checkpoint/recovery:
Live secret/origin proof:
Working→Live data isolation:
Live bootstrap/login:
Subsequent release/session/data:
Signup-policy edit proof:
No-leak proof:
Accessibility/mobile:
Cleanup:
Full gates:
Failures retained:
```