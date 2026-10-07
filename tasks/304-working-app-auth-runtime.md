# Task 304 — Working App Auth Runtime Bindings

**Status:** In progress — runtime bindings implemented; deterministic gate passed; native validation unresolved.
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
- [x] Working auth secret is derived, not stored;
- [x] only managed dev role receives it;
- [x] exact canonical Working origin injected;
- [x] Accounts-disabled Project gets no auth vars;
- [x] warm/restart semantics are correct;
- [x] workspace logs/results never expose secret;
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
## Implementation evidence — 2026-10-07

- **Injection owner:** the existing CloudflareWorkspaceRuntime consumes current PostgreSQL `projects.accounts_enabled` through WorkspaceSourceService, after the IDE's authorization/admission boundary. It invokes the Task-303 Projects-owned HKDF primitive for Working only. WorkspaceManager/startDevServer own managed dev launch; checkpoint resumption receives the same current Project context. Missing required root fails before Sandbox lookup. No production publisher or App source change.
- **Origin helper:** `buildPreviewHost(formatProjectId(...), PREVIEW_BASE_HOST, PREVIEW_HOST_PREFIX)` supplies the exact HTTPS Working origin. No request headers, dashboard origin or source-owned host grammar enter the selection.
- **Secret exposure boundary:** only the managed dev child/process tree receives BETTER_AUTH_SECRET/VIBEEASY_APP_ORIGIN. Finite native launch helpers carry exactly one 43-character derived key through bounded stdin pipes, without secret env, argv, files or role records. The Platform root never enters the container. Ordinary exec/install/migrations/semantic roles retain the existing explicit environment. CLOUDFLARE_INCLUDE_PROCESS_ENV is enabled only for Accounts dev roles so the pinned Vite plugin exposes process inputs as Worker bindings without platform-written `.env`/`.dev.vars` files.
- **Warm/restart behavior:** a private SHA-256 identity covers the derivation version, canonical origin and high-entropy Working key. Exact inputs reuse a live role; capability/root/origin changes quiesce the old role before launch/readiness. Source preparation markers never contain the key. Native role admission and read-only lost-response reconciliation require the expected identity; an uncertain launch is inspected, not blindly replayed. Checkpoint resumption rederives the key.
- **No-leak proof:** focused unit tests cover disabled/missing-root/exec boundaries and origin/root identity changes. Real PostgreSQL proves that runtime selection consumes Project capability rather than source/template inference. Native I/O exercises split stdout writes with an intervening HTTP request, checks redaction before durable rolling logs, scans process command lines/helper environments and durable role records, and verifies ordinary exec has neither auth value. The Vite/workerd fixture additionally scans source/cache/prepared/role files under fixed fixture bounds and inspects safe runtime results/logs. Same-container root commands/customer code are not an isolation boundary against deliberately reading or encoding their own App key.
- **Better Auth proof:** a synthetic Worker bundles repository-pinned Better Auth 1.7.7, uses its memory adapter only for initialization/session ingress, and runs through the actual managed Vite/workerd dev role. It exercises exact Worker bindings/origin, `get-session`, warm reuse, root-change restart, checkpoint resumption and capability removal. It does not claim generated App user/D1/login acceptance; those remain Tasks 306–310.
- **Full deterministic gate:** final `corepack pnpm check` passed 27/27 tasks and 1,739 tests with retry zero; Platform integration 446/446 and Worker 65/65. Typechecks/builds/static checks and actual starter D1 restart proof passed. Existing warnings remain. Log: `/private/tmp/task304-check-final4.log` (ephemeral evidence).
- **Final deterministic confirmation:** after auth scoping, missing-root resumption ordering and fixture corrections, `corepack pnpm check` again passed all 27 tasks / 1,739 tests in 1m54.924s (`/private/tmp/task304-check-final5.log`). Documentation checks and `git diff --check` also passed. Task 304 remains open on the full native gate; Task 305 has not been promoted.
- **Native gate investigation:** the final combined native run passed 8/9 database cases but failed the Accounts-disabled automatic-retirement recovery case at its unchanged 240,000 ms outer test deadline. Its automatic checkpoint was waiting on a prepared-marker `Files.readFile`; the inner 300,000 ms deadline eventually reported unknown outcome. Cleanup verified 23 owned creations and zero residue. An unchanged isolated reproduction completed its manual checkpoint (84,775 ms) and automatic checkpoint (55,120 ms), then reached the same outer deadline during cold source+D1 recovery; cleanup verified four owned creations and zero residue. These are distinct blocked phases, not evidence that the first uncertainty was resolved. Logs: `/private/tmp/task304-native-final.log` and `/private/tmp/task304-native-db-isolated.log`. No timeout, assertion, retry or concurrency setting was changed. The fixtures use local Docker/PostgreSQL/workerd/storage and offline package installation; external internet latency is not established as a cause. Final foundation proof and further native diagnosis remain open.
- **Foundation/baseline evidence:** final foundation run passed 40/53 tests, including the Working auth stdin/env/argv/record/split-log proof (14,751 ms) and all three existing starter D1/recovery cases. Thirteen failed: the new Better Auth fixture had a missing `parseProjectId` import; the twelve other failures involved existing deadline, process lifecycle and source-backup unknown outcomes. Corrected the import; the focused auth rerun then reached its unchanged 180,000 ms outer clock, so fixed phase receipts were added for diagnosis. Foundation cleanup verified 108 owned creations and zero residue; focused cleanup verified three and zero residue. A temporary checkout of pre-change HEAD, with a diagnostic image restoring the pre-change supervisor and unchanged pinned dependencies, reproduced the representative 1,500 ms remote-deadline failure (`Native outcome unknown after deadline`, 5,416 ms test), with three owned creations and zero residue. This confirms that representative failure on the baseline, not all native failures or their root cause. Logs: `/private/tmp/task304-native-foundation-final.log`, `/private/tmp/task304-native-auth-final.log`, `/private/tmp/task304-native-baseline-deadline.log`. Native helpers showed materially variable observed timings (approximately 0.5–1.6 seconds); clocks remain unchanged.
- **Final scoping and proof:** restricted auth stdin setup, the transfer await and end-of-stream redaction writes to processes receiving the key; ordinary commands retain their original launch/stream path. The phase-instrumented new auth fixture attributed one 180,000 ms timeout to source/D1 preparation (126,926 ms) followed by initial readiness, before warm/restart assertions. That synthetic Better Auth Worker uses a memory adapter, so its auth-only fixture now selects the existing immutable source-only Vite/workerd template with Accounts enabled and database capability disabled; all auth assertions and the 180,000 ms clock remain. No existing D1 test was changed or removed. The complete focused auth case passed (95,860 ms), with three owned creations and zero residue. Focused workspace/runtime tests passed 52/52. Latest native I/O run passed 11/17 (including auth transfer/redaction) and failed six existing cases; cleanup verified 34 creations and zero residue. A stronger comparison used untouched pre-task source with the exact prior passing image `sha256:3af1bd4755793657b74fc0ddd756838def0cb475b30bc437aaaa23934df10c7a`: 15/16 native I/O cases passed, one source-I/O deadline failed; 32 creations and zero residue. The old image's complete runtime scripts match pre-task HEAD byte-for-byte. A disposable network-disabled clock probe observed container time within the host measurement interval. None of these observations proves the cause of the broader failures; the native gate remains unresolved. Current scoped image: `sha256:b75e8bba35af5e2bb10767a0be995e9c3f597ce2c340cd32ba563298662550f8`. Logs: `/private/tmp/task304-native-auth-phases.log`, `/private/tmp/task304-native-auth-scoped.log`, `/private/tmp/task304-native-io-scoped.log`, `/private/tmp/task304-native-baseline-original-image.log`.
- **First failures/interruptions:** first deterministic run exposed an Accounts-enabled Project fixture without the newly required synthetic root; corrected that fixture and its exact capability expectation, then 10/10 focused PostgreSQL tests passed. Next run found an unchecked esbuild output index in fixture setup; added a fail-closed guard. During stdin transport tightening, one run used unsupported Container stdin `ignore`; corrected it to omitted stdin based on pinned types/runtime error. The failed native run verified owned cleanup. Two user interruptions left incomplete gates, not test passes; verified exact native fixture/proxy ownership before removal and retired the matching temporary image tags. Testcontainers cleaned its interrupted ephemeral PostgreSQL resources; persistent local PostgreSQL was preserved. A read-only Docker status approval review timed out once; its permitted retry succeeded. No timeout/retry/concurrency changes or failure weakening.
- **Research:** current [Sandbox 1.0 reference](https://developers.cloudflare.com/sandbox/reference/), [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/), [Vite Cloudflare environments](https://developers.cloudflare.com/workers/vite-plugin/reference/cloudflare-environments/), [env-loading changelog](https://developers.cloudflare.com/changelog/post/2025-08-08-dot-env-in-local-dev/) and [Better Auth options](https://better-auth.com/docs/reference/options) were checked against Sandbox 1.0.0, generated Container types, Vite plugin 1.57.0 and Better Auth 1.7.7. The Sandbox skills still describe pre-stable-1.0 APIs; current official docs and pinned types establish native argv exec/stdin/env behavior. Task intent is preserved. Documented process-env binding support is distinct from the observed actual native Vite/workerd proof.
- **Docs impact:** updated architecture.md, configuration.md and testing.md for capability authority, launch/env/pipe ownership, private runtime identity and the native Better Auth fixture's scope. No new config owner, public contract, App source, deployed resource or shared secret change.
