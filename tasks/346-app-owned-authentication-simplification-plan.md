# Task 346 — Simplify Beta Authentication to an App-Owned Building Block

**Type:** Parent Plan — assign one child, not this file as a large implementation.
**Status:** Complete 2026-10-08 — children 347–350 and revised Task 310 passed; exact acceptance cleanup verified.
**Priority:** P0 auth prerequisite; preserve unrelated in-flight work and the separate testing-performance queue.
**Parent:** [278 — App Authentication](278-app-authentication-recipe.md).
**Inspected baseline:** `main` at `81fb8dac77e4a8c158c74d9ca15acf67b7589483`.
**Next auth executable:** [311](311-database-capability-recipe-standard.md).
**Final acceptance:** revised [310](310-app-authentication-acceptance.md), after children 347–350.

## Human decision — supersedes managed first-user product scope

VibeEasy supplies a tested, editable authentication building block, not an application-user administration service. The human accepted application-owned registration/login and removal of dashboard-managed first-user creation/reset. This is a **product-scope reduction**, not permission to weaken a still-exposed privileged operation.

For the newly published simplified App source:

```text
Human browser -> application's own signup/login -> Better Auth -> that App's D1
VibeEasy -> runtime, stable target secret/origin, Project isolation, persistence and deployment
Customer and their agent -> customized application authorization and optional extensions
```

Lock these decisions:

- Normal email/password registration is enabled by default for the **new simplified starter**, using the existing source-owned `PUBLIC_SIGNUP_ENABLED` policy. Anyone reaching an application's public registration surface can register an ordinary user. First registration conveys **no** admin role, Project ownership, elevated permission or verified-email claim. State this plainly; do not label the resulting Live application invite-only/private.
- Keep `/login`, `/signup`, logout, session-aware protected routes, per-user Notes and ordinary Better Auth safeguards. Existing source edits can close signup later, enforced server-side; closing signup does not remove already-created users.
- Remove VibeEasy Dashboard Project Settings credential creation/reset, its API/client/cache machinery, the Platform remote account-administration service/signer, and the new App's internal first-user/recovery endpoint and special schema. Do not replace them with a setup code, first-visitor claim, seed password, operator web endpoint or another custom bootstrap service.
- Keep stable `VIBEEASY_APP_AUTH_ROOT_SECRET` and its current **session-secret** derivation, separate Working/Live D1/secrets/origins, and `accounts_enabled` where it authorizes runtime support. The retired signing domain uses that same root: do not delete/rotate the root while deleting the Ed25519 provisioning path.
- VibeEasy human Account/Security, Auth Worker, OAuth/MCP authorization, Project membership, preview capability/cookie filtering and tenant isolation are **not** this feature and must remain.
- No managed forgot-password email, dashboard recovery, roles/invitations/social login/MFA or general user-admin UI in this cleanup. Standard Better Auth extension points may be documented; do not advertise configured email recovery when no delivery integration exists. App passwords never pass through MCP, LLM prompts, Platform account DTOs or diagnostics. Synthetic test credentials stay private to their fixture/browser.
- Keep current Better Auth/adapter/runtime pins. Do not use an upgrade, new auth framework or product timeout change as the simplification.

This specifically supersedes the closed-signup-plus-dashboard-enrollment target in parent 313 and Tasks 314–318. Their completed implementation/evidence remains historical fact, not work to reopen or erase. It does not approve optional Accounts enablement Task 320, authorize arbitrary production changes or declare an earlier failed cloud run passed.

## Why four executable children

The task-size contract requires separate reviewable changes for generated source, dashboard transport, privileged Platform/runtime removal and immutable-source distribution. No new generic framework or implementation epic is warranted.

| Order | Task | Outcome |
| --- | --- | --- |
| 1 | [347 — App-owned Better Auth source](347-app-owned-better-auth-source.md) | Simple registration/login source with no custom bootstrap/recovery protocol; test against fresh owned D1 without touching deployed customer databases. |
| 2 | [348 — Retire dashboard account-management UI/BFF](348-retire-dashboard-app-account-management.md) | Remove Project-user credential controls/calls while preserving VibeEasy Account/Security and Database Settings. |
| 3 | [349 — Retire Platform account-administration protocol](349-retire-platform-app-account-provisioning.md) | Remove privileged routes/service/signing/invocation; preserve ordinary session-secret/runtime and exact deployment/reconciliation behavior. |
| 4 | [350 — Publish simplified App source safely](350-publish-app-owned-authentication-source.md) | Keep App v1 by explicit human direction, clean old development Projects/resources, replace the unreferenced obsolete artifact with a guarded additive migration and prepare deployed acceptance inputs. |
| 5 | [310 — Revised Working/Live acceptance](310-app-authentication-acceptance.md) | Adapt and run application-owned signup/login, data isolation, recovery and Live continuity; no dashboard credential ceremony. |

Do not deploy intermediate steps against an active user environment. Green mergeable source changes are not permission for mixed-version deployment. Task 350 coordinates the eligible test/development rollout after the removal sequence and target/ownership preflight. Other in-flight Tasks 323–345 retain their scope. Within auth, no further obsolete Task-310 full-loop attempts should start; safely settle/cancel existing work and preserve cleanup receipts first.

## Preservation versus removal ledger

Every child records `feature/path -> retain | remove-with-feature | migrate`, affected tests and the negative proof that a retired privileged surface cannot still mutate data. Keep meaningful coverage for all retained behavior. Tests exclusive to deleted first-user/reset machinery may be removed **with the unreachable feature**, not merely skipped or weakened while its endpoint remains live. Do not keep dead implementations to satisfy obsolete test-count targets; do not report the smaller feature set as numerically identical coverage. Existing coverage thresholds/exclusions stay unchanged.

