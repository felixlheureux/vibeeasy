# Task 305 — Live App Auth Runtime Bindings

**Status:** Complete — 2026-10-07. Secure Live runtime bindings, deterministic gate and disposable real WfP proof passed; no shared deployment or App source mutation. Task 306 is next.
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
- [x] Live secret distinct from Working;
- [x] live binding is platform-owned and non-readable;
- [x] exact canonical Live origin injected;
- [x] candidate replacement preserves secret identity/session compatibility;
- [x] Accounts-disabled candidate gets no auth binding;
- [x] build compute never receives auth secret;
- [x] provider inspection verifies binding without leaking value;
- [x] full/provider gates pass.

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

## Implementation and validation evidence — 2026-10-07

- **Binding type research:** current official [multipart metadata](https://developers.cloudflare.com/workers/configuration/multipart-upload-metadata/), [WfP settings API](https://developers.cloudflare.com/api/resources/workers_for_platforms/subresources/dispatch/subresources/namespaces/subresources/scripts/subresources/settings/methods/get/), [Workers secrets](https://developers.cloudflare.com/workers/configuration/secrets/), best practices and changelog checked against pinned Wrangler 4.147.0 upload implementation/types. Upload uses `secret_text`/`plain_text` with `text`; secret settings expose identity/type. The provider proof below establishes actual non-readable settings behavior separately from documentation/type declarations. No dependency or binding architecture substitution.
- **Publisher metadata:** DeploymentPublisher joins current PostgreSQL Project Accounts truth into the exact checkpoint/artifact read and invokes a narrow Live runtime-input resolver only when enabled. Missing/invalid root fails before provider contact/candidate claim. Platform composition supplies the existing root/domain owners; disabled Projects need neither root nor auth inputs. The existing upload metadata owner explicitly composes DB/auth/assets, rejects customer metadata and retains empty `keep_bindings`. Auth remains transient, outside PostgreSQL candidate receipts and R2 build descriptors/payloads. Single upload admission and read-only lost-response reconciliation remain unchanged.
- **Exact origin:** `productionApplicationUrl(formatProjectId(projectId), VIBEEASY_APPS_DOMAIN)` supplies the exact canonical HTTPS Live origin. No request Host, forwarded host, dashboard URL or customer Wrangler value participates.
- **Stability proof:** the existing HKDF owner derives only target `live`. Deterministic tests prove stable repeat, Working separation and root changes. The disposable provider fixture publishes Accounts-enabled first/replacement candidates for the same Project/root; both sign the same synthetic session challenge with identical HMAC output matching independent local signing. This proves runtime key continuity/session-signing compatibility, not actual Better Auth login/session acceptance; generated App source and user proof remain Tasks 306–310.
- **Provider inspection:** actual WfP settings prove the secret's name/type and absence of a readable `text` property without accessing its value, and exact public origin. Actual Accounts-disabled source-only candidate settings contain only assets. DB-backed and source-only Accounts-enabled candidates compose correctly. Deterministic inspection additionally rejects wrong secret type, incorrect origin, duplicate/unexpected auth bindings. Settings normalization discards secret values by identity/type before further validation; no secret comparison/readback is required.
- **No-build/no-log leak proof:** Accounts-enabled real PostgreSQL build proof retains the original secret-free build capability arguments. BuildRunner's container startup/exec use only PROJECT_SANDBOX_POLICY startup inputs; its stdin contains exact source SHA/limits/database applicability and no auth/root. Auth is resolved only downstream of the completed artifact. Publisher tests prove no auth key in artifacts/payloads/candidate records and fixed semantic error/cause messages when HTTP bodies or thrown transport errors contain a synthetic key. No auth input enters tags, durable receipts, Workflow payloads or telemetry. Fixture Worker returns only public origin and synthetic HMAC output, never key material; neither provider assertions nor ownership receipts print/store secrets. Customer application code has access to its own runtime secret; deliberately encoded/logged customer output is not a Platform isolation guarantee.
- **Focused tests:** final PostgreSQL builder/publication/wire suite passed 28/28. Final static checks passed. Logs: `/private/tmp/task305-focused-final2.log`, `/private/tmp/task305-static-final.log` (ephemeral local evidence).
- **Provider gate:** `corepack pnpm test:provider:wfp` passed 1/1 in 68.61s (65.98s test). Existing real D1 migration, exact publication/lost PUT, candidate health, KV activation/routing and retained-D1 reuse assertions passed alongside new auth assertions. Log: `/private/tmp/task305-provider.log`.
- **Full deterministic gate:** final `corepack pnpm check` passed 27/27 tasks, 1,743 tests, retry zero and no cache in 2m27.352s. Platform integration 450/450, Worker 65/65, typechecks, builds, actual starter D1 restart and all static checks passed. Existing warnings remain. Log: `/private/tmp/task305-check-complete.log`. Prior run passed all 1,743 tests, typechecks/builds and 26/27 tasks, then failed an existing turbo.json formatting mismatch. Applied only the formatter's whitespace correction; task graph/cache/concurrency semantics are unchanged. Full static checks then passed.
- **First failures:** sandboxed focused PostgreSQL preflight could not access Docker; approved execution passed. An early focused typecheck found a zero-argument mock incorrectly inspected as accepting a Project ID; typed the real resolver parameter. First full gate found provider-test import of Worker composition pulling generated Env types into tooling; extracted the narrow auth resolver into its own deployments module, with production composition and tests sharing that owner. No timeout, retries, worker caps or weakened assertions.
- **Cleanup:** provider teardown verified exact receipt/tag ownership and deleted all owned candidates, dispatcher, namespace, routing KV and D1, inspected provider absence and removed the private receipt directory. PostgreSQL fixtures use existing scoped cleanup. No shared deployment, database reset, retained App source or real Platform secret change.
- **Docs impact:** architecture.md, configuration.md and testing.md updated for Live input selection, binding ownership, build isolation and provider proof scope. Queue/parent updated on completion.
- **Deviations:** none. Actual Better Auth session continuity remains later App acceptance; this task stops at secure runtime inputs.

Task 305 is complete; Task 306 is next. Parent 278 remains open.
