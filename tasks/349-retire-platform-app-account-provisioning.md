# Task 349 — Retire Platform App-Account Provisioning, Keep Auth Runtime Inputs

**Status:** Complete — source validated; not deployed (2026-10-08)
**Priority:** P0
**Parent:** [346](346-app-owned-authentication-simplification-plan.md).
**Depends on:** [347](347-app-owned-better-auth-source.md), [348](348-retire-dashboard-app-account-management.md).
**Successor:** [350](350-publish-app-owned-authentication-source.md); do not deploy intermediate mixed state.

## Task-size gate and goal

One removal outcome: VibeEasy no longer exposes or internally invokes a privileged application-user administration service. The service's direct routes, contracts, signer and runtime-only invocation hooks are one removal graph. Keep the ordinary App secret/origin support and all generic Project/deployment security. Three milestones maximum; no general runtime rewrite. If retiring a hook uncovers a separately useful behavior or a legacy-candidate migration requiring a new state model, preserve it and split that narrow prerequisite instead of expanding this task.

## Required context and exact starting map

Read parent 346, current architecture/code-boundary/configuration/testing/debugging guidance. Trace:

```text
apps/platform/src/http/api.ts
  import createProjectAccountsHttp; api.route('/v1/control-panel', ...)
apps/platform/src/project-accounts/
  http.ts, composition.ts, service.ts, targets.ts
  protocol.ts: ACCOUNTS_PATH, accountRequest, accountVerifier, signingKey
  cloudflare-runtime.ts and its test
apps/platform/src/deployments/live-app-auth.ts
  liveAppAuthResolver currently returns secret, origin, verifier
apps/platform/src/deployments/publication.ts
  LiveAppAuth.verifier and its publication/inspection consumers
apps/platform/src/projects/generated-app-auth-secret.ts
  deriveGeneratedAppAuthSecret — RETAIN
```

Search the actual repository for `ProjectAccountsService`, `createProjectAccountsHttp`, `accountRequest`, `accountVerifier`, `VIBEEASY_INTERNAL_ACCOUNTS`, `ProjectAccountTarget`, and the exact internal endpoint `/api/internal/accounts/first-user`. Follow imports into shared contract exports, managed Working process/Vite binding generation, Sandbox/coordinator forwarding, Live candidate binding builders/inspection and tests. Do not guess that every `accounts` or `auth` symbol belongs to this removal.

The private Platform routes currently use `/v1/control-panel/projects/:projectId/accounts/:target` and their create/reset suffixes. Fetch `http.ts` to enumerate exact methods and suffixes before writing negative tests. Do not conflate these routes with human `/v1/control-panel` Account/Security or ordinary Project capability metadata.

## Engineering-quality gate

**A/B — Authority and reuse:** remove the existing application-service path; do not substitute an HTTP passthrough, direct D1 password write, generic app-admin proxy or MCP bootstrap. Ordinary session authentication remains generated-App Better Auth, supplied with the same supported secret and origin. Shared Project authorization, canonical runtime roles and production publication remain their original owners.

**C — State and retry:** no user migration/reset occurs here. A removed route returns the canonical non-success/not-found response without side effects, including authenticated stale-client requests. Already-admitted cloud requests must settle or be inspected before rollout; deleting local code does not cancel deployed operations. Keep exact pending candidate reconciliation and all unknown-effect no-replay guarantees.

**D — Trust:** preserve VibeEasy Auth/OAuth, Project membership, private preview isolation and Platform cookie/header stripping. Remove only the independent Ed25519 provisioning signing domain. `VIBEEASY_APP_AUTH_ROOT_SECRET` ALSO derives ordinary session secrets: do not delete, rotate, print or broaden projection of this root. No customer code obtains Platform authority merely because a verifier is no longer generated.

**E — External facts:** verify actual pinned Working binding projection and WfP settings inspection/upload behavior before changing it. New candidates should not receive the obsolete verifier; an existing immutable candidate with that extra binding is not automatically corrupt. Exact stored candidate/artifact identity, expected binding names/types and replay receipts remain authoritative. Never 'fix' old inspection by ignoring all extra bindings or retrying upload blindly.

**F — Configuration:** keep `accounts_enabled`, DB applicability, existing auth-root contract, HKDF session derivation bytes, `BETTER_AUTH_SECRET`, `VIBEEASY_APP_ORIGIN`, cookie namespace and ordinary runtime policy. No new compatibility flag, timeout, CPU change, generalized capability configuration or secret environment. Remove only dead admin-protocol constants/types/export entries when the final consumer is gone.

