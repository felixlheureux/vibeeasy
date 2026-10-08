# Task 350 — Publish the Simplified App Source Without Rewriting Existing Projects

**Type:** Bounded immutable-source cutover and rollout task; no new authentication framework.
**Status:** Queued
**Priority:** P0
**Parent:** [346](346-app-owned-authentication-simplification-plan.md).
**Depends on:** 347–349 complete locally; reconcile any current Task-310 owned work before hosted changes.
**Successor:** revised [310 — App-owned authentication acceptance](310-app-authentication-acceptance.md).

## Task-size gate / goal

One cutover outcome: the supported `app` default for new Projects resolves to the tested simplified immutable source, while existing Project source/data and release identity remain unchanged. Three milestones: inspect/freeze, publish source/config coherently, verify cutover and handoff. Do not combine this with owner-requested upgrades of existing applications or rewriting the cloud test harness. If actual legacy migration or unsafe provider rollout requires independent implementation, split that prerequisite and block only the cutover that depends on it.

## Current path and required context

Read parent 346, completed 309 as historical procedural reference, current registry/migration/source/input ownership rules, `docs/debugging.md`, `docs/app-standard.md`, configuration and testing/deployment documentation.

Start with:

```text
templates/app/                          # simplified authoring source after 347
apps/platform/src/projects/templates/registry.ts and its artifact imports
apps/platform/src/projects/templates/   # existing retained manifest(s), format/generation helpers
packages/db/migrations/ and meta/       # applied history must remain immutable
packages/db/src/schema/                 # actual template-version and Project selection constraints
apps/platform/Dockerfile; Builds.Dockerfile
scripts/                                # existing retained-artifact/cache/build helper, discover from imports
apps/platform/src/deployments/live-app-auth.ts and publication inspection
```

Trace registry manifest generation and exact source-reference computation from current Task-309 implementation, not an invented generator. Verify actual path of `app-v1.json` through registry imports. The exact current artifact and its database selection are independent of changed authoring files. Do not create a new default key, remote Git source mirror or source-rewriting service.

## Engineering-quality gate

**A/B — Authority:** the existing immutable template registry plus PostgreSQL selection/history owns source distribution. New `app` version is a retained source revision under the same product key. Ordinary deployment and secret/configuration projection are the only rollout path. Reuse established additive migrations and exact-source verification.

**C — State/races:** active/archived Projects, in-flight creation, checkpoints, old/active/nonterminal deployments and retained fixture receipts must be classified. A new default affects future creation only; stable Project template selection and replay remain immutable. Do not infer zero references from old Task-309 evidence. Use current transactional/version constraints to avoid concurrent selection drift.

**D — Trust/data:** preserve customer source, user rows, sessions, Notes, SQL metadata and existing signup policy. No new credentials, exported user/password rows, shared database reset or root rotation. Copy only trusted authoring source into the new immutable artifact; logs/traces/secrets/debug state cannot enter it. Preview remains private despite ordinary signup becoming available inside it; Live registration policy is explicitly open for new baseline users, not invite-only.

**E — Facts:** verify pinned source build/bootstrap and publication binding semantics. Existing candidates may legitimately retain a verifier binding; exact old candidate reconciliation must not be relaxed or repeated. D1 tables/indexes before data and deferred trigger/view handling remain correctness requirements, not removable bootstrap-specific work.

**F — Configuration:** keep current operation deadlines, CPU allocation, no-retry policy and cache/prefetch mechanism. Update image cache inputs only to include the exact newly retained manifest/lock/policy needed for the new default, retaining supported old artifacts. Rebuild only images whose real inputs changed. Do not introduce broad environment flags, alternate auth roots or build-time secrets.

**G — Rule/proof:** immutable distribution -> source manifest/digest/Git identity and real PostgreSQL selection; data preservation -> unchanged old Project selections/DB identities; package preparation -> offline frozen install of exact new source; rollout -> actual accepted deployed version and inspect-first unknown outcomes. Complete user journey remains 310, not a second giant acceptance matrix here.

## Locked rollout decision

Publish the next unused immutable version under the existing `app` key. Keep previous artifact bytes, descriptors, applied migrations and retained source references exactly. Use an additive ordinary catalog migration/registration mechanism to add the new version and change the new-Project default atomically. Do not mutate v1 using a freshly invented zero-reference exception. This explicitly supersedes the earlier no-v2 shortcut only to permit a normal immutable source-version increment; it does not create another App family, auth framework or multi-version product roadmap.

Existing Apps stay on their current source and signup policy. Existing initialized users must still log in through ordinary App auth. If a real old Project has no user with closed signup, an unresolved recovery writer, or relies on managed enrollment being retired, **do not deploy a change that silently strands it**. Record exact affected owners and propose the smallest separately authorized transition. Do not copy user data into a new Project, clear a writer token while work may run, open its signup or delete its data to satisfy the gate. Zero affected real users is a fact to verify, not assume.

Old immutable artifacts can retain removed protocol code as historical customer source. The new default must not contain it and the Platform must no longer issue privileged calls. Historical bytes are not debugging residue. Do not maintain a functioning dashboard-admin compatibility service merely to keep an unused historical test happy.

## Milestone 1 — Freeze the source and inspect rollout prerequisites

