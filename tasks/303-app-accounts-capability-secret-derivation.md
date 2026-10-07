# Task 303 — App Accounts Capability and Auth-Secret Derivation

**Status:** Queued — execute after Task 285.
**Priority:** P0
**Parent:** [278 — App Authentication Beta Plan](278-app-authentication-recipe.md)
**Successor:** [304 — Working App Auth Runtime Bindings](304-working-app-auth-runtime.md)

## Goal
Add durable Accounts capability truth for App and one platform-owned deterministic secret-derivation primitive for generated-app Better Auth.

## Scope
Durable capability metadata + config/secret ownership + pure derivation helpers only.
No App source changes, no Sandbox injection, no production publisher changes.

## Capability schema
Add to immutable template versions and Projects:
```text
accounts_enabled boolean not null
```

Locked defaults:
```text
App v1      true
starter v1  false
starter v2  false
Basic       false
Website     false
Game        false
```

Project creation copies accounts_enabled from selected immutable template version exactly once.
Existing Projects backfill false unless the no-App-usage precondition proves there are no App Projects to migrate; do not infer from source.

Do not add an Accounts enable API/tool in beta.

## Root secret
Add one platform-only configuration secret:
```text
VIBEEASY_APP_AUTH_ROOT_SECRET
```

Owner: existing CONFIG_CONTRACT / platform_secret path.
Requirements:
```text
minimum 32 bytes of high-entropy secret material
never projected to Auth Worker/dashboard/MCP/browser
never logged/telemetry-tagged
required only for environments where generated App auth is supported
```

Do not reuse platform BETTER_AUTH_SECRET.

## Derivation
Implement one pure owner, e.g. `generated-app-auth-secret.ts`, using Web Crypto HKDF-SHA-256.

Exact derivation:
```text
IKM  = UTF-8 VIBEEASY_APP_AUTH_ROOT_SECRET
salt = UTF-8 "vibeeasy-app-auth-v1"
info = UTF-8 "working\0<internal-project-id>"
or     UTF-8 "live\0<internal-project-id>"
length = 32 bytes
output = base64url without padding
```

Validate canonical internal Project identity before derivation.

Guarantees:
```text
same project+target → stable
different project → different
working vs live → different
root change → different
```

Do not persist derived secrets.

## Public contract
ProjectResource may expose:
```text
accounts_enabled: boolean
```
if needed by dashboard creation/settings logic.
Never expose secret material/derivation version.

## Testing
Prove PostgreSQL capability defaults/copy semantics plus deterministic HKDF vectors and environment separation.
Assert no config projection sends root secret to browser/dashboard/Auth Worker.

## Acceptance criteria
- [ ] App v1 accounts_enabled=true;
- [ ] other beta starters false;
- [ ] Project copies capability at creation;
- [ ] root secret has one canonical config owner;
- [ ] HKDF derivation matches exact locked algorithm;
- [ ] Working/Live secrets differ;
- [ ] no derived secret persisted/exposed;
- [ ] full deterministic gate passes.

## Stop condition
Stop when capability truth and derivation primitive exist. Do not inject secrets into customer runtimes yet.

## Completion report
```text
Schema/migration:
Capability defaults:
Config owner:
HKDF implementation:
Test vectors:
Projection/no-leak proof:
Full gate:
Deviations:
```