**G — Owner/proof:** removed route -> actual Platform HTTP dispatch with no invocation; secret continuity -> unchanged deterministic derivation vectors and binding tests; Project/runtime boundaries -> existing real PostgreSQL/workerd tests; exact publication -> current inspector/fixture, not a mocked 'ready' boolean. No frontend redesign belongs here.

## Locked removal and preservation map

Remove:

- `createProjectAccountsHttp` route registration and its now-unreferenced service/composition/target-selection/protocol modules;
- Account status/create/reset DTOs and public exports dedicated solely to the retired dashboard feature, once 348 has removed the browser/BFF consumers;
- private account-only native forwarding/RPC/invocation methods and caller wiring, after confirming no generic operation shares them;
- verifier creation/projection for newly started supported simplified Working runtimes and new Live candidates;
- dedicated admin-protocol tests once the corresponding callable code is absent, replacing them with compact retired-surface denial tests and retained-runtime regressions.

Preserve:

- `projects/generated-app-auth-secret.ts`, root validation/configuration and existing Working/Live session-secret vectors;
- generic D1 dirty/activity tracking, checkpoint quiescence, writer fencing and authorization — the old service used them but did not own them;
- public Project capability fields and immutable template selection;
- actual preview cookie filtering and `vibeeasy-app` App cookie namespace;
- D1 export/import table/index/data/trigger correctness, native cache preparation, empty-body deployment control and obsolete `worker_name` removal fixes;
- candidate provenance, no-blind-PUT recovery, cancellation and prior active deployment serving behavior;
- human Account/Security APIs and existing MCP OAuth scopes/authorization, with no new password tool.

Current `LiveAppAuth.verifier?: string` is an optional input. Do not delete it and its historical inspector coverage mechanically if an unresolved candidate still requires the old expected contract. Prefer reconciling known operations before rollout and retaining only the smallest read-only legacy observation required by actual retained state. Such a temporary exception must identify its owner and retirement condition; no indefinite generic compatibility layer or functioning old account-administration service.

## Milestone 1 — Remove service and HTTP/contract reachability

Inventory exact routes, consumers and real tests. Remove route registration, unused service/target/status/mutation path and contract exports after confirming dashboard consumers are gone. For each removed API, test at the actual Hono composition that a stale human session, bearer caller and unauthenticated caller cannot obtain status or create/reset an App user. Assert zero runtime/provider invocation and no credential reflection. Normal canonical not-found middleware is sufficient; do not add a bespoke tombstone service.

Keep protocol exports temporarily only where current runtime composition still imports verifier generation for the next milestone. Do not delete a folder while silently stubbing its imports. This temporary intermediate is not a deployable feature state.

**Validate:** focused HTTP/contracts/type checks pass; retained human Account/Security and Project operations still use their ordinary owners.

## Milestone 2 — Remove account-only runtime support safely

Remove private account invocations from the actual Sandbox/coordinator/runtime interfaces and their caller composition; keep general secret/readiness/dirty-state capabilities. Remove new-runtime verifier construction and new-candidate verifier binding declaration, adjusting only exact consumers. Preserve root/secret derivation and public origin byte-for-byte.

Review current nonterminal deployments and old immutable binding shapes through the rollout inventory described in 350. No hosted mutations in this task. If the repository code cannot safely inspect an existing retained candidate after the removal, preserve the narrow exact observation until reconciliation or create a scoped prerequisite. Do not weaken tag/etag/artifact/DB/secret-type validation. A candidate created before this change must not be uploaded again just because its historical optional verifier field differs.

**Validate:** real workerd secret/origin projection for Accounts-enabled App and no auth projection for disabled Projects still pass; new input contains no verifier/signature endpoint; exact old-candidate inspection behavior is classified, not guessed.

## Milestone 3 — Complete deletion graph and regression ledger

Search for all original symbols across active code, generated types, tests and scripts. Delete dead tests/helpers and rehome any generic dirty-state/authorization/publisher assertion they contained. Historical tasks, immutable old artifacts and explicitly required read-only compatibility observations are legitimate remaining text, not candidates for global deletion. Record exact reasons for each remaining executable occurrence.

Run affected contracts/Platform and relevant native/runtime tests using their existing selectors. A native proof formerly dedicated to signed status may be removed with the feature, but its ordinary startup/secret isolation/host parsing/lifecycle assertions must remain in the correct retained owner. Update implemented architecture/configuration docs, remove temporary probes and inspect the final diff for accidental root/authorization removal.

## Failure/recovery cases

