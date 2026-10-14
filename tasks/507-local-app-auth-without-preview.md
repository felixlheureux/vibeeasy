# Task 507 — Run authenticated local apps without a hosted preview origin

**Status:** Complete locally, 2026-10-14; coherent hosted rollout remains 513. **Priority:** P0. **Parent:** [505](505-hosted-preview-removal-plan.md). **Predecessor:** 506. **Final development acceptance:** [513](513-preview-removal-development-acceptance.md).

## Task-size gate

One dominant reviewable outcome with 2 coupled milestones and the failure model below. Follow [TEMPLATE.md](TEMPLATE.md) and [task-authoring.md](../docs/task-authoring.md); recheck the actual caller inventory before coding. Split additional independently mergeable outcomes rather than exceeding three milestones or creating a generic framework. Task 452 is in flight: do not edit, reopen or absorb its implementation or acceptance. Preserve concurrent commits and completed evidence.

## Goal

Make the managed local application and App authentication independent of hosted preview hostnames.

## Why now / dependency

CloudflareWorkspaceRuntime.workingAuth currently derives its canonical origin from buildPreviewHost even for agent-local testing. Removing PREVIEW_BASE_HOST first would break Accounts-enabled development. Follow [README.md](README.md) for execution order. All implementation children remain local until 513 publishes the coherent removal; no partial hosted cutover or compatibility bridge.

## Required context

Read root AGENTS.md, docs/README.md, TEMPLATE.md, parent 505 and the applicable owners: docs/configuration.md; docs/app-standard.md; docs/architecture.md; docs/external-dependency-research.md. Inspect current source and predecessor evidence; task paths are a starting map, not permission to overwrite newer correct code.

## Current implementation / starting map

- apps/platform/src/sandbox/ide-runtime.ts — workingAuth origin and role identity.
- packages/config/src/development-app.ts — existing DEV_SERVER_PORT and LOCAL_APP_ORIGIN.
- templates/app/src/server/{auth-origin,auth,env}.ts and templates/app/vite.config.ts — exact-origin admission and dev-only bindings.
- templates/app/tests/worker/local-auth.runtime.test.ts; apps/platform/tests/runtime/native/local-app-auth.runtime.test.ts — actual local auth proof.

**Known-good pattern:** Reuse LOCAL_APP_ORIGIN, Working/Live HKDF separation and explicit managed-process environment. Keep ordinary Better Auth signup/login/session behavior.

## Engineering-quality gate and proof obligations

- Origin/security → applicationAuthOrigin and canonical fixed local origin → real local signup/login/protected request plus forged-origin/forwarded-header rejection.
- Secret ownership → deriveGeneratedAppAuthSecret → same Project/Working derivation remains separate from Live; no root or derived key in public results/logs/source.
- Role lifecycle → existing input identity and managed restart → changed origin cannot reuse an incompatible old dev role.
- Config → existing browser-safe development-app owner → no caller origin override or environment-config duplicate.
- App-local development and production Worker execution are separate boundaries; validate both.
- Retain original useful failure/cause/phase and targeted secret redaction. Customer source/logs/screenshots remain untrusted; no provider secrets in public results.
- Follow docs/debugging.md: preserve first failure and actual serving revision, identify the owning clock and cheapest falsifiable check. Unknown cause never authorizes timeout increases, arbitrary sleeps or blind replay.

## Locked decisions / invariants

- Use the exact existing LOCAL_APP_ORIGIN for managed local auth. Do not repoint local development to the Live origin or expand trustedOrigins to arbitrary localhost hosts/ports.
- The current App artifact already admits the exact local origin. Reuse that working path here; 510 deletes the obsolete preview-proxy branch and regenerates authoring/bundled bytes together. Do not change authoring files without their mandatory artifact-parity update.
- Production remains HTTPS-only at its one published origin; dev-only local admission is not included in production bindings. Keep CSRF, sessions, cookie separation, rate limits, signup policy and protected-data checks.
- Retain VIBEEASY_APP_AUTH_ROOT_SECRET and per-Project Working/Live derivation unchanged. SANDBOX_ACCESS_SECRET is a different preview control secret; its retirement belongs to 511 after caller inventory.
- Ensure defaults to no app startup. Explicit local startup still uses one managed dev role and requires no external preview route.
- This child changes the managed runtime origin and its direct proofs, reusing the existing local-capable App artifact. 510 owns authoring/descriptor simplification and exact publication; no partial hosted rollout occurs before 513.

