# Task 304 — Working App Auth Runtime Bindings

**Status:** Queued — execute after Task 303.
**Priority:** P0
**Parent:** [278 — App Authentication Beta Plan](278-app-authentication-recipe.md)
**Depends on:** Task 303.
**Successor:** [305 — Live App Auth Runtime Bindings](305-live-app-auth-runtime.md)

## Goal
Inject the exact generated-App Better Auth secret and canonical Working origin into the development runtime for Accounts-enabled Projects only.

## Runtime bindings
Accounts-enabled Working App receives:
```text
BETTER_AUTH_SECRET=<derived working secret>
VIBEEASY_APP_ORIGIN=https://prj-<payload>.preview.vibeeasy.dev
```

Use existing preview hostname contract helpers. Do not reconstruct hostname grammar ad hoc.

Accounts-disabled Projects receive neither binding.

## Injection boundary
Extend the authoritative dev-server role launch path, not global container startup env.
Secret must be passed only to the managed dev role process environment.

Do not write `.env`, `.dev.vars`, source files, prepared markers, logs or shell history containing the secret.

## Process identity / restart
Prepared/warm runtime correctness must account for auth runtime-input changes.
If Accounts capability or derived secret/origin identity changes, dev server must restart before readiness.

Do not include raw secret in fingerprints/markers; use a non-secret derivation/version marker if needed.

## Working origin
Origin must be exact selected Project canonical preview origin.
Do not trust request Host/X-Forwarded-Host.
Do not use dashboard origin.

## Exec boundary
Ordinary `workspace.exec` should not automatically receive BETTER_AUTH_SECRET unless it is executing the managed App dev/runtime path and current architecture explicitly requires it.
Do not broaden secret exposure to arbitrary agent shell commands.

## Testing
Prove Accounts-enabled dev role gets both values, disabled Project gets neither, raw secret absent from observable process/log/result surfaces, warm-path invalidation is correct, and App preview starts with Better Auth.

## Acceptance criteria
- [ ] Working auth secret is derived, not stored;
- [ ] only managed dev role receives it;
- [ ] exact canonical Working origin injected;
- [ ] Accounts-disabled Project gets no auth vars;
- [ ] warm/restart semantics are correct;
- [ ] workspace logs/results never expose secret;
- [ ] full deterministic/native gate passes.

## Stop condition
Stop when Working runtime can securely host Better Auth. Do not change production publication or App source.

## Completion report
```text
Injection owner:
Origin helper:
Secret exposure boundary:
Warm/restart behavior:
No-leak proof:
Native tests:
Full gate:
Deviations:
```