Preserve real regressions already fixed during 310 and `319-app-cold-start-acceptance-blocker.md`: exact retained dependency prefetch for Project/build images; `vibeeasy-app` cookie namespace and Platform-cookie stripping; schema/tables/indexes before imported data with triggers/views handled safely; foreign-key/trigger portability; empty-body deployment-control framing; removal of unused `worker_name`; exact candidate/metadata reconciliation; observed rate-limit/transport uncertainty. Do not reset Git to Task 306 or reverse unrelated fixes. There are two existing files numbered 319; use their **full filenames**, not ambiguous numeric links.

## Data and compatibility boundary

**2026-10-08 human override:** the platform is development-only. Keep App v1 and remove old development Projects and their resources; superseded artifacts may be removed. This overrides earlier preservation/version-increment instructions, without authorizing edits to applied migration history or unrelated resource deletion.

Do not assume the old zero-Project-reference condition still holds. Before rollout, inventory active/archived Project template selections, source checkpoints, published/in-flight candidates, DB identities and unresolved fixture receipts, without reading passwords or dumping user data.

- Inventory and remove the explicitly authorized old development Projects using exact durable ownership and terminal-operation checks. Do not rewrite their application source/data in place, rotate the auth root or delete unrelated human identities.
- Do not edit applied SQL. Use the existing pre-use zero-reference replacement pattern for App v1 only, with an additive migration that locks Project writers and validates the exact previous descriptor. Replace the obsolete App artifact; retain supported starter/acceptance inputs.
- A new standalone source baseline can omit bootstrap tables because it is used only for new databases. Any owner-requested upgrade of an existing App needs a separately scoped, tested data-preserving migration; this cleanup does not authorize a mass upgrade.
- Reconcile old candidates using exact recorded identity before owned deletion. Once no legacy candidates remain, remove their read-only verifier compatibility; obsolete bindings fail closed in future candidate inspection.

## Research and common execution rules

Read `AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/task-authoring.md`, `tasks/TEMPLATE.md`, `docs/debugging.md`, and relevant App/frontend/testing/configuration/deployment docs. Refresh current source and branch before implementation/writes.

Official sources reviewed 2026-10-08: [Better Auth Hono](https://better-auth.com/docs/integrations/hono), [email/password](https://better-auth.com/docs/authentication/email-password), [security](https://better-auth.com/docs/reference/security), [D1 import dependencies](https://developers.cloudflare.com/d1/best-practices/import-export-data/). They support ordinary App-owned handlers and retention of security/SQL guarantees; they do not certify this repository's pinned deployment. Children must check installed Better Auth 1.7.7/adapter 1.7.6 APIs and actual schema/runtime before coding. Preserve supported error/log handling rather than blindly replacing the factory with a short tutorial example.

Use a selected failing/new regression during diagnosis, affected checks after a coherent change, and one required fresh complete gate for the final child candidate. Hosted acceptance belongs to 310; no repeated full cloud loop after each edit. Record no-progress checkpoints and clean debug residues before final validation. Do not change timeout/retry/concurrency/CPU policy or run unrelated provider acceptance to make a removal green.

## Documentation and follow-on alignment

Each child updates active docs only when its implementation makes the old statement false. Distinguish still-serving legacy source from the new default. Use one concise shared-responsibility section in `docs/app-standard.md`, linked from generated README/AGENTS: VibeEasy owns the shipped foundation/platform isolation; the application owner and agent own modifications, business authorization, admission policy, dependency maintenance and optional verification/recovery. No generic 'agent makes it secure' disclaimer replaces a safe shipped example.

Before closing 350, reconcile still-queued recipe/creation work (`319-optional-authentication-recipe-plan.md`, 320–322, 296/299/302) and test-performance tasks that name retired first-user proofs. They must follow App-owned auth and must not reintroduce the deleted protocol. Keep their independent original scope and blocked decisions; update references/retained-feature test maps, not their completion status. Do not repurpose these files into new large implementation tasks.

## Stop condition / parent acceptance

Parent closes only after 347–350 and revised 310 are proven: new users register in the App, no privileged first-user special case/control-plane password management remains, retained security/persistence behavior passes, old data/artifact policy is honored, current queue/docs are coherent and no owned debug/resource residue is hidden. Missing hosted prerequisites remain explicit. No rollback of unrelated fixes, new security platform or additional product scope.

## Completion report

```text
Human scope implemented:
Children and exact revisions:
Retained / removed / migrated feature-test map:
New source version and unchanged legacy selections:
Root/Working/Live secret continuity:
Retired endpoint and new signup security evidence:
Local versus hosted acceptance:
Existing-data and pending-operation inventory:
Docs/queue/future recipe alignment:
Debug residues removed / retained with owner / unresolved:
Remaining narrow follow-ups:
```

## Parent closure — 2026-10-08

[Task 310 final evidence](310-app-authentication-acceptance.md#final-acceptance-evidence--2026-10-08) closes the current scope: fresh 27-task/1,776-test deterministic gate, complete two-test hosted file, ordinary signup/login, two-user isolation, populated physical source/D1 recovery, independent Live registration and two-release continuity, closed-policy and deployed retirement checks, exact cleanup. Tasks 347–350 retain their source/publication/old-resource evidence. Root/target secrets were not rotated and no existing customer policy/data was rewritten by acceptance. Original historical waived gates remain labelled as waived. No task-owned provider/debug residue remains. Task 311 follows; optional capability decisions and unrelated performance/cloud work retain their independent scopes.
