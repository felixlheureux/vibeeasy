# Task 303 — App Accounts Capability and Auth-Secret Derivation

**Status:** Complete — 2026-10-07. No deployment or runtime injection.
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
- [x] App v1 accounts_enabled=true;
- [x] other beta starters false;
- [x] Project copies capability at creation;
- [x] root secret has one canonical config owner;
- [x] HKDF derivation matches exact locked algorithm;
- [x] Working/Live secrets differ;
- [x] no derived secret persisted/exposed;
- [x] full deterministic gate passes.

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
## Implementation and completion evidence — 2026-10-07

- **Schema/migration:** additive `0016_nosy_sabretooth.sql` plus generated Drizzle snapshot/journal. Both capability columns are non-null with false defaults. Every historical Project remains false, including active/archived App selections; no no-App-usage assumption or source inference is needed. Under the migrator transaction/catalog lock, the immutable-template trigger is temporarily disabled only to set retained App v1 true, then restored. Applied migration 0012 and all retained source artifacts are unchanged. Re-running schema generation reports no changes.
- **Capability defaults:** App v1 true; retained starter v1/v2 false. Basic/Website/Game are not yet catalog entries; real PostgreSQL inserts prove their default metadata false. ProjectsService copies the selected immutable version value in its existing creation transaction. Concurrent keyed creation, keyed/natural replay after an actual starter activation change and restored template immutability passed. No Accounts enable API/tool is added. Public ProjectResource remains unchanged because this task has no dashboard consumer.
- **Config owner:** CONFIG_CONTRACT owns optional Doppler `VIBEEASY_APP_AUTH_ROOT_SECRET`, with only `platform_secret` destination. The existing secret loader validates configured values using one shared byte-length validator and preserves exact UTF-8 IKM. Absence is allowed for environments without App auth; a later App runtime consumer must require it. Entropy comes from secure generation, not a length heuristic. Empty, whitespace-only and under-32-byte values fail with a fixed message containing no value. Doppler template and local/config docs are updated; no actual shared secret was changed.
- **HKDF implementation:** one internal Projects module uses non-extractable Web Crypto HKDF-SHA-256 key material, exact salt and NUL-separated target/internal canonical UUIDv7 info, 256-bit output and unpadded base64url. No caching, persistence, logging, public projection or runtime injection.
- **Test vectors:** independent Node `hkdfSync` vectors passed in actual local workerd: working `Wub1KlQzk6VNVl0Kn95LdE2j_cGPxfooD0PjGIfAnb4`; live `h-fqO-bM_KCoa4XseTO7d4sRdb7nwZ-J3WPolzyo2dU`, using synthetic root `0123456789abcdef0123456789abcdef` and Project UUID `01995b6f-0000-7000-8000-000000000004`. Stable repeat, different Project/root/target, exact whitespace preservation, canonical identity and target rejection passed.
- **Projection/no-leak proof:** config tests assert root only enters Platform secret projection and is absent from Auth, Wrangler child and OpenTofu projections. Contract destination/forbidden-destination assertions cover dashboard/browser/MCP/Dispatch/cloud-test/infra. Browser config and dashboard generator were inspected and retain their explicit public-only projections. Public Project results expose neither capability nor secret/derivation data. No derived-secret database field exists.
- **Focused checks:** config 33/33; workerd crypto 2/2; PostgreSQL capability/backfill and DB-capability regression 2/2; final PostgreSQL Accounts and fresh migration-schema checks 2/2. Static repository checks and `git diff --check` passed.
- **Full gate:** final `corepack pnpm check` passed 27/27 tasks, 1,735 tests, retry zero. Platform integration passed 446/446 and local Worker passed 65/65. Typechecks, builds, real starter D1 restart proof and static checks passed. Existing lint warnings remain. Log: `/private/tmp/vibeeasy-task303-check-final.log` (ephemeral local evidence).
- **First failures preserved:** sandboxed first attempts could not access Docker/bind local workerd ports; approved local test execution resolved that prerequisite. The first Accounts test asserted the underlying PostgreSQL message on Drizzle's wrapper instead of its cause; corrected to assert the actual immutable-trigger cause. First full gate failed the existing literal migration-count assertion (16 vs new 17); updated for the additive migration and proved the unchanged fresh-schema invariants. No timeout/retry/worker-limit changes.
- **Research:** checked [Cloudflare Web Crypto support](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/) and [W3C HKDF operations](https://www.w3.org/TR/webcrypto/#hkdf-operations), plus pinned generated Worker types and runtime (Wrangler 4.147.0 / Miniflare 5.20261001.0-alpha). Documented HKDF/raw import/deriveBits support agrees with observed local workerd vectors. No Better Auth behavior or provider mutation is introduced.
- **Provider tests:** hosted/provider suites not run; this task changes durable internal metadata and pure local crypto only. No shared development migration, hosted deployment, customer runtime or App source change.
- **Docs impact:** updated architecture.md, configuration.md and local-development.md for capability authority, root projection and setup; queue and parent progress reconciled.
- **Deviations:** none; public capability exposure is optional in the task and deferred until a consumer needs it. Task 304 is next; parent 278 remains open.