## Implementation decisions still open

Choose exact helper/file extraction, focused test names and routine UI composition where applicable after current-source inspection. These choices cannot change the product removal, no-compatibility requirement, source safety, trust model or stated environment scope.

## Scope

Local managed auth configuration and its existing App origin boundary proof. Shared source/DB recovery, production auth derivation, user credentials and new auth features are excluded.

Expected touch points are the starting owners above and their directly coupled tests/docs. Adjacent exports/generated files may change only to complete this outcome. Unrelated implementation, in-flight 452 and completed acceptance records are excluded.

## External research questions

Verify pinned Better Auth baseURL/trustedOrigins, cookie and CSRF behavior and the pinned Vite/Cloudflare forwarded-header shape. Start with https://www.better-auth.com/docs/reference/options and https://www.better-auth.com/docs/reference/security; use installed source/types to distinguish guarantees from observed proxy behavior. Do not enable dynamic wildcard origins to avoid the work.

Record exact pin/runtime, official source, supported mechanism, guarantee versus observation, whether the assumption remains valid and its implementation consequence. If no external mechanism changes, say so; do not manufacture a research or provider exercise.

## Implementation playbook

### Milestone 1 — Use one fixed local development origin

**Deliverable / implementation:** Replace preview-host construction in managed auth, remove dead imports and update role identity through the existing versioned input mechanism. Reuse the current exact-local admission and dev bindings; do not create a second auth path or relax production separation.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Run origin/security tests, including direct invalid/foreign Origin and forged forwarded headers, before native/browser proof. Fix a red boundary before the next milestone.

### Milestone 2 — Prove authenticated local execution and production separation

**Deliverable / implementation:** Exercise real native workerd/D1 and browser signup/login/protected data/logout through localhost. Confirm changed input retires/restarts only the owned managed role. Exercise production-origin rejection of local/foreign requests and inspect final build bindings.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Use existing native/local-auth owners; do not count mocked Better Auth calls as session/CSRF evidence. Fix a red boundary before the next milestone.

## Failure / recovery cases

| Condition | Required result |
| --- | --- |
| Missing auth root for Accounts-enabled app | Precise existing configuration failure; no insecure fallback. |
| Forged Origin/host/forwarded headers | Reject before auth/session access; no alternate origin selection. |
| Old managed role has prior origin identity | Retire/restart through existing lifecycle; do not reuse incompatible auth. |
| Production receives local dev capability | Reject/make packaging fail; never admit localhost in Live. |

## Tests and verification ladder

From the repository root with the documented Node/pnpm and native/DB prerequisites, inspect the current scripts and begin with:

~~~bash
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/local-app-auth.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime tests/runtime/working-app-auth.runtime.test.ts
~~~

Inspect actual package scripts and template workerd runner before running selectors. Keep signup/session/cookie/CSRF proof at real workerd/D1 and native boundaries. 513 confirms matched hosted image/template behavior; 434 keeps its separate named-host image-consumption obligation.

These are current starting selectors, not permission to claim removed/new files exist or empty runs passed. Update commands after moving assertions. Use focused checks during debugging, then affected package checks, architecture checks for changed boundaries and docs:check. Run the required fresh corepack pnpm check on the final clean candidate; inspect actual CI triggers rather than claiming push ran tests. Real provider/host proof is separately owned by 513/434 as stated.

## Documentation impact

Reconcile the specific active docs listed in Required context in the same implementation diff as their owned behavior. Each changed contract has one authoritative document; link elsewhere. Planning is not deployed truth. Delete obsolete feature instructions at the assigned owner and repair incoming links; no legacy archive or backward-compatibility guide.

