# Task 304 — Working App Auth Runtime Bindings

**Status:** Complete by explicit human acceptance — 2026-10-07. Review binding-scope fix, deterministic gate and focused native proofs passed. Human waived the remaining full-native aggregate gate after reporting a Docker resource increase/restart. Task 305 is next.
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
- [x] generated Worker receives only the intended Platform auth bindings; generic Vite process environment is not promoted wholesale into Worker bindings;
- [x] full deterministic gate passes after the review fix; focused native proofs accepted and full-native aggregate requirement waived by explicit human direction on 2026-10-07 (not an aggregate pass).

## Stop condition
Stop when Working runtime can securely host Better Auth. Do not change production publication or App source.

## Post-implementation review gate — 2026-10-07

**Closeout override:** The human explicitly accepted the passing individual
proofs and instructed completion/moving on after reporting a Docker resource
increase and restart. This supersedes the full-native completion requirement
below. Preserve the original review requirement and all failures as historical
evidence; do not report the interrupted/failed aggregates as green.

A deep review was performed after the implementation reached a green normal aggregate.

### Review verdict

Keep the following implementation decisions:

~~~text
Project Accounts capability from authorized PostgreSQL source
→ derive Working secret from Task-303 HKDF owner
→ exact canonical preview origin from existing hostname helpers
→ managed dev role only

Platform → native supervisor
→ derived key transferred through bounded stdin
→ key absent from argv and durable role records
→ key present only in the managed dev child/process tree

managed role identity
→ opaque SHA-256 identity over derivation version + exact origin + derived key
→ changed capability/root/origin retires the old role before readiness

checkpoint resume
→ rederive the same current Working auth inputs
~~~

The review found no reason to replace the stdin transport, runtime identity, literal log-redaction boundary, missing-root-before-Sandbox behavior, or source/capability ownership.

Cloudflare's current Container execution contract passes only explicit process environment (plus PATH) and supports stdin, so the secret transport is appropriately narrower than argv/durable-file transport:

https://developers.cloudflare.com/containers/guides/execute-commands/

Cloudflare also confirms that Workers using compatibility dates on/after 2026-08-04 already receive Node.js compatibility/AsyncLocalStorage behavior. The App compatibility date is 2026-09-18; do not add redundant nodejs_compat flags:

https://developers.cloudflare.com/workers/configuration/compatibility-flags/
https://developers.cloudflare.com/workers/runtime-apis/nodejs/asynclocalstorage/

### Required fix — narrow Vite → workerd binding projection

The current implementation sets:

~~~text
CLOUDFLARE_INCLUDE_PROCESS_ENV=true
~~~

on Accounts-enabled dev roles.

Cloudflare documents that this switch includes **every environment variable in the Vite process environment** as a local Worker variable. That is broader than Task 304's intended generated-App contract and currently makes non-secret VibeEasy process details such as PATH/HOME/PORT/VIBEEASY_D1_PERSIST_PATH/VIBEEASY_DASHBOARD_ORIGIN eligible to appear in customer Worker env.

Official behavior:

https://developers.cloudflare.com/workers/vite-plugin/reference/cloudflare-environments/
https://developers.cloudflare.com/workers/wrangler/configuration/

Cloudflare provides narrower supported mechanisms:

~~~text
Wrangler secrets.required
→ loads only declared secret names from process.env for local development

Cloudflare Vite programmatic config.vars
→ projects explicit non-secret Worker vars
~~~

Official:

https://developers.cloudflare.com/workers/wrangler/configuration/#secrets
https://developers.cloudflare.com/workers/vite-plugin/reference/programmatic-configuration/

#### Locked correction

Do not change the Platform → Sandbox secret transport.

Instead:

1. In `apps/platform/src/sandbox/processes.ts`:
   - keep `BETTER_AUTH_SECRET` and `VIBEEASY_APP_ORIGIN` in the managed Vite process environment;
   - **remove** `CLOUDFLARE_INCLUDE_PROCESS_ENV=true`;
   - do not add a broad replacement environment-import flag.

2. Update the Task-304 synthetic Vite/workerd auth fixture so its source declares the exact future generated-App contract:

   `wrangler.jsonc`:

   ~~~json
   "secrets": {
     "required": ["BETTER_AUTH_SECRET"]
   }
   ~~~

   Vite Cloudflare plugin configuration:

   ~~~ts
   const appOrigin = process.env.VIBEEASY_APP_ORIGIN;
   if (!appOrigin) throw new Error("VIBEEASY_APP_ORIGIN is required");

   cloudflare({
     // preserve the fixture's existing persistence configuration
     config: {
       vars: {
         VIBEEASY_APP_ORIGIN: appOrigin,
       },
     },
   })
   ~~~

   Adapt this to the fixture's existing config composition without duplicating the Cloudflare plugin or losing D1 persistence behavior.

