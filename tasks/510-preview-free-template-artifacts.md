# Task 510 — Publish template artifacts without dashboard preview integration

**Status:** Complete locally, 2026-10-14; coherent hosted publication/source preservation remains with 513. **Priority:** P0. **Parent:** [505](505-hosted-preview-removal-plan.md). **Predecessor:** 509. **Final development acceptance:** [513](513-preview-removal-development-acceptance.md).

## Task-size gate

One dominant reviewable outcome with 2 coupled milestones and the failure model below. Follow [TEMPLATE.md](TEMPLATE.md) and [task-authoring.md](../docs/task-authoring.md); recheck the actual caller inventory before coding. Split additional independently mergeable outcomes rather than exceeding three milestones or creating a generic framework. Task 452 is in flight: do not edit, reopen or absorb its implementation or acceptance. Preserve concurrent commits and completed evidence.

## Goal

Make every supported bundled template free of dashboard-preview integration.

## Why now / dependency

Deleting platform ingress leaves working-app-bridge plugins and embedded copies in immutable template JSON unless authoring, packaging and catalog identities are reconciled together. Follow [README.md](README.md) for execution order. All implementation children remain local until 513 publishes the coherent removal; no partial hosted cutover or compatibility bridge.

## Required context

Read root AGENTS.md, docs/README.md, TEMPLATE.md, parent 505 and the applicable owners: docs/app-standard.md; docs/configuration.md; docs/architecture.md; docs/testing.md; docs/project-vocabulary.md. Inspect current source and predecessor evidence; task paths are a starting map, not permission to overwrite newer correct code.

## Current implementation / starting map

- templates/{app,basic,game}/working-app-bridge.ts and vite.config.ts — development-only dashboard postMessage plugins.
- templates/website/astro.config.mjs and relevant layouts — inspect rather than assume every template has a bridge.
- apps/platform/src/projects/templates/{registry,registry.test}.ts and bundled JSON artifacts — exact bytes/hash/source reference, including app-v1-retained.
- apps/platform/src/projects/creation-catalog.ts; packages/db/src/schema/templates.ts; current template seed/publication migrations.
- apps/platform/src/sandbox/{workspace,processes}.ts — VIBEEASY_DASHBOARD_ORIGIN injection after last bridge consumer.

**Known-good pattern:** Reuse deterministic immutable artifact generation and source-ref/hash verification, current template registry tests and authoritative catalog publication. Preserve customer source as data.

## Engineering-quality gate and proof obligations

- Artifact truth → descriptor bytes/hash/initial Git identity and catalog reference → exact regenerated bundle, not authoring-only edits.
- Lifecycle → inventory all old selected sourceRef consumers before removal; runtime restore must never silently substitute a new template for an old exact selection.
- Trust → preview-only dashboard injection disappears; app auth, public build origin and secret exclusion remain.
- Testing → meaningful template behavior and production build remain; preview-message assertions are retired with the deleted feature.
- Version identities are not a feature flag or legacy fallback; final registry contains only supported preview-free payloads.
- Retain original useful failure/cause/phase and targeted secret redaction. Customer source/logs/screenshots remain untrusted; no provider secrets in public results.
- Follow docs/debugging.md: preserve first failure and actual serving revision, identify the owning clock and cheapest falsifiable check. Unknown cause never authorizes timeout increases, arbitrary sleeps or blind replay.

## Locked decisions / invariants

- Delete all platform-owned dashboard bridge modules, imports, virtual modules, message markers and environment injection. Preserve framework-owned HMR for local development.
- Use 507's fixed runtime origin and remove the now-obsolete hosted-preview auth-origin/proxy branch from App authoring and its actual artifact together. Retain local auth and real server/client behavior; no requirement that agent checks use the dashboard.
- Recompute immutable source references/checksums/initial identity through existing reproducible machinery. Never change bytes under an existing content hash or pretend a retained descriptor was unchanged.
- Final platform registry/catalog must not ship app-v1-retained or other preview-bearing fallback payloads/readers. Publication must be coordinated with 513's exact consumer inventory; do not auto-rewrite live customer files or source backups.
- Existing saved customer source/revision bytes are user data, not a platform compatibility implementation to purge. For an affected Project still relying solely on a retired bootstrap descriptor, preserve its exact selected bytes through the existing durable-source path before retiring that reference. If preservation is impossible, report the concrete blocked retirement; do not drop the Project, forge a checkpoint or keep a silent legacy reader.
- No project-wide or environment-wide reset is authorized here. Earlier reset permission remains scoped to 492/489; immutable publication/data handling must not borrow it implicitly.