Old route hit -> canonical non-success, no internal call. Missing ordinary App root -> existing fail-closed runtime error remains; do not silently generate a replacement. Stale/unknown candidate -> exact inspect-first behavior, never reupload. Missing or mismatched regular auth/DB/origin binding -> reject. Existing public verifier binding -> explicitly classified immutable historical state, not a reason to reset data. Partial local deletion -> type/architecture failure before publication. Unsettled remote reset writer -> rollout blocked pending exact owner-approved resolution, not automatic fence clearing.

## Verification ladder

Inspect actual current test names/configuration; starting commands:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/platform test:worker
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
```

During diagnosis use specific existing/new files/titles for route denial, generated secret, binding and publication rather than all commands after every patch. Run native binding/lifecycle regression only where the changed runtime path needs it, with existing prerequisites and cleanup. Final gate executes freshly. No cloud deployment/provider writes here; 350 owns controlled rollout and 310 hosted acceptance.

## Acceptance criteria

- [x] Platform App-user status/create/reset routes and service cannot be called and no replacement admin proxy/tool exists;
- [x] obsolete signing/invocation/new-runtime verifier plumbing and dead contract consumers are removed;
- [x] session root, exact Working/Live derivation, origin/DB support and human/Project/preview security remain unchanged;
- [x] no replay or weakening of exact legacy candidate inspection is introduced;
- [x] retained generic assertions are mapped into current tests, with real HTTP absence and runtime proofs;
- [x] focused/affected/fresh gates, active docs and residue inventory are complete.

## Stop condition / non-goals

Stop at the coherent source removal graph. No shared deployment, old Project schema upgrade, root rotation, product timeout adjustment, generic compatibility framework or source catalog mutation.

## Completion report

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
Debug residues: removed / retained with reason and owner / unresolved:
```

## Implementation and validation record — 2026-10-08

Authoritative path: retire the existing API/service/native-effect graph; canonical
not-found middleware owns stale requests. PostgreSQL Project/candidate truth,
ProjectCoordinator/native fencing, generic preview dirty activity and checkpoint
quiescence retain their existing owners. Session HKDF bytes/root validation are
unchanged. No provider mutation, user migration, root rotation or deployment occurs.
Docs impact: architecture.md, code-architecture.md, configuration.md, testing.md.