3. The auth fixture must prove the Worker receives:

   ~~~text
   BETTER_AUTH_SECRET
   VIBEEASY_APP_ORIGIN
   ~~~

   and does **not** receive Platform/dev-process-only keys such as:

   ~~~text
   PATH
   HOME
   PORT
   GIT_TERMINAL_PROMPT
   npm_config_store_dir
   VIBEEASY_D1_PERSIST_PATH
   VIBEEASY_DASHBOARD_ORIGIN
   CLOUDFLARE_INCLUDE_PROCESS_ENV
   ~~~

   Do not assert that arbitrary customer-defined Wrangler vars are absent; only prove VibeEasy process environment is not promoted implicitly.

4. Preserve the existing native stdin/env/argv/record/log-redaction proof unchanged except for removing expectations tied to `CLOUDFLARE_INCLUDE_PROCESS_ENV`.

5. Task 306 must mirror this exact generated-App source contract when App v1 is mutated:
   - `wrangler.jsonc` declares `BETTER_AUTH_SECRET` in `secrets.required`;
   - `vite.config.ts` projects only `VIBEEASY_APP_ORIGIN` as a programmatic public var;
   - it must not reintroduce `CLOUDFLARE_INCLUDE_PROCESS_ENV`.

Do not write `.env` or `.dev.vars` files from Platform.

Do not put the secret in Wrangler `vars`.

Do not make the public origin a secret binding.

### Validation required after the fix

The handoff evidence immediately before this review is valid baseline evidence and must remain recorded:

~~~text
corepack pnpm check
→ 27/27 tasks
→ 1,739 tests
→ retry zero

corepack pnpm test:native
→ 62/62 tests
→ database 9/9
→ foundation 53/53
→ all 17 native I/O tests
→ zero owned-resource residue
~~~

Pre-review native log:
~~~text
/private/tmp/task304-native-scoped-full.log
~~~

Pre-review deterministic log:
~~~text
/private/tmp/task304-check-final5.log
~~~

Because the review fix changes the Vite/workerd binding projection, rerun after the fix:

~~~bash
corepack pnpm check
corepack pnpm test:native
~~~

No timeout increases, retries, worker-count changes, relaxed assertions, or deleted pre-existing D1/native cases.

Task 304 is complete only when both post-fix gates are green.

### Historical native investigation

Retain all existing earlier failure/baseline evidence below. Do not rewrite it as an environment problem and do not claim a root cause that was never established.