## Implementation decisions still open

Choose exact helper/file extraction, focused test names and routine UI composition where applicable after current-source inspection. These choices cannot change the product removal, no-compatibility requirement, source safety, trust model or stated environment scope.

## Scope

Template authoring/immutable payloads, catalog publication metadata and last bridge injection callers. No redesign of templates, customer source rewrite, unrelated dependency upgrade or removal of local HMR. If catalog/source preservation needs independent implementation, split a narrow task before coding rather than adding a generic importer.

Expected touch points are the starting owners above and their directly coupled tests/docs. Adjacent exports/generated files may change only to complete this outcome. Unrelated implementation, in-flight 452 and completed acceptance records are excluded.

## External research questions

Verify current repository artifact-generation and PostgreSQL publication semantics; upstream research is needed only if the pinned bundler integration changes. Use Vite/Astro official APIs for plugin removal, not a speculative framework upgrade.

Record exact pin/runtime, official source, supported mechanism, guarantee versus observation, whether the assumption remains valid and its implementation consequence. If no external mechanism changes, say so; do not manufacture a research or provider exercise.

## Implementation playbook

### Milestone 1 — Remove bridge authoring and package exact replacements

**Deliverable / implementation:** Audit App/Basic/Game/Website and acceptance payloads. Delete preview plugins and dashboard injection; simplify App origin admission to fixed local development and separate HTTPS-only Live, then regenerate deterministic descriptors and verify decoded bytes. Keep preview-independent source/public-URL/DB conventions.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Run affected template behavior/build and registry integrity tests; prove no bundled preview bridge or credential material remains. Fix a red boundary before the next milestone.

### Milestone 2 — Reconcile catalog publication and old-reference disposition

**Deliverable / implementation:** Prepare one exact new catalog/seed migration using existing owners, with current old-ref consumer inventory and the 513 preservation prerequisite. Remove retained descriptor branches from the final registry; document source identity transitions without aliases.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Verify fresh creation selects exact new bytes, invalid/missing references fail closed and saved-source restore uses its exact stored bytes; exercise real DB constraints where catalog semantics change. Fix a red boundary before the next milestone.

## Failure / recovery cases

| Condition | Required result |
| --- | --- |
| Old bootstrap reference still has a real consumer | Preserve exact source before cutover; do not silently repoint or delete data. |
| Hash/descriptor/initial Git identity mismatch | Fail integrity/publication; no authoring-directory fallback. |
| Template has no bridge | Leave unrelated source unchanged and record it in inventory. |
| Saved customer source contains old generated bridge text | Preserve revision bytes; no runtime compatibility path or destructive history purge. |

## Tests and verification ladder

From the repository root with the documented Node/pnpm and native/DB prerequisites, inspect the current scripts and begin with:

~~~bash
corepack pnpm --filter @vibeeasy/platform test:unit src/projects/templates/registry.test.ts
corepack pnpm test:starter:live-d1
~~~

Use the actual App/Basic/Game/Website script selectors discovered from their package.json files. The root starter command is supporting production/template proof, not a substitute for all changed template fixtures. 513 owns matched publication/source preservation; no runtime rollout from this child.

These are current starting selectors, not permission to claim removed/new files exist or empty runs passed. Update commands after moving assertions. Use focused checks during debugging, then affected package checks, architecture checks for changed boundaries and docs:check. Run the required fresh corepack pnpm check on the final clean candidate; inspect actual CI triggers rather than claiming push ran tests. Real provider/host proof is separately owned by 513/434 as stated.

## Documentation impact

Reconcile the specific active docs listed in Required context in the same implementation diff as their owned behavior. Each changed contract has one authoritative document; link elsewhere. Planning is not deployed truth. Delete obsolete feature instructions at the assigned owner and repair incoming links; no legacy archive or backward-compatibility guide.

## Acceptance criteria