## Acceptance criteria

- [x] Managed local startup and auth derive no hosted preview origin and work with preview coordinates absent.
- [x] Real local signup/login/protected request/logout works with current Working D1.
- [x] Foreign/forged origins fail and production remains HTTPS-only without local capability.
- [x] Working/Live secrets remain separate and unexposed; changed role inputs cannot reuse stale auth.
- [x] Runtime docs and focused/fresh checks match; 510 deletes obsolete auth/bridge source and 513 owns matched hosted publication.

## Stop condition / non-goals

Stop when this outcome and its named proof are complete. No feature flag, legacy reader, compatibility alias, disabled preview implementation or replacement hosted preview. Retain on-demand local app execution, Chromium, source durability, production health checks and Project isolation. Do not pull future workspace/autosave changes into this task.

## Completion report

Use TEMPLATE.md's exact fields: Implemented; Engineering evidence (authoritative path, invariants/atomicity/concurrency, config ownership, applicable rules/proof, shortcuts avoided); Research (actual official source/pin and consequence); Tests (exact selectors/discovered cases/revision/results); Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations from task; Follow-ups intentionally not done. Also report Debug residues: removed / intentionally retained with reason / unresolved with exact safe next action. Update 505's ownership/assertion ledger and the queue only when evidence supports it.

## Implementation record — 2026-10-14

Authoritative path: CloudflareWorkspaceRuntime.workingAuth → existing managed-role auth identity/restart → existing App exact-local origin admission. Reuse LOCAL_APP_ORIGIN from config; advance identity to working-v4 so prior preview-origin roles cannot be reused. No source hydration, coordination, HKDF or production binding behavior changes. Template authoring/artifact changes remain 510.