The final pre-review aggregate proving 62/62 is the resolution of the acceptance gate at that revision; the earlier evidence remains useful history of how scoping was tightened.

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
- **Final deterministic confirmation:** after auth scoping, missing-root resumption ordering and fixture corrections, `corepack pnpm check` again passed all 27 tasks / 1,739 tests in 1m54.924s (`/private/tmp/task304-check-final5.log`). Documentation checks and `git diff --check` also passed. That statement described the earlier revision at that point in the investigation. A later normal aggregate passed 62/62 before the post-implementation review below; Task 304 now remains open only for the review-mandated binding-scope fix and its post-fix gates. Task 305 has not been promoted.
- **Native gate investigation:** the final combined native run passed 8/9 database cases but failed the Accounts-disabled automatic-retirement recovery case at its unchanged 240,000 ms outer test deadline. Its automatic checkpoint was waiting on a prepared-marker `Files.readFile`; the inner 300,000 ms deadline eventually reported unknown outcome. Cleanup verified 23 owned creations and zero residue. An unchanged isolated reproduction completed its manual checkpoint (84,775 ms) and automatic checkpoint (55,120 ms), then reached the same outer deadline during cold source+D1 recovery; cleanup verified four owned creations and zero residue. These are distinct blocked phases, not evidence that the first uncertainty was resolved. Logs: `/private/tmp/task304-native-final.log` and `/private/tmp/task304-native-db-isolated.log`. No timeout, assertion, retry or concurrency setting was changed. The fixtures use local Docker/PostgreSQL/workerd/storage and offline package installation; external internet latency is not established as a cause. Final foundation proof and further native diagnosis remain open.
- **Foundation/baseline evidence:** final foundation run passed 40/53 tests, including the Working auth stdin/env/argv/record/split-log proof (14,751 ms) and all three existing starter D1/recovery cases. Thirteen failed: the new Better Auth fixture had a missing `parseProjectId` import; the twelve other failures involved existing deadline, process lifecycle and source-backup unknown outcomes. Corrected the import; the focused auth rerun then reached its unchanged 180,000 ms outer clock, so fixed phase receipts were added for diagnosis. Foundation cleanup verified 108 owned creations and zero residue; focused cleanup verified three and zero residue. A temporary checkout of pre-change HEAD, with a diagnostic image restoring the pre-change supervisor and unchanged pinned dependencies, reproduced the representative 1,500 ms remote-deadline failure (`Native outcome unknown after deadline`, 5,416 ms test), with three owned creations and zero residue. This confirms that representative failure on the baseline, not all native failures or their root cause. Logs: `/private/tmp/task304-native-foundation-final.log`, `/private/tmp/task304-native-auth-final.log`, `/private/tmp/task304-native-baseline-deadline.log`. Native helpers showed materially variable observed timings (approximately 0.5–1.6 seconds); clocks remain unchanged.
- **Final scoping and proof:** restricted auth stdin setup, the transfer await and end-of-stream redaction writes to processes receiving the key; ordinary commands retain their original launch/stream path. The phase-instrumented new auth fixture attributed one 180,000 ms timeout to source/D1 preparation (126,926 ms) followed by initial readiness, before warm/restart assertions. That synthetic Better Auth Worker uses a memory adapter, so its auth-only fixture now selects the existing immutable source-only Vite/workerd template with Accounts enabled and database capability disabled; all auth assertions and the 180,000 ms clock remain. No existing D1 test was changed or removed. The complete focused auth case passed (95,860 ms), with three owned creations and zero residue. Focused workspace/runtime tests passed 52/52. Latest native I/O run passed 11/17 (including auth transfer/redaction) and failed six existing cases; cleanup verified 34 creations and zero residue. A stronger comparison used untouched pre-task source with the exact prior passing image `sha256:3af1bd4755793657b74fc0ddd756838def0cb475b30bc437aaaa23934df10c7a`: 15/16 native I/O cases passed, one source-I/O deadline failed; 32 creations and zero residue. The old image's complete runtime scripts match pre-task HEAD byte-for-byte. A disposable network-disabled clock probe observed container time within the host measurement interval. None of these observations proved the cause of the broader failures at that point. A later normal aggregate passed the complete native gate 62/62; preserve this historical uncertainty rather than retroactively assigning a cause. Current scoped image: `sha256:b75e8bba35af5e2bb10767a0be995e9c3f597ce2c340cd32ba563298662550f8`. Logs: `/private/tmp/task304-native-auth-phases.log`, `/private/tmp/task304-native-auth-scoped.log`, `/private/tmp/task304-native-io-scoped.log`, `/private/tmp/task304-native-baseline-original-image.log`.
- **First failures/interruptions:** first deterministic run exposed an Accounts-enabled Project fixture without the newly required synthetic root; corrected that fixture and its exact capability expectation, then 10/10 focused PostgreSQL tests passed. Next run found an unchecked esbuild output index in fixture setup; added a fail-closed guard. During stdin transport tightening, one run used unsupported Container stdin `ignore`; corrected it to omitted stdin based on pinned types/runtime error. The failed native run verified owned cleanup. Two user interruptions left incomplete gates, not test passes; verified exact native fixture/proxy ownership before removal and retired the matching temporary image tags. Testcontainers cleaned its interrupted ephemeral PostgreSQL resources; persistent local PostgreSQL was preserved. A read-only Docker status approval review timed out once; its permitted retry succeeded. No timeout/retry/concurrency changes or failure weakening.
- **Research:** current [Sandbox 1.0 reference](https://developers.cloudflare.com/sandbox/reference/), [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/), [Vite Cloudflare environments](https://developers.cloudflare.com/workers/vite-plugin/reference/cloudflare-environments/), [env-loading changelog](https://developers.cloudflare.com/changelog/post/2025-08-08-dot-env-in-local-dev/) and [Better Auth options](https://better-auth.com/docs/reference/options) were checked against Sandbox 1.0.0, generated Container types, Vite plugin 1.57.0 and Better Auth 1.7.7. The Sandbox skills still describe pre-stable-1.0 APIs; current official docs and pinned types establish native argv exec/stdin/env behavior. Task intent is preserved. Documented process-env binding support is distinct from the observed actual native Vite/workerd proof.
- **Docs impact:** updated architecture.md, configuration.md and testing.md for capability authority, launch/env/pipe ownership, private runtime identity and the native Better Auth fixture's scope. No new config owner, public contract, App source, deployed resource or shared secret change.


## Final pre-review aggregate evidence — 2026-10-07

After the historical investigations above, the normal aggregate completed successfully before the review gate was added:

- `corepack pnpm check`: **27/27 tasks, 1,739 tests passed**, retry zero. Log: `/private/tmp/task304-check-final5.log`.
- `corepack pnpm test:native`: **62/62 tests passed** — database 9/9, foundation 53/53, including all 17 I/O tests. Duration 28m12s with no cache. Cleanup verified 24 database and 111 foundation owned creations with zero residue. Log: `/private/tmp/task304-native-scoped-full.log`.
- No timeout increases, retries, worker caps or weakened assertions were used.

This green aggregate supersedes the earlier task text saying native validation was unresolved, but it is now the **pre-review baseline**. The narrower Cloudflare binding-projection fix above must land and both gates must pass again before Task 304 is marked complete.

## Post-review binding correction — 2026-10-07

- Removed the broad process-environment import flag from managed dev launch. The Platform-to-supervisor stdin transport, private identity, redaction and ordinary exec environment remain unchanged.
- The synthetic auth source declares only `BETTER_AUTH_SECRET` in Wrangler `secrets.required` and projects `VIBEEASY_APP_ORIGIN` through the existing Cloudflare Vite plugin's `config.vars`, preserving persistence composition. The fixture rejects a missing origin. Its safe Worker inspection proves all eight review-listed process-only keys are absent; it does not restrict customer-defined Wrangler vars. Before testing Accounts removal, the fixture restores its original Accounts-disabled source configuration.
- Task 306 now requires the same exact source contract. Active architecture/configuration/testing docs describe the corrected boundary; the broad-import statement in historical implementation evidence above describes the pre-review revision only.
- Research rechecked current official Cloudflare Vite environment handling, programmatic configuration, Wrangler secrets and Workers best practices against pinned Vite plugin 1.57.0 and Wrangler types/source. Named required secrets load from process env automatically; explicit public vars merge through plugin configuration.
- Focused workspace/runtime tests: **52/52 passed**. Biome and `git diff --check` passed.
- Focused actual native Vite/workerd auth proof: **1/1 selected test passed**, 138.13 seconds including setup, with three owned creations and zero residue. Log: `/private/tmp/task304-post-review-auth.log`.
- Post-fix `corepack pnpm check`: **27/27 tasks, 1,739 tests passed**, retry zero, 2m1.646s. Log: `/private/tmp/task304-post-review-check.log`.
- First full post-fix `corepack pnpm test:native`: **60/62 passed**, database 9/9 and foundation 51/53, 25m56.856s. The corrected auth fixture passed in 94,063 ms. Cleanup verified 24 database and 111 foundation owned creations with zero residue. Log: `/private/tmp/task304-post-review-native.log`.
- Two unchanged existing cases failed: template-bootstrap preservation's `/workspace/project/unsaved` read reached its explicit 10,000 ms native deadline while waiting for Files control drain/exit; interrupted-write preservation reached its 30,000 ms outer deadline after the interrupted write was rejected, while reading retained content. Neither failure involved managed auth launch. These observations identify blocked phases, not a root cause.
- After verified cleanup, both cases passed unchanged in isolation: **2/2 selected tests**, 15.51s aggregate, five owned creations and zero residue. Log: `/private/tmp/task304-post-review-isolated.log`. A second unchanged normal aggregate compared normal scheduling with isolated behavior; no automatic retries or scheduling changes. Log: `/private/tmp/task304-post-review-native-confirmation.log`.
- Initial sandboxed native preflight could not access the Docker socket; the authorized Docker-access run above passed. No timeout, retry, worker-count or existing D1/native assertion changes.

## Human-accepted completion — 2026-10-07

- Human reported increasing Docker resources, requiring Docker to restart, and explicitly instructed that the passing individual proofs were sufficient to mark the task complete and move on. The full-native aggregate gate is waived by that direction. This does not establish the cause of earlier I/O deadlines or convert failed/incomplete runs into passes.
- The second normal-schedule comparison again passed the corrected auth fixture (85,775 ms), source-only recovery, shared Vite/D1 state and actual HMR. It reported a distinct existing DB-backed recovery failure with native Docker `Inspecting Docker exec failed with [404]` / `No such exec instance`; later source recovery emitted `workspace.unavailable`. The run was interrupted at human direction after 7m6.630s; no complete test aggregate is claimed.
- Stopped the exact owned Vitest process. Its interruption did not execute ordinary global teardown. Verified the four remaining run-owned main/proxy containers against exact creation-log names, IDs, image identities and creation times, removed them, retired only that run's UUID image tag, and verified zero owned residue. Persistent PostgreSQL and unrelated Docker resources were preserved.
- Completion evidence: post-fix deterministic **27 tasks / 1,739 tests**, focused workspace/runtime **52/52**, focused actual auth runtime **1/1**, unchanged isolated I/O reproductions **2/2**, and full-run database **9/9**. Full-native first run remains **60/62**; second run remains interrupted. No provider deployment or generated App source mutation.
- Updated task queue and parent: Task 304 complete by human acceptance; Task 305 is next. Docs impact: architecture.md, configuration.md and testing.md reflect narrow generated-Worker binding projection. Task 306 records the same future source contract.