- [x] All supported authoring and bundled template bytes are free of hosted-preview bridge code/injection.
- [x] Exact artifact identity/hash/catalog mappings are consistent and reproducible.
- [x] No preview-bearing retained artifact fallback remains in the final registry.
- [x] Fresh creation, exact saved-source restore and local authenticated app behavior retain meaningful proof.
- [x] Existing Project source is preserved or retirement remains explicitly blocked; checks/docs and 513 publication handoff are complete.

## Stop condition / non-goals

Stop when this outcome and its named proof are complete. No feature flag, legacy reader, compatibility alias, disabled preview implementation or replacement hosted preview. Retain on-demand local app execution, Chromium, source durability, production health checks and Project isolation. Do not pull future workspace/autosave changes into this task.

## Completion report

Use TEMPLATE.md's exact fields: Implemented; Engineering evidence (authoritative path, invariants/atomicity/concurrency, config ownership, applicable rules/proof, shortcuts avoided); Research (actual official source/pin and consequence); Tests (exact selectors/discovered cases/revision/results); Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations from task; Follow-ups intentionally not done. Also report Debug residues: removed / intentionally retained with reason / unresolved with exact safe next action. Update 505's ownership/assertion ledger and the queue only when evidence supports it.

## Execution notes — 2026-10-14

Authoritative path: templateSource + bootstrapTemplate deterministic source/Git identity;
ProjectsService PostgreSQL admission; WorkspaceSourceService current ready checkpoint
before bootstrap. No provider API or bundler mechanism changes. Vite 6.4.3 plugin
registration is removed using its existing plugins array. Better Auth 1.7.7 keeps
static exact baseURL/sole trusted origin and CSRF; development now requires both
bindings to equal LOCAL_APP_ORIGIN. Checked official Vite Plugin API, Better Auth
security and PostgreSQL 18 explicit locking docs. PostgreSQL writer locks stay held
through transaction commit (Drizzle node-postgres migrator); publication must hold
Project/catalog/checkpoint/backup/snapshot writers while validating saved-source
metadata. Actual R2 byte verification and exact development consumer inventory
remain 513 prerequisites, outside this local child. No hosted migration is run.

Inventory: App/Basic/Game authoring and source-only acceptance payload have bridge
modules; Website config/layouts and bundled payload have none and stay byte-identical.
App also contains the removed localhost/forwarded preview-origin admission branch.
All old template refs remain in applied migration history only; runtime registry
rejects them. Historical PostgreSQL fixtures inspect old metadata explicitly,
without retaining executable old artifacts. Existing saved customer bytes remain
untouched. The catalog transition must reject active AND archived bootstrap-only
consumers; ready saved-source metadata permits transition without changing Project
source/checkpoint pointers. 513 must preserve exact old bytes for every bootstrap-only
consumer before this transition; cannot use 492/489 reset authority.

Focused registry/workspace: 61/61 passed. First App check: client17 passed; workerd
could not start its loopback listener (EPERM in restricted execution), zero Worker
proof claimed. Rerun the same check with local runtime permissions; no timeout,
coverage or product correction. Full gate is reserved for a clean credible candidate.

Milestone proof: standalone App check43, Basic15, Game8 and the Website node suite
passed with typecheck and actual production builds. Registry/workspace62 passed,
including five independently recreated Git identities and unchanged Website binary
bytes. External Platform App-auth fixture13 real workerd/D1 cases passed.
PostgreSQL publication tests2 passed: six affected active/archived App/Basic/Game
consumers, absent/staged source, staging paired snapshot, exact prior descriptor
mismatch, immutable trigger rollback/re-enable, six table writer-lock exclusions,
unchanged Project/backup/current-checkpoint metadata and applied migration replay.
Historical Starter retirement/development-state/baseline migration checks also passed.
First focused integration failed at a historical prepared query: an import edit
accidentally added a sixth parameter to its five-parameter SQL. Removed that argument;
focused rerun passed. No product workaround, timeout or test weakening.

