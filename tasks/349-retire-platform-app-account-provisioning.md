# Task 349 — Retire Platform App-Account Provisioning, Keep Auth Runtime Inputs

**Status:** Queued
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

- [ ] Platform App-user status/create/reset routes and service cannot be called and no replacement admin proxy/tool exists;
- [ ] obsolete signing/invocation/new-runtime verifier plumbing and dead contract consumers are removed;
- [ ] session root, exact Working/Live derivation, origin/DB support and human/Project/preview security remain unchanged;
- [ ] no replay or weakening of exact legacy candidate inspection is introduced;
- [ ] retained generic assertions are mapped into current tests, with real HTTP absence and runtime proofs;
- [ ] focused/affected/fresh gates, active docs and residue inventory are complete.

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