Confirm 347–349 effective diffs and exact source tests are complete. Inventory actual template versions/references and unresolved accepted operations using read-only authorized queries. Distinguish disposable owned test fixtures from real user Projects and unknown ownership. Settle or inspect known pending operations with existing canonical controls **before** removing deployed routes they need; no blind retry.

Generate and inspect the new immutable artifact using the existing tool. Confirm ordinary registration flag, no admin/first-user/recovery module/schema, expected cookie prefix, standard secret/origin inputs, no verifier dependency and clean lockfile/source boundaries. Compare all historical retained artifacts byte-for-byte. Record exact next version and source hash instead of hardcoding a guessed catalog version in this task.

**Gate:** unresolved real-user dependency or unknown candidate outcome blocks the relevant rollout; no mutation based on earlier zero-reference reports.

## Milestone 2 — Register new default and update exact build inputs

Add the new registry descriptor and additive catalog change using current conventions. Retain `app` as default and historical `starter`/App versions unchanged. Test create/replay/concurrent selection using the real ProjectsService/PostgreSQL path and explicitly demonstrate that a pre-existing Project keeps its version. Update exact retained package-cache preparation in Project/build images only where required; no network install fallback masquerading as offline proof.

Run current artifact checks, standalone App check, real exact-manifest bootstrap/frozen install and auth-disabled/enabled runtime binding regressions with correct test selectors. The source/SQL schema changed for new databases only. Do not run its fresh migration baseline against an old application database.

Reconcile active implementation documentation and still-queued source/recipe/creation instructions: `319-optional-authentication-recipe-plan.md`, 321/322 and 296/299/302 must describe App-owned signup rather than the removed signed/dashboard protocol. Task 320 remains separately approval-blocked; this cutover does not add its enable API. In performance plans 323/338 and affected children, map retired-feature proofs to removal/endpoint-absence evidence while retaining actual platform/auth/persistence coverage and all unrelated cloud repetitions. Preserve completed historical task evidence and record scope supersession, not false failures/passes.

**Gate:** fresh deterministic validation is green on the coherent cutover candidate; no stale task instruction requires reintroducing the deleted protocol.

## Milestone 3 — Controlled test/development rollout and handoff

Use only the current authorized test/development deployment/migration path after target, state and ownership preflight. Coordinate compatible ordering of Platform removal, dashboard removal and new default catalog so an intermediate state is not offered as a completed beta feature. Do not deploy production infrastructure under this task. If required target permission/prerequisites are absent, record pending rollout rather than report a pass.

On publication timeout/lost acknowledgement, inspect exact deployed version/image/catalog state before resuming. Do not replay uncertain candidate uploads, reset DB or rotate secrets. Confirm the actual new-Project source hash matches the new artifact, prior Project selections remain and mandatory runtime inputs/cookies are intact. This is a cutover smoke, not proof of all login/recovery/Live features.

Hand revised 310 the exact harness/deployed versions, default template version/hash, migration state, old Project exceptions and cleanup receipts. Start no obsolete dashboard first-user ceremony. Remove any temporary logs/scripts/source copies/traces and report residues; keep bounded redacted first-failure evidence. Full adapted App authentication cloud implementation/execution belongs to 310.

## Verification ladder

Use actual existing artifact/native test names discovered from registry consumers, not invented commands. Starting completion obligations:

```bash
corepack pnpm --filter vibeeasy-app check
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm sandbox:check
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
```

During work select exact registry/version/creation/migration tests; the full gates are for a credible final candidate only. Run the current narrow native exact-App bootstrap/cache test with its required image and cleanup, preserving old starter/cache coverage. Explicit authorized development publication and read-only postflight are separate results. Task310 owns hosted signup/login/two-user/recovery/Live continuity; do not rerun unrelated full cloud suites here.

## Failure/recovery cases

Version collision -> refresh registry, no overwrite. Unknown or nonzero old dependency -> retain state and block unsafe rollout. Creation concurrent with default change -> exact immutable selection/replay guaranteed. Missing package cache input -> fail offline proof and fix exact image input, not longer timeout. Missing auth root -> fail closed, do not generate replacement. Provider publication unknown -> exact inspect before resume. Old artifact hash changed -> stop and restore only accidental changes, not another contributor's work. Debug or credential artifact present -> exclude before publication.

## Acceptance criteria

- [ ] new default is a new immutable `app` source version; every old artifact/applied migration remains intact;
- [ ] actual current Project/pending-operation inventory supports the rollout and unsafe legacy cases are explicitly blocked;
- [ ] new Projects get ordinary App signup with no admin/first-user machinery, while old policy/data/selections stay unchanged;
- [ ] exact source/bootstrap/offline preparation and standard secret/origin/cookie support pass;
- [ ] coherent authorized development cutover is observed or explicitly pending, never inferred from local source;
- [ ] queued recipes/creation/performance instructions reflect retired-feature scope without losing retained guarantees;
- [ ] revised310 receives exact prerequisites, history and cleanup evidence with no debug residue hidden.

## Stop / non-goals

Stop at safe distribution and handoff. No automatic existing-App upgrade, account/email management, root rotation, fresh production environment, broad harness rewrite, timeout changes or extra product features.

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