Current caller inventory: ProjectsService.creationCatalog/create resolves exact
catalog refs through templateSource; WorkspaceSourceService.template joins each
Project's immutable catalog version while currentCheckpoint resolves exact saved
source before bootstrap; bootstrapTemplate reads only the registry; native internal
source-only fixture has its own ref; image prefetch reads current App/Basic/Game
JSON; Website is unchanged. No deployment path consumes a retired template: release
builds consume exact checkpoint backup. Applied historical migration refs and
historical metadata assertions are intentionally retained; no executable old reader.
Actual hosted Project counts/R2 integrity are not claimed and remain 513.

Final acceptance preflight: all affected focused boundaries and architecture/docs
checks are green. Question: does the clean candidate preserve the complete repository
contract, including real PostgreSQL admission/source selection, Worker fixtures,
CLI fixtures, starter local-D1 persistence and all types/build/static gates? Focused
suites cannot certify this complete caller graph. Run fresh `corepack pnpm check`
(cache disabled by repository graph), alone; local Docker/workerd fixtures own and
settle their resources. CI is workflow_dispatch-only; no push/hosted run claimed.
Temporary authoring/generation scripts and earlier test logs are removed after
recording bounded failure evidence here; final gate output is temporary until its
result is recorded. No cloud mutation, customer source rewrite or destructive reset.

## Exact local publication handoff for 513

| Descriptor | New source reference | Initial Git SHA |
| --- | --- | --- |
| App v1 (`...004`) | `app/1/sha256:ccc721fd2252f1efd731198bc99c5c4a0980e7ba6c8b306374c0f39d22b8523d` | `1a0dc632ca4458f557898da6906e1f3ae8eb632d` |
| Basic v1 (`...006`) | `basic/1/sha256:40523c122a2302f8bf795ec9e40975e087bba79e96c439cda591d0a74f97c867` | `cec223ebbd770e02cd5233e13541550623385484` |
| Game v1 (`...008`) | `game/1/sha256:1f5b806a7c74844cc046a259955a5d20f68d4fc5f95476b6e1289c5bba4c9eb5` | `789304e4321fefbfa82b8d21c73d54544d2ab87f` |
| Internal source-only (`...005`) | `acceptance-source-only/1/sha256:40523c122a2302f8bf795ec9e40975e087bba79e96c439cda591d0a74f97c867` | `d56ff4b5cae489730689bccc61714bdcc559b845` |

Website stays `website/1/sha256:4289e1bf771afa0bc3979a5338f5a6a13aef3de4bddefd202f1e3ed87965b0c8`
/ Git `fd1aa90695332b1475b3ad53838e27f12092e2e9`. No seed/applied migration is edited.
Migration0030 follows29 and checks its exact prior refs; journal count becomes31.
No persistent legacy descriptor, compatibility alias or authoring-directory reader.

513 must inventory all active/archived Projects joined to the affected version IDs,
current ready checkpoint, owned source backup and paired snapshot before rollout.
Verify actual archive integrity using existing durable-source tooling; preserve any
bootstrap-only Project using its exact selected old source while the old serving
revision is still present. Old bytes are in the predecessor Git history/deployed
artifact, not the new registry. Preserve extant dirty files and resolve continuity/
coordination blockers without destructive reset or forged checkpoints. If this
cannot be proved, leave that publication blocked and retain the old deployed
candidate rather than deploying the intermediate code. Re-read the inventory after
preservation under admission quiescence; execute the matched catalog/image/Worker
cutover only under 513's authorized development rollout. Source restore never
substitutes new starter bytes for missing/corrupt saved source.

Assertion mapping: preview bridge/message/HMR and proxy session assertions retire
with that feature. Local auth/signup/session/Notes/logout/login and HTTPS Live cookie
proof remain in App/Platform's real workerd owners; source/DB recovery and exact
checkpoint restore remain in their existing service/integration/native owners.
Historical default-state fixture now inserts through real PostgreSQL under its
historical schema (no current admission against an intentionally retired artifact);
current creation/default/capability selection remains in ordinary ProjectsService
integration and fresh-catalog proof. Historical Starter catalog resolvability is
replaced by present-registry old-ref refusal and current-catalog resolvability in the
publication test; historical catalog/Project preservation assertions remain intact.

