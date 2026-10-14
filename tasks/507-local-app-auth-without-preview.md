# Task 507 — Run authenticated local apps without a hosted preview origin

**Status:** Queued, 2026-10-14. **Priority:** P0. **Parent:** [505](505-hosted-preview-removal-plan.md). **Predecessor:** 506. **Final development acceptance:** [513](513-preview-removal-development-acceptance.md).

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

- [ ] Managed local startup and auth derive no hosted preview origin and work with preview coordinates absent.
- [ ] Real local signup/login/protected request/logout works with current Working D1.
- [ ] Foreign/forged origins fail and production remains HTTPS-only without local capability.
- [ ] Working/Live secrets remain separate and unexposed; changed role inputs cannot reuse stale auth.
- [ ] Runtime docs and focused/fresh checks match; 510 deletes obsolete auth/bridge source and 513 owns matched hosted publication.

## Stop condition / non-goals

Stop when this outcome and its named proof are complete. No feature flag, legacy reader, compatibility alias, disabled preview implementation or replacement hosted preview. Retain on-demand local app execution, Chromium, source durability, production health checks and Project isolation. Do not pull future workspace/autosave changes into this task.

## Completion report

Use TEMPLATE.md's exact fields: Implemented; Engineering evidence (authoritative path, invariants/atomicity/concurrency, config ownership, applicable rules/proof, shortcuts avoided); Research (actual official source/pin and consequence); Tests (exact selectors/discovered cases/revision/results); Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations from task; Follow-ups intentionally not done. Also report Debug residues: removed / intentionally retained with reason / unresolved with exact safe next action. Update 505's ownership/assertion ledger and the queue only when evidence supports it.