Research: pinned Sandbox 1.0.0, Vite plugin 1.57.0, Wrangler 4.147.0 and Vitest
plugin 1.3.6; inspected current binding builders/settings parser and installed
Vite source. Official [WfP binding metadata](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/bindings/),
[Vite config API](https://developers.cloudflare.com/workers/vite-plugin/reference/api/)
and [Workers practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/)
confirm explicit upload metadata and narrow runtime projection. No pins changed.
Provider observations from prior candidate inspection remain unchanged evidence;
this task does not claim fresh hosted proof.

Legacy exception: Deployment owns `legacy-live-account-verifier.ts` and the deferred
`LiveAppAuth.legacyVerifier` read-only expectation, used only when inspecting an
existing historical binding. New upload/runtime paths never consume it. Exact
value/type/count, DB, secret type, origin, tags, modules and receipts remain checked.
Retire it only after Task 350 inventories and settles all retained old candidates;
no account signer, envelope or invocation remains.

Proof ledger:

- Remove-with-feature: account service/targets/HTTP/DTOs, Ed25519 request signer,
  private native status/mutation RPC and their dedicated replay/credential tests.
- Migrate: real Platform route denial to `retired-project-accounts.runtime.test.ts`;
  old settings inspection to publisher integration and exact workerd public-key vector.
- Retain: native Working startup/session/origin/privacy/warm reuse/root-change/
  checkpoint resume/disabled capability; unchanged session-secret workerd vectors;
  Project authorization, preview trust, maintenance dirty epochs, checkpoint fencing,
  cancellation, publication unknown effects and prior-active serving tests.
- Retained text: immutable App v1 artifact and obsolete hosted auth harness remain
  historical until Tasks 350/310; neither is an active provisioning implementation.

Costly-run checkpoint: focused PostgreSQL publisher and workerd HTTP/secret/
maintenance proofs answer whether deletion preserves actual dispatch/provenance,
not merely type compatibility. Native selection is the existing managed Better Auth
startup test only, using existing local image
`sha256:2c8c25f16a18a6a53fe7f05783e12e6d7c5bff0c6315ee2b7b4cb5749d212d7a`.
A unit fake cannot prove Vite/workerd secret/origin projection or native lifecycle.
Targets are owned local Testcontainers/native fixtures; existing teardown removes
exact containers/images/storage. All other native cases and hosted acceptance are
omitted from this focused run. Fresh full repository gate follows a credible clean
candidate; its normal lane/resource cleanup owns teardown.

First environment failures: sandbox denied Docker socket access and workerd
loopback listen (`EPERM`), before tests executed. Retry only with authorized local
execution permissions; no test/runtime timeout or retry policy changes. Platform
typecheck and focused upload/legacy-binding unit proof passed before broader runs.

Focused results: upload/legacy-binding unit 1/1; real PostgreSQL publisher 3/3
(including an existing legacy candidate inspected with GETs only); actual workerd
route/secret/legacy vector/HTTP/maintenance 25/25. Native managed Better Auth test
passed (99.67s test, 102.84s run); its four unrelated selected-file cases were
excluded by the title selector, not waived. Native cleanup verified three owned
creations and zero residue. Architecture and documentation checks passed.

Final-gate checkpoint: the coherent clean source graph and all material focused
boundaries now pass. Run fresh `corepack pnpm check` with the repository's uncached
normal task graph to detect cross-package contract/config/lane regressions;
smaller tests cannot establish that no dead contract/type consumer remains.
Local deterministic suites, Testcontainers, workerd, dashboard build and local
starter D1 fixture only; no deployment, cloud/provider writes or hosted acceptance.
Existing fixture teardown owns each resource. Temporary edit/context scripts
have been removed; retained diagnostics are bounded local test output only.

First full gate failed at one retained test consumer:
`deployment-publisher.integration.test.ts:361` compared complete Live auth objects,
including the newly deferred callback's function identity. All other 450 Platform
integration tests passed; 18/25 full tasks completed, zero cache hits. Hypothesis:
ordinary secret/origin and historical verifier bytes remain stable, while closures
are intentionally fresh. Focused correction compares those actual values, preserving
all original root/origin/target isolation and fail-closed assertions. No product patch,
timeout/retry change or weakened behavior is justified by function identity.

Focused diagnosis confirmed stable values: both publication integration files
passed 22/22 after the assertion migration. Fresh full-gate repeat is warranted
by this new evidence and completed correction; same uncached local scope and
owned cleanup, no broadened provider access or changed execution policy.


## Completion report

Implemented: retired Platform App-user routes/service/DTOs, request signer and
account-only native forwarding; new Working and Live runtime bindings contain no
provisioning verifier. Ordinary session root/derivation/origin, Project capabilities,
preview filtering, generic mutable activity and exact deployment truth are preserved.
Engineering evidence: canonical not-found dispatch and existing runtime/publication
owners, unchanged PostgreSQL/coordinator/native race and unknown-outcome models;
no replacement proxy, direct password writer, auth framework or provider retry.
Config ownership: existing auth-root validation and HKDF inputs unchanged; Working
role identity alone advances to `working-v3` to retire obsolete projections.

Research: current official WfP bindings/settings API, Vite config API, Workers
practices and [required-secrets changelog](https://developers.cloudflare.com/changelog/post/2026-03-24-secrets-config-property/)
checked against pinned adapter/plugin source. Required secrets still restrict
process-environment projection. No dependency/configuration upgrade was introduced.

Tests: final fresh `corepack pnpm check` passed **27/27 tasks, 0 cached**, 2m46.369s.
Included Platform typecheck, unit **587**, PostgreSQL integration **451**, Worker
**68**, Worker CLI **8**, root **308**, retained Auth/dashboard/contracts/config/DB/
dispatch suites, build/tooling checks, local starter D1 coherence, architecture,
docs, configuration scan and Sandbox parity. Focused native Working auth passed
with three owned creations and zero residue; unrelated native cases were not run.
Focused publication regression passed 22/22 after migrating the callback consumer.
Failure/recovery evidence: old routes deny every target/method/caller combination
with no capability invocation/reflection; missing session root fails before compute;
exact historical candidate inspection uses GET only, while changed/extra bindings
fail closed. Session vectors, root/target isolation and publication no-replay proofs pass.
Provider/cloud/AX evidence: no hosted/provider writes or deployment; 350 owns read-only
rollout inventory and coherent publication, 310 owns hosted signup/login acceptance.
Docs impact: updated architecture.md, code-architecture.md, configuration.md and
testing.md to describe the implemented retirement and narrow historical observation.
Deviations: no scope expansion. The task-authorized read-only legacy observation is
retained under Deployment until 350 inventories/settles every old candidate.
Follow-ups intentionally not done: immutable source publication, legacy Project
transition, root rotation, hosted deployment/acceptance; next executable is 350.
Debug residues: temporary edit/context scripts and owned test-output logs removed;
redacted first-failure diagnosis retained above as task evidence. No temporary
product logging, bypass, timeout override or scratch fixture remains. Native owned
cleanup is verified; no unresolved owned resource or cloud operation was created.
Tracked/untracked diff audit contains only intentional implementation/tests/docs.