First fresh full gate: 23 successful tasks, zero cached, stopped at Platform
integration (512 passed / 1 failed). First failing boundary was real
ProjectsService admission → templateSource, project-database-capability fixture
line196: the fixture reused its pre-migration Basic source_ref after migration0030
had published new bytes. Hypothesis confirmed by its retained snapshot before the
migrator. Read the actual post-migration immutable Basic row for the later fixture
catalog override; preserve the historical snapshot/backfill assertions, real
service admission, immutable override semantics and all capability/replay checks.
No reader, alias or product change. Isolated regression targets only that file,
with owned Testcontainers cleanup. Second full gate is justified only after this
focused boundary passes; no other full-gate failure was observed.

Affected capability regression passed1/1 on real PostgreSQL18 after the fixture
correction; no product/artifact bytes changed. All prior owning proof remains valid.
Second fresh gate question: verify the complete clean candidate after the single
confirmed fixture correction, including owners not reached by the first gate.
Run unchanged `corepack pnpm check` alone with its existing sequential scheduler,
cache disabled and existing fixture cleanup. Remove both first gate/isolated logs
now that bounded cause, frame and test results are recorded; retain only the next
run's temporary log until the final results are recorded.

Residue audit during acceptance: removed a stale configuration bridge subsection
and deleted-path Biome override before static/docs checks. Remaining marker strings
are negative registry/workspace assertions and the native fixture's process-only
binding exclusion list; they implement no bridge or environment projection and
preserve trust-boundary proof. No authored/bundled bridge marker remains. The
second gate runs unchanged source/artifact/test bytes after its fixture correction;
these final documentation/lint-input removals are included in its pending static
owners and require only final docs/lint checks after the completion record.

Second fresh gate:31/32 tasks, zero cached,4m0.904s. All tests/typechecks/builds
and live-D1 persistence passed. Platform unit637, integration513, workerd97 +
local-App-auth13, CLI8; root363; App43/Basic15/Game8/Website2. Only terminal static
failure was Biome formatting at project-development-state fixture's newly added
historical PostgreSQL insert. Apply the exact formatter output, then run static
owners first; no product behavior, fixture semantics, timeout or coverage changes.
A final required fresh gate follows only a green static boundary. This is a new
identified failure boundary, not another speculative correction or repeated
experiment at the historical Basic descriptor failure. Preserve the first static
message above and remove temporary second-gate output after bounded evidence.

Focused static owner passed: conventions, architecture, lint (existing warnings),
docs, config scan0 errors and Sandbox/package/prefetch parity. The only correction
since the complete test pass is canonical whitespace in one historical fixture.
Final fresh gate rationale: task requires an entirely green fresh repository
candidate; cheapest discriminating lint/static proof is now green and no source or
artifact identity changed. Run the unchanged full gate alone with owned local
fixtures/cleanup; remove prior acceptance/static logs now and record final evidence.


## Completion report

**Implemented:** Deleted App/Basic/Game dashboard bridge modules/imports and all
runtime dashboard-origin injection. App uses fixed local development admission and
separate HTTPS-only Live. Regenerated App/Basic/Game/internal source-only bytes,
refs and initial Git identities; Website is unchanged. Removed app-v1-retained and
its registry branch. Added exact guarded migration0030 without editing applied
history, customer source, checkpoint pointers or schema. Reconciled affected
standalone guidance, active docs, fixtures and the deleted-path Biome entry.

**Engineering evidence:**
- authoritative path reused: templateSource/bootstrapTemplate, ProjectsService,
  WorkspaceSourceService and ordinary PostgreSQL migration history.
- invariants/atomicity/concurrency model: one migration transaction with six table
  writer locks, exact prior descriptors and ready source/optional DB-pair guards.
  Real competing connections prove writer exclusion; no provider call in the
  transaction. Bootstrap-only active/archived consumers block publication.
- config/constant ownership: LOCAL_APP_ORIGIN remains config-owned; no new env,
  timeout, flag, quota or secret. Last bridge environment projection is deleted.
- applicable contract/frontend/developer rules and proof: all five bundled
  payloads reconstruct exact Git identity; authoring parity, hash checks and retired
  selector refusal remain real. Local App auth/CSRF and Live separation are proven
  with actual workerd/D1 and the existing local-D1 persistence runner.
- shortcuts explicitly avoided: no old reader, compatibility alias, hash mutation,
  authoring fallback, silent bootstrap repoint, source rewrite, generic importer,
  provider reset, dependency upgrade or weakened meaningful assertion.

