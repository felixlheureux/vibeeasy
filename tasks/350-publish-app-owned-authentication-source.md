# Task 350 — Publish App-Owned Authentication as App v1 and Clean Development State

**Type:** Bounded source cutover and development rollout.
**Status:** Complete — 2026-10-08
**Priority:** P0
**Parent:** [346](346-app-owned-authentication-simplification-plan.md).
**Depends on:** 347–349 complete; current operation/ownership inventory.
**Successor:** [310 — App-owned authentication acceptance](310-app-authentication-acceptance.md).

## Approved scope

On 2026-10-08 the human explicitly directed that App may stay v1, superseded artifacts may be deleted, and old development Projects **and their resources** should be removed. The platform exists only in development. This supersedes this task's former new-version/retain-old-Projects requirement. Applied migration history remains immutable. Do not reset shared PostgreSQL, delete human identities, rotate roots or upgrade existing application databases in place.

Three outcomes: inspect and clean exact old development ownership; replace the unreferenced App v1 artifact/catalog coherently; validate and roll out development, then hand hosted authentication acceptance to 310. No production infrastructure or broad cloud harness rewrite.

## Authoritative path and invariants

Read AGENTS.md, active App/source/configuration/testing/deployment/debugging docs, parent 346 and completed 309 as the procedural reference. The existing immutable manifest registry, PostgreSQL template selection and exact deterministic local Git bootstrap own distribution. Authoring files are never runtime source. Reproduce the existing sorted tracked UTF-8 manifest, compact-JSON SHA256 and fixed-date unsigned SHA1 Git identity procedure; include no credentials, generated build products or debugging state.

Keep the `app` key, version `1` and stable version UUID. Replace only the obsolete App manifest. Preserve supported historical starter and source-only acceptance artifacts because their explicit runtime/test paths remain active. An additive migration must lock Project writers, reject active **and archived** App v1 references, validate the exact previous descriptor, change source_ref and restore immutability within the migrator transaction. Failure rolls everything back; repeat migration is safe through the existing ledger. Never edit applied SQL.

Use only exact Project/resource IDs and PostgreSQL ownership records for cleanup. Inspect Workflows and durable deployment/migration/activation outcomes first. Active or unknown provider work blocks the relevant deletion; never blindly replay/terminate an uncertain side effect. Use existing cleanup capabilities: destroy the exact Project Sandbox, verify candidate tag/etag and account/namespace, delete its route and await absence, verify owned production D1 UUID/name, remove recorded build/source/snapshot objects, then delete durable ownership. Preserve rows on uncertainty. No broad provider-name deletion, bucket reset or Docker prune.

Ordinary Better Auth signup/login/session/logout and user-owned Notes remain. The first registrant gets no special privilege or verified-email claim. Keep cookie namespace, exact session secret/origin, Working/Live isolation, rate limits, bounds and preview trust. Once all old candidates are removed, delete their unused verifier compatibility and reject obsolete bindings. Retain read-only exact candidate reconciliation and all other provenance checks.

## Milestones

1. Inventory current local/development catalog, active/archived Projects, checkpoints, candidates and nonterminal operations. Clean authorized old development ownership and record redacted receipts. Generate/review exact App v1 manifest and bootstrap identity; demonstrate absence of privileged modules/schema.
2. Register the replacement with the existing guarded migration. Both Project and build images already consume app-v1.json for dependency prefetch; rebuild only changed inputs. Prove real PostgreSQL selection/replay and cutover rejection, exact manifest/bootstrap/offline frozen startup, standard auth runtime inputs and strict candidate reconciliation. Update queued recipes 319/321/322, creation 296/299/302 and performance 323/338/affected children to ordinary signup and retired-route absence. Task 320 remains separately decision-blocked. Completed historical evidence stays intact.
3. After fresh deterministic/native validation, use ordinary authorized development migration/deployment paths, inspect lost publication acknowledgements before resuming, verify deployed revisions/default source and zero old ownership. No production rollout. Hand 310 exact versions/hash/migration/cleanup evidence; full hosted signup/login/two-user/recovery/Live continuity belongs there.

## Completion gates

```bash
corepack pnpm --filter vibeeasy-app check
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm sandbox:check
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
```

First run focused registry/migration/selection/publication regressions. Build the changed Project image and run the actual native exact-App offline test plus deterministic App bootstrap; retain unrelated starter/cache proof. Full gates are final acceptance, not an every-edit loop. Preserve first failure evidence and remove temporary scripts/logs/probes/test-owned resources before completion. Report any retained development image or unresolved provider residue explicitly.

## Acceptance

- [x] App remains v1 with exact simplified source and a guarded additive catalog change.
- [x] Authorized old development Projects/resources are removed after terminal-operation and ownership checks.
- [x] Ordinary signup replaces privileged bootstrap with cookies, sessions, ownership and isolation preserved.
- [x] Exact source/Git identity, offline dependency startup and PostgreSQL selection/migration proofs pass.
- [x] Development rollout and postflight are observed, or a specific absent prerequisite is reported pending.
- [x] Current docs/queued tasks agree; 310 receives exact handoff without obsolete enrollment instructions.
- [x] Applied history and unrelated resources remain intact; debug residues are removed or explicitly owned.

## Completion evidence

Complete under the explicit development-only human override. Catalog migration, development publication and read-only postflight are observed.

- Exact App version UUID: `01995b6f-0000-7000-8000-000000000004`, version `1`.
- Source reference: `app/1/sha256:505a4a872c162e4e28ab4771f5ce3e8806d6fcf3dbf6d11adc4d16ea5c9e0df0`.
- Initial Git revision: `26409f92603be24c6c8ec13f08a90a7d60d3448e`; 60 sorted tracked authoring files. Removed managed account modules/schema/tests are absent; ordinary signup policy is true.
- `0020_app_owned_auth_source.sql` follows the existing pre-use cutover path. Real PostgreSQL tests independently reject active and archived references at the latest transition, restore the immutable trigger on failure, and prove successful creation/concurrent replay after migration. Prior applied SQL is unchanged.
- Fresh local/development inventory: no App references; local has no Projects; development had three old starter-v1 Projects and seven succeeded deployments. Every corresponding Workflow was observed `complete` before cleanup. Human identities/workspaces/auth roots remain.
- Explicitly authorized cleanup confirmed for Project UUIDs `01a109d2-fd60-775d-b68a-cc1924e09338`, `01a11208-ec35-76a4-be47-a0b77852574a`, `01a11226-d346-7726-b725-83b08323977f`: exact Sandboxes, seven tag/etag-verified candidates, two UUID/name-verified production D1 databases, routes, seven recorded build artifacts, three snapshot objects and PostgreSQL Project ownership. The same cleanup removes any recorded source-backup objects before deleting Project rows; their count was not separately logged. No uncertain effects were replayed.
- Candidate inspection now rejects retired verifier bindings. GET-only reconciliation of an existing candidate, exact modules, DB identity, tag/etag, binding counts and unknown-outcome behavior remain covered. Deleted the unused legacy verifier derivation and its exclusive workerd vector test; ordinary session-key workerd vectors remain.
- Focused registry: 5/5. Focused PostgreSQL selection/migration/publication: 33/33. Initial migration baseline failed only because its expected ledger count was 20; updated to 21, then the focused regression and fresh complete gate passed.
- Standalone App `check` passed. Fresh `corepack pnpm check --force`: 27/27 tasks, zero cached, final fresh run 3m28.481s (the earlier candidate also passed); Platform integration 451, unit 587, workerd 67; root 308. Architecture, docs and Sandbox parity checks passed.
- Rebuilt Project image `sha256:3daa92fe42cbd68201a71b92ce065355062f6df7db3fdd45088f876b3afd0cb5`. Native exact-App offline frozen install/readiness plus deterministic rematerialization for App, starter v1/v2 and source-only acceptance: 5 selected tests passed, 23 unselected; 198.18s. Harness confirmed 11 owned creations and zero residue. Current local development image tag is intentionally retained.
- Both local/development catalogs migrated successfully to the exact App v1 reference with zero Projects. Both image Dockerfiles already consume app-v1.json for prefetch; no new cache path/fallback or timeout/CPU policy was added.
- Updated active App/architecture/configuration/development docs and queued 296/299/302, 319–322, 323/333/337/338/341 and parent 346. Task 320 stays decision-blocked. Completed historical evidence and supported starter/acceptance artifacts remain.
- Research: checked installed Drizzle/pg migration transaction behavior and current [PostgreSQL lock documentation](https://www.postgresql.org/docs/current/explicit-locking.html), pinned Wrangler 4.147.0 and official [deploy commands](https://developers.cloudflare.com/workers/wrangler/commands/#deploy)/[container image management](https://developers.cloudflare.com/containers/guides/image-management/). PostgreSQL guarantees writer-lock exclusion; exact native cache/bootstrap and provider terminal/cleanup outcomes are repository observations.

Task 310 owns adapting the existing hosted harness to ordinary signup/login, two-user isolation, checkpoint/physical recovery and independent Live registration/release continuity. Those hosted journeys are not claimed here.


Development publication/postflight:

| Worker | Accepted version (100%) |
| --- | --- |
| api-dev | `5ba31c4e-d8d2-4376-9890-39055edce1ec` |
| auth-dev | `4ea0832d-ab2c-4e3d-8f20-fbb12de33b55` |
| dash-dev | `b74ee996-3b97-4c2a-8cd5-d0b7d2dfb536` |
| sandbox-dev | `9d7df5f5-28e9-456c-9236-074e3a2e4af1` |
| vibeeasy-dispatch | `e3b5842d-4b8c-4fa0-a6ec-1c2d7b6ad058` |

`corepack pnpm deploy:development` completed without uncertain acknowledgements or replay. Project image manifest `sha256:6789e0f0021177a206447ecd6d3e57eafc9051bcee1d05cec329817ecc9a1345` matches the tested native image's linux/amd64 manifest. Build image `sha256:0a2d9e08477b0c06108049f097af77291034a40fde6498e77789dfa642613619` was rebuilt/published; unchanged migration image `sha256:6840bf325726e0366c18c16e6f76de108fe3ab30d5649ca801d0e80dd1534491` was reused remotely. Existing configuration/secret projection was used; no root rotation or infrastructure apply.

Postflight inspected latest provider deployment percentages and downloaded bounded current Platform modules: exact App source_ref and initial SHA match the registry/catalog. Development has 21 applied migrations and zero Projects, candidates, production DB ownership, development snapshots, source backups or build artifacts. The retired Platform account path returns canonical `request.not_found`; the dashboard path returns its existing `Not Found` response, both HTTP 404 with no cookie or redirect. Target/native namespace preflight passed after publication. This proves cutover inputs and removal, not the full hosted auth journey.

Debug cleanup: removed temporary generation/source copies, inventory/migration/cleanup/postflight scripts, deployment/test/image logs and two exact settled cleanup receipt directories. Redacted first-failure and cleanup evidence remains above. Native harness verified zero owned container residue. The reusable local Project development image and normally published development Workers/images are intentionally retained; supported starter/acceptance artifacts remain live inputs. Completed Workflow history and ordinary Worker version history follow their existing provider retention; neither was replayed or treated as durable Project ownership. No unresolved task-owned provider/debug residue. Final clean-candidate registry/binding checks passed 6/6; docs and diff whitespace checks passed.
