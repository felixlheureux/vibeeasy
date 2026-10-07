# Task 308 — Agent First-User Bootstrap-Code Tool

**Status:** Queued — execute after Task 307.
**Priority:** P0
**Parent:** [278 — App Authentication Beta Plan](278-app-authentication-recipe.md)
**Depends on:** Tasks 303–307.
**Successor:** [309 — Mutate Retained App v1 Artifact and Active Catalog](309-app-v1-auth-artifact-cutover.md)

## Goal
Allow an agent working on an existing App Project to issue the short-lived first-user setup code without ever handling the user's password.

## MCP operation
Add:
```text
projects.accounts.bootstrap
```

Input schema:
```text
project_id
target: working | live
email
name
```

Strict bounds/normalization:
```text
email trim + lowercase, bounded
name trim, bounded
target exact enum
```

Do not accept password, role, admin flag, expiry, custom secret or URL.

## Authorization/capability
Require `projects:write` and active Project membership.
Project must have `accounts_enabled=true`.

Consequence:
```text
target=working → DURABLE_DEVELOPMENT_WRITE or the narrowest existing capability-write class
target=live    → PRODUCTION_WRITE
```

If manifest cannot vary consequence by input under current architecture, split working/live tools only if required by truthful host policy; otherwise choose the stricter truthful class and document it. Do not leave this open in implementation: inspect manifest capability first and use the smallest truthful design.

## Code generation
Reuse Task 303 derived target secret and Task 278 exact HMAC protocol.

Return:
```text
setup_code
expires_at
target
email
name
instructions
```

Instructions must tell the human to open the target app's `/setup` page, paste the code, and choose their password there.

Do not return a signed URL containing the setup code.
Do not put code in query parameters.

## Target preconditions
Working target:
```text
Project Accounts enabled
Working canonical origin known
no need to wake workspace just to issue code
```

Live target:
```text
confirmed current Live deployment exists
Project Accounts enabled
canonical Live URL known
```

Do not claim the target has zero users; the generated App enforces that authoritatively.

## Retry/idempotency
Same project/target/email/name in same 10-minute bucket returns same code.
Safe retry.
No durable row/provider mutation.

## Security
Setup code is secret capability material:
```text
never telemetry/log
never ProjectResource
never PROJECT.md
never dashboard analytics
```

Model-visible tool output necessarily contains it because the user must transfer it, but result must warn not to share it beyond the intended first-account setup.

## REST parity
Add REST equivalent only if current public-contract parity rules require it; it must remain agent/user-authorized and never expose password handling.

## Tests
Prove normalization, target separation, expiry timestamp, deterministic same-bucket retry, different target code, accounts-disabled rejection, Live-without-current rejection, no provider/Sandbox wake, no secret/log leakage, MCP content-only rendering.

## Acceptance criteria
- [ ] agent can issue Working and Live setup codes;
- [ ] password is impossible in schema;
- [ ] codes use exact target-derived secret/protocol;
- [ ] retry is deterministic/safe;
- [ ] no Sandbox/provider mutation occurs;
- [ ] Live target requires current release;
- [ ] code excluded from logs/telemetry;
- [ ] tool description gives clear human setup instruction;
- [ ] full MCP/AX/deterministic gates pass.

## Stop condition
Stop when agent can bootstrap first-account setup safely. Do not create the user from Platform/MCP.

## Completion report
```text
Tool/schema:
Consequence classification:
Target preconditions:
Code generation:
Retry semantics:
No-wake/provider proof:
Secret handling:
AX/content rendering:
Tests:
Deviations:
```