**Research:** Vite6.4.3 / Cloudflare Vite plugin1.57.0 retain their existing plugins
array; only the owned plugin is removed ([official Plugin API](https://vite.dev/guide/api-plugin.html)).
Better Auth1.7.7 retains static baseURL, sole trusted origin and CSRF
([official security](https://www.better-auth.com/docs/reference/security)).
PostgreSQL18 writer-lock guarantees come from
[explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html);
installed Drizzle0.45.3 pg-core/dialect.js wraps statements plus migration history
in session.transaction. Independent connections and replay/rollback tests verify
repository behavior. No new Cloudflare provider/SDK or bundler mechanism or upstream
upgrade; actual provider archive availability is still a 513 observation obligation.

**Tests:** Final fresh `corepack pnpm check`:32/32 tasks,0 cached,3m52.673s,
exit0 on Node24.19.0/pnpm12.5.1. Effective revision is base
7409fee4084ffb2a41f07dc1beabb6549da1c840 plus this Task510 working diff.
Platform unit637, integration513, workerd97 + local-App-auth13, CLI8; root363.
Standalone App43, Basic15, Game8, Website2, with typechecks/production builds.
`test:starter:live-d1` confirmed actual migrated table/retained row after Vite restart.
Conventions/architecture/lint/docs/config scan/Sandbox parity passed. Focused
registry/workspace62 and catalog/publication/migration/historical fixtures passed
with the exact selectors recorded above. CI remains workflow_dispatch-only.
No empty discovery, skipped credential preflight or cached run counted as proof.

**Failure/recovery evidence:** Initial restricted App worker startup hit EPERM;
permitted local runtime execution passed without product changes. Corrected the
accidental fixture SQL parameter and historical Basic descriptor reuse at their
focused real PostgreSQL boundaries, then canonical fixture formatting at Biome.
Final gate is green. Publication refuses missing/staged source, an archived last
consumer, staging paired snapshot and unexpected prior descriptor. Guard failures
roll back with immutable triggers intact; accepted history replay converges and
source/checkpoint/Project metadata stays identical. Saved provider bytes are not
inferred from synthetic metadata; 513 verifies them before deployment.

**Provider/cloud/AX evidence:** No hosted Worker/catalog/image publication, provider
retirement, customer mutation, cloud/host or native-image run performed by this
child. 513 owns exact consumer inventory/preservation and coherent development
cutover; 434 retains its separate host/image proof. Existing provider-independent
and scripted-interface suites remain in the fresh deterministic gate.

**Docs impact:** app-standard owns template/local auth and guarded publication;
configuration removes bridge projection/instructions; architecture owns saved-source
publication safety; testing owns exact artifact and real-PG/App proof. Standalone
App/Basic/Game guidance is included in their regenerated immutable payloads.
Parent505's ledger and the authoritative queue advance to511.

**Deviations from task:** None in product scope. Historical fixture source selectors
are reconciled to their executing schema/catalog instead of keeping retired
executable artifacts. Consumer/provider observations are intentionally handed to
513 exactly as required; no partial hosted cutover.

**Follow-ups intentionally not done:** 511 configuration/infrastructure removal,
512 exclusive fixture/guidance retirement,513 actual development source preservation/
publication/retirement. No future runtime/autosave work or unrelated task reopened.

**Debug residues:** Removed temporary generation/edit scripts, identity manifests,
focused/full/static logs and all Git reconstruction directories. Existing test
harnesses settle their owned local servers/containers/databases/temporary checkouts;
no task-owned provider resources were created. Normal ignored build output and
Wrangler-managed diagnostic logs follow their existing tooling ownership/retention;
they contain no added probes or debug override. No unresolved task-owned residue.
Final focused regression/docs/lint/diff checks run after log removal and queue updates.

Final post-cleanup proof: registry/workspace62/62, docs check and lint passed
(lint retains49 existing warnings/2 infos,0 errors). `git diff --check` passed;
tracked/untracked inventory contains only the intended task files and migration0030.
Removed the final lint log after recording its bounded result. No task510 scratch
scripts/logs/identity manifests or unresolved owned resources remain. Queue next511;
stop after this task, with hosted preservation/publication still owned by513.
