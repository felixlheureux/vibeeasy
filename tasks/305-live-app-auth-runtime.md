# Task 305 — Live App Auth Runtime Bindings

**Status:** Next executable P0 — Tasks 303–304 complete; Task 304 closed by explicit human acceptance on 2026-10-07.
**Priority:** P0
**Parent:** [278 — App Authentication Beta Plan](278-app-authentication-recipe.md)
**Depends on:** Tasks 303–304.
**Successor:** [306 — App v1 Better Auth Login/Session and User-Owned Notes](306-app-v1-better-auth-source.md)

## Goal
Publish Accounts-enabled User Workers with a separate Live Better Auth secret and exact Live origin, verified through Cloudflare Workers-for-Platforms settings.

## Bindings
Accounts-enabled Live candidate receives:
```text
BETTER_AUTH_SECRET = derived live secret
VIBEEASY_APP_ORIGIN = exact canonical Live URL origin
```

Use Cloudflare Workers-for-Platforms `secret_text` binding for `BETTER_AUTH_SECRET` and ordinary `plain_text` binding for the public `VIBEEASY_APP_ORIGIN`.

The implementation agent must verify the pinned upload/settings schema still names these binding types exactly before coding, but must not substitute plain-text secret publication or a different secret-storage architecture without a new task.

Accounts-disabled candidate gets neither auth binding.

## Publication metadata
Extend platform-owned binding construction; customer Wrangler config remains unable to select/override these values.

DB binding and auth bindings compose explicitly.
Do not use keep_bindings or inherit stale candidate bindings.

## Verification
After upload inspect provider settings and verify:
```text
expected DB binding when applicable
BETTER_AUTH_SECRET present as secret binding without value disclosure
VIBEEASY_APP_ORIGIN exact
no unexpected auth binding for Accounts-disabled candidates
```

Never read/echo secret value back from provider response.

## Stability
Derived live secret remains stable across normal releases for same Project/root secret, so Better Auth sessions survive candidate replacement.

Working secret is distinct and must never appear in production metadata.

## No build secret
Do not pass BETTER_AUTH_SECRET to deployment build compute. Better Auth secret is runtime-only.

## Testing/provider proof
Use deterministic metadata tests plus a real disposable WfP candidate if current provider acceptance infrastructure supports it.
Prove secret binding type, exact public origin, stability across two candidates, and absence from build/log/telemetry.

## Acceptance criteria
- [ ] Live secret distinct from Working;
- [ ] live binding is platform-owned and non-readable;
- [ ] exact canonical Live origin injected;
- [ ] candidate replacement preserves secret identity/session compatibility;
- [ ] Accounts-disabled candidate gets no auth binding;
- [ ] build compute never receives auth secret;
- [ ] provider inspection verifies binding without leaking value;
- [ ] full/provider gates pass.

## Stop condition
Stop when production candidates have secure auth runtime inputs. Do not mutate App source yet.

## Completion report
```text
Binding type research:
Publisher metadata:
Exact origin:
Stability proof:
Provider inspection:
No-build/no-log leak proof:
Tests:
Cleanup:
Deviations:
```