Research: Better Auth 1.7.7 and drizzle adapter 1.7.6, Vite 6.4.3, Cloudflare Vite plugin 1.57.0 and Sandbox SDK 1.0.0. Official [options](https://www.better-auth.com/docs/reference/options) and [security](https://www.better-auth.com/docs/reference/security) support static baseURL/trustedOrigins and origin/callback admission. Installed cookie getter derives secure cookies from the static URL scheme; installed origin middleware enforces trustedOrigins. [Cloudflare Vite API](https://developers.cloudflare.com/workers/vite-plugin/reference/api/) supports development config.vars projection. Existing exact-local capability supplies these inputs; no upstream mechanism changes or wildcard trust. Native testing must observe pinned forwarding rather than infer proxy behavior from documentation.

Validation plan: focused composition and real App workerd/D1 security first, platform workerd next, then isolated native Chromium with existing immutable App artifact and cached image. Native question: does the actual managed runtime replace a prior-origin role and support real localhost sessions without preview coordinates? Mocks cannot prove process retirement, Vite forwarding or browser cookie acceptance. Target one owned Project/runtime; finally destroy only that compute and remove its verification profile/scripts. Keep all heavy runners sequential, deadlines unchanged, then fresh repository acceptance.

First native candidate passed 1/1 in 115.86s (112.12s test), three owned container creations and zero residue. Final type checks exposed only fixture typing: preview config is still required by generated Worker types until 511, and raw Cloudflare AUTH lacks the application Env's validated-token type. The native fixture now deletes preview properties and uses the established Env bridge from checkpoint-continuity tests. App adversarial headers use explicit string records. Platform and App type checks pass. Final native repeat asks whether entirely absent coordinates behave identically; same cached image/deadlines and exact owned cleanup, no concurrent heavy runner.

First App workerd run: 22 passed/1 failed because multiple callback checks in one case reached the unchanged real signup limiter (429). Isolated parameterized rejection cases retain real rate limiting and account-write assertions; rerun 34/34 passed. Focused runtime/workspace composition 77/77, missing-root platform workerd 1/1 and production upload-binding regression 1/1 passed.

Final native candidate passed 1/1 in 115.40s (111.44s test), three owned creations and zero residue, image sha256:d0635d18655601f5db5b4189a56c8bd76cdc804d762c74a0323cfb0d31500e7a. No image/template bytes changed. Before the fresh full gate: focused and real native invariants are green; the remaining question is repository-wide contract/type/lint/build regressions on this final candidate. No cheaper focused suite certifies all affected consumers. Run `corepack pnpm check` alone after fixture teardown; it owns temporary runner resources. CI is workflow_dispatch-only in .github/workflows/ci.yml; no push-triggered or hosted evidence is claimed.

First fresh gate: 29/30 tasks passed, then bundled-template parity rejected the changed App test file. The immutable App includes tests; changing its assertions was authoring/artifact drift even though runtime source bytes were unchanged. Preserve that invariant: restore the original template test bytes, move all 13 new managed-local checks into Platform-owned tests/app-auth/local-origin.runtime.test.ts, with a separate real App workerd/D1 fixture using the same cloudflareTest pattern. Platform test:worker runs it after the existing suite; affected typecheck includes it. No assertion or parity check is weakened and no artifact regenerated ahead of 510. Focused registry parity + moved real-workerd proof must pass before another fresh gate.

Moved fixture: 13/13 actual workerd/D1 cases pass; registry parity 7/7 passes; App template test file has no diff. Migration initially found a stale test-local variable (zero discovered, not counted as a pass), corrected before proof. Type boundary diagnosis: importing unchanged App into Platform's noUncheckedIndexedAccess project surfaced an existing App-source compiler mismatch; this is not a runtime defect or authority to modify the artifact. A dedicated project extends the existing App tsconfig and resolves its pinned Worker type library explicitly, with the repository's allowed TypeScript source-extension convention. Its typecheck and tooling typecheck pass. Architecture, docs and lint pass (existing lint warnings retained). No source safety or artifact assertion was removed.

Second fresh gate rationale: the first gate identified an actual artifact parity boundary; the final candidate now preserves template bytes and integrates the external fixture into ordinary Platform test:worker/typecheck. Focused parity, 13 real local-auth assertions and compiler owners are green. Run the same unmodified full gate alone to certify all callers after this coherent correction; no native rerun is required because native test/product bytes have not changed since the final 1/1 native proof.

Second fresh gate: 30/31 tasks passed, then root test-lanes ownership correctly rejected a new fixture missing from its enumerated config owners (362 other root tests passed). All 694 Platform unit, 538 PostgreSQL integration, 97 ordinary worker and 13 managed-App worker tests passed; no runtime defect. Add the actual app-auth config to the existing exhaustive one-owner and no-PostgreSQL-global-setup assertions, without changing discovery or coverage. Focused lane inventory/type checks before final acceptance. This is new failure evidence, not an unexplained broad repeat.

Focused lane ownership 7/7 and tooling typecheck pass with the actual fixture config included. Third full-gate rationale: exhaustive fixture discovery is now integrated and independently green; run the required fresh gate on the clean final candidate. No speculative runtime correction, timeout/worker-cap increase, test removal or provider replay was made.

## Completion report — 2026-10-14

**Implemented:** Managed Accounts-enabled development uses the config-owned exact LOCAL_APP_ORIGIN without preview coordinates. Working identity advances to working-v4; the managed role retires old inputs before readiness and reuses matching inputs. Added 13 Platform-owned real App workerd/D1 cases and migrated the existing native local-auth proof from preview proxying to actual local managed-runtime startup. No template authoring/artifact bytes changed.

**Engineering evidence:** Authoritative workingAuth → existing managed role lifecycle → unchanged App applicationAuthOrigin/Better Auth path. Existing Project coordination owns mutation/retirement; no new transaction, lease, replay or source authority. Root/HKDF Working/Live separation is unchanged; unit assertions compare both derived targets and opaque identity changes, checkpoint resume retains exact inputs, and missing root fails before Sandbox contact. Default ensure remains no-start. LOCAL_APP_ORIGIN remains the single config owner. Production upload metadata still contains exactly session secret plus Live origin; actual App production origin/cookie/ownership checks remain green. No wildcard origin, broad environment import, caller override, compatibility path or test/parity weakening.

**Research:** Exact pins and official Better Auth/Cloudflare Vite sources are recorded above. Static baseURL/trustedOrigins and cookie scheme behavior match installed source. Final native proof observes the actual pinned Vite/workerd/Chromium forwarding and cookie behavior. No external API or provider mechanism was changed.

**Tests:** Candidate based on HEAD 6d405136 plus the preserved working diff; Node 24.19.0 / pnpm 12.5.1. Commands from root:

- `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sandbox/runtime.test.ts src/sandbox/workspace.test.ts`: 77/77.
- `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/deployments/account-verifier-bindings.test.ts`: 1/1.
- `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/projects/templates/registry.test.ts`: 7/7, original template test bytes restored.
- `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.app-auth.config.ts`: 13/13 real managed-local signup/session/protected-data/logout/login and isolated adversarial inputs; included in ordinary test:worker.
- `corepack pnpm --filter vibeeasy-app exec vitest run --project worker tests/worker/local-auth.runtime.test.ts tests/worker/auth.runtime.test.ts`: initial extended fixture 34/34 after rate-limit isolation; assertions moved externally and original template tests preserved. Fresh gate reruns original App suite plus the 13 external cases.
- `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.runtime.config.ts tests/runtime/working-app-auth.runtime.test.ts`: 1/1, missing root.
- `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.sandbox-native.config.ts tests/runtime/native/local-app-auth.runtime.test.ts`: final 1/1, 115.40s suite/111.44s test, real prior-origin retirement/local-role reuse, browser auth/cookies/CSRF/protected rows and clean source; 3 owned creations, zero residue. Initial candidate also passed 1/1 with zero residue.
- `corepack pnpm exec vitest run --config vitest.root.config.ts tests/test-lanes.test.ts`: 7/7; exhaustive discovery includes the real fixture exactly once. Affected runtime/App/tooling/fixture type checks pass.
- Fresh `corepack pnpm check`: **32/32 successful, zero cache, 3m48.138s**; includes 694 Platform unit, 538 PostgreSQL integration, 97 Platform worker, 13 external App auth and 363 root tests, plus all other required package/build/static checks. Architecture/docs/lint and diff checks pass. Heavy native/full gates were sequential.

**Failure/recovery evidence:** First auth batch hit the real signup limiter; per-case database isolation fixes test framing without changing rate policy. First full gate preserved immutable artifact parity by rejecting edited template tests; all new cases moved to their external owner. Second full gate caught the missing exhaustive lane owner, now registered and focused-proven. Fixture typing errors and a stale migrated local variable were diagnosed at their owning boundary; no zero-test run counted as success. Final native and fresh full acceptance are green without changed clocks, retries or worker caps.

**Provider/cloud/AX evidence:** Real local Docker image/workerd/D1/Chromium only, exact cached image digest recorded above. No cloud deployment, external auth session, hosted cookie/preview claim or provider resource mutation. CI is manual-only; no push-triggered execution claimed.

**Docs impact:** configuration owns fixed origin/version; application standard and architecture describe managed-local auth and unchanged Live separation; testing documents external immutable-artifact-safe fixture ownership.

**Deviations from task:** New workerd assertions live in Platform's tests/app-auth instead of changing immutable template test bytes. Its separate runner/TypeScript project reuses the existing cloudflareTest pattern and App compiler settings; ordinary worker/type gates execute both owners.

**Follow-ups intentionally not done:** 510 removes obsolete preview-proxy/bridge authoring code and publishes matching artifacts. 511 removes preview config/control secret independently of App auth root. 513 owns coherent hosted publication, and 434 retains its image-consumption obligation.

**Debug residues:** Removed all exact task507 scratch logs after retaining bounded failure/result evidence here. Both native runs settled only owned resources and verified zero residue. No temporary probes, screenshots, bypasses, widened clocks or debug config remain. New fixture/config/compiler files are intentional permanent regression owners. Concurrent 506/452 work remains preserved. No unresolved task507 residue.
