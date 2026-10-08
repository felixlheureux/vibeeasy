# Task 288 — Basic Template Catalog and Working/Live Acceptance

**Status:** Complete — 2026-10-08.
**Priority:** P0
**Parent:** [286 — Basic, Website, and Game Starter Expansion Plan](286-starter-family-expansion-plan.md)
**Depends on:** Task 287 and completed optional database foundation.
**Successor:** [289 — Supported Astro Production Build Profile](289-astro-production-build-profile.md)

## Task-size gate — coordinated immutable-template promotion
```text
[x] one dominant outcome: publish immutable Basic v1 and prove real DB-less Project lifecycle
[x] template catalog + public Project acceptance are inseparable for this version
[x] no Basic source redesign
[x] <=3 milestones
```

## Goal
Add public template key `basic`, freeze exact Basic v1 source, and prove a fresh Basic Project through Working, checkpoint/recovery, release, and Live with no application database artifacts.

## Catalog model
Add new immutable template/version:
```text
template key = basic
database_enabled = false
active version = Basic v1
source_ref = basic/1/sha256:<exact digest>
initial Git SHA = exact retained Basic v1 source
```

App remains the default. Do not change DEFAULT_PROJECT_TEMPLATE_KEY.

Do not mutate App/starter retained artifacts.

## Registry
Retain exact Basic v1 bytes in the existing immutable template registry pattern.

Unknown/mismatched Basic version/source_ref fails closed.

No dynamic filesystem lookup at Project materialization.

## Public creation
Prove:
```text
projects.create({ name, template: "basic" })
→ exact Basic v1 selected
→ database_enabled=false
→ public result exposes no template-version/provider internals
```

Omitted template still selects App.

## Working acceptance
Fresh public Basic Project:
```text
first hydration exact source/initial SHA
frozen install
pnpm check
Working UI loads
stateless backend/health works
no DB source binding
no local D1 migration
```

Make a small source edit and prove HMR.

## Checkpoint/recovery
Through public workspace operations:
```text
manual checkpoint
→ source-only ready checkpoint
→ no DB snapshot
physical Sandbox destruction
→ source rehydrate
→ app still works
```

## Live acceptance
The checkpoint's release must show:
```text
build succeeded
database skipped
migrate skipped
publish succeeded
health succeeded
activate succeeded
```

Live URL serves Basic UI/backend.

Provider/control-plane inspection proves:
```text
no production database ownership row for Project
no provider D1 resource
candidate settings contain no DB binding
```

## Database-later discoverability
Do not enable DB during this acceptance. Verify the Basic README/AGENTS and ProjectResource truth make the upgrade path clear:
```text
database_enabled=false
→ projects.database.enable / Project Settings
→ ordinary source edits when persistence is actually needed
```

## Regression
Run App v1 focused starter/catalog regression to prove default selection and DB-backed template behavior remain unchanged.

## Failure/cleanup
Use current public/cloud fixture conventions:
```text
diagnostics before cleanup
observable polling with deadlines
exact owned resources only
no heuristic delete
unknown effects remain unknown
```

## Acceptance criteria
- [x] Basic v1 has unique immutable ID/source_ref/SHA;
- [x] basic public selector works while app remains default;
- [x] Basic Project starts with database_enabled=false;
- [x] Working install/check/UI/API/HMR pass;
- [x] checkpoint is source-only and survives physical replacement;
- [x] release database/migrate steps are skipped;
- [x] no production D1 exists;
- [x] Live candidate has no DB binding;
- [x] Live app works;
- [x] App/default regression passes;
- [x] owned cleanup verified.

## Stop condition
Stop when Basic is a real public immutable starter with proven DB-less Working/Live lifecycle.

## Non-goals
```text
No database enable in fixture
No Basic auth
No Website/Game
No shared starter abstraction
```

## Completion report

- Basic version ID: `01995b6f-0000-7000-8000-000000000006` (v1; no v2).
- Source_ref: `basic/1/sha256:a939eda0eef180d237640f8be218771638a34f4e8e38c895fea1177ed5ad5e7d`.
- Initial SHA: `486fdbc095ad57ecbc32d3a2e590e647ac6f2739`.
- Catalog migration: `0021_basic_template.sql`; App default and historical descriptors unchanged.
- Fresh hosted Project: `prj_01m4ev60vtfmt8s77r4v2ffe51`, run `e2e-1d83de063128`.
- Working: exact 27-file manifest and initial SHA, frozen install/check, UI/API and HMR passed.
- Checkpoint: source-only ready source, no snapshot, SHA `1ad27dc71ea00c64d713a3d9bb718b1b47d84b75`.
- Physical recovery: restored saved source/exact revision and discarded unsaved source; Working healthy.
- Release: `dep_01m4evb4ntfej9f3djnqrmgphx`; build/publish/health/activate succeeded; database/migrate skipped without attempts.
- No-D1: no actual local D1 database, source binding/migrations, checkpoint snapshot, PostgreSQL ownership, provider D1, or candidate binding.
- Live: rendered converter UI, interactive conversion, health and stateless API passed.
- App/default regression: catalog/selection, 33 App tests and exact historical source identity passed; no App artifact changes.
- Final deterministic gate: 29/29 tasks, zero cached, 1,794 tests, 2m39.384s. Focused native actual-D1 startup: 1/1, 45.10s; hosted complete path: 1/1, 237.87s.
- Cleanup: all owned disposable hosted and native resources verified absent; settled private receipts removed. Prior provider internal error remained a failed run, followed by a fresh ordinary pass with unchanged assertions.
- Development rollout: Platform `35faa54c-4af5-4a8a-a1bd-38269fda531a`, Dispatch `4f1b3a4e-0447-447a-89d6-0263a27bb75d`, Preview `61d6f389-17fc-43b6-a75e-64aef95d23c2`; no production deployment.
- Debug residues: temporary scripts/probes/logs/receipts removed. Intentionally retained: normal native image/dependency caches, terminal provider Workflow history, and published development Worker/image history, owned by existing development/test infrastructure. Durable native regression preserves bounded synthetic startup evidence; no debug overrides or unresolved resources.

## Execution notes — 2026-10-08

Docs impact: app-standard.md + architecture.md + agent-interface.md + testing.md + docs/README.md.
Authoritative path: ProjectsService admission, PostgreSQL immutable catalog, bundled
registry, existing workspace coordinator/checkpoint and source-only release services.
No runtime template-name branch or second business path. Catalog promotion is one
migration transaction; existing selections, App default and historical artifacts
remain intact. Source/checkpoint mutations retain established leases and unknown
outcome inspection; cloud cleanup uses exact ownership and terminal operations.
Source/output is untrusted and existing public byte/deadline bounds remain in force.

Research: pinned Cloudflare Vite 1.57.0, Wrangler 4.147.0 (starter 4.136.0),
Sandbox 1.0.0 and existing provider adapters inspected. Official Workers SPA routing,
Wrangler deployment and WfP binding documentation checked; no new provider API or
configuration mechanism. Hosted lifecycle remains observation, not an inferred guarantee.

Before expensive acceptance: question is whether immutable Basic source and its
catalog defaults preserve App behavior and execute the existing DB-less production
path. Focused registry/PostgreSQL and standalone checks run first. A fresh root gate
covers all deterministic owners; selected hosted Basic proof alone covers provider
hydration/HMR/physical recovery/publication/D1 absence. Target: development only;
owned synthetic identity/Project/deployment cleanup uses existing release receipts.
No production target, reset of existing Projects or unrelated resources.

First full gate (1m58s): 22 tasks succeeded before Platform integration failed.
First failing boundaries: project-accounts-capability fixture inserted `basic` after
real catalog publication; database capability inventory omitted the new version.
Hypothesis: use fixture-owned keys and retain explicit actual Basic Accounts-off
assertion, adding Basic false to the exact migrated inventory. No product fix or
coverage reduction. Focused real PostgreSQL regression selects both files plus
selection/migration owners; then the final fresh complete gate reruns.
Public source comparison uses 500-line pages so the complete lockfile is checked.

Focused corrected PostgreSQL proof: 4 files, 12/12 tests passed.
Native initial-SHA/rematerialization proof: Basic and App 2/2 passed, 24 unselected;
66.81s, unchanged image sha256:3daa92fe42cbd68201a71b92ce065355062f6df7db3fdd45088f876b3afd0cb5.
Five owned container creations were cleaned, zero residue. No image build needed
for source/Git proof; hosted frozen install/check will verify Basic dependencies.
Prepublication GET/SQL inspection: development serves prior release
5d7ba96b65e5267c673e3e2906b1061330472799, ledger has 21 migrations, only App/starter
active entries. App source_ref agrees with the unchanged retained artifact.
Before rollout: apply only ordinary migration 0021 to the verified development
catalog; no data reset or existing selection changes. Publish Platform registry
with existing development deploy composition (Dispatch/Preview included); Auth and
dashboard omitted. Cheaper local proof cannot put the new artifact into the hosted
runtime. New version/resource history stays normally published; disposable hosted
Project/source/build/candidate/route receipts will be settled and cleaned.

Fresh full gate passed: 29/29 tasks, zero cached, 1,793 tests, 2m45.45s.
Development catalog migration 0021 applied: ledger 22; exact Basic source_ref and
capabilities verified; App and starter active descriptors unchanged.
Development rollout accepted (no uncertain acknowledgements): api-dev
85a8f044-38b0-4a35-b805-611ebe97c478; Dispatch
96fad0e9-ebb0-4fb8-8847-b4feed4fcda1; Preview
803b3efe-be02-4789-a979-656d4c803785. Existing Project/build/migration image inputs
unchanged; Docker build cache reused. Auth/dashboard not deployed.
Hosted experiment now selects only tests/cloud/basic-template.cloud.test.ts;
preflight must verify non-production/native target. Expected boundary progression:
exact source → frozen check → rendered Working/API/HMR → checkpoint/replacement →
six release steps/no-D1 candidate → Live/API → exact terminal cleanup.
Existing unrelated auth/database/cloud journeys are not selected; App source and
catalog regression passed within the deterministic gate and native identity proof.

First hosted failure: run e2e-bc9916c09367, Project
prj_01m4es6qesez9b04ras2ja4er6; public creation succeeded, first ensure failed.
Error 2d119666-5803-4b8d-b9fb-dda3439edf44, operation
fede72e9-dc5a-4888-8ea7-e80e91b6c7c0 at 22:13:05 UTC. Correlated development
diagnostics identify dev_server_readiness (6.49s), with 186.5s remaining: this is
not an expired overall clock. Ensure elapsed 23.546s. Exact owned cleanup verified.
Hypothesis: retained Basic Vite startup exits under the managed native role;
source bootstrap and dependencies reached readiness. Smallest discriminating
experiment: exact Basic with unchanged local native image/managed preparation,
no Internet, capture existing bounded startup evidence if it fails. All Basic
dependency pins are identical to retained App pins; no new image cache dependency.
A new native regression preserves offline startup/health/stateless API proof.
No speculative runtime patch, timeout increase or second full cloud loop.

Read-only startup classification confirms hosted process exited, output inspection
succeeded but truncated, cleanup succeeded; not a readiness/overall timeout.
Native experiment reached a different boundary: prefer-offline dependency install
in no-Internet compute exhausted its owning command bound (123.89s test total),
with command_completion_unknown. Three owned creations cleaned, zero residue.
Do not repeat either full journey. Next smallest experiment: one exact disposable
Docker container, retained Basic files and existing image, explicit offline frozen
install with bounded output; this reveals cache/package failure immediately instead
of network retries. If install passes, run exact dev command to capture early exit.
Target is local only; --rm and exact name own cleanup; no customer credentials.
Offline direct frozen install proves pnpm supply-chain metadata missing for @csstools/color-helpers despite stored package content. Existing image prefetches App/starter locks only. Basic requires its own immutable lockfile/policy prefetch, not a dependency upgrade or offline/security bypass. Add Basic artifact to both existing image prefetch paths. Build one local Project image, then rerun exact Basic native startup. If offline install now passes, existing startup evidence should distinguish the hosted dev exit. No full cloud repeat until this focused boundary passes.

Focused rebuilt-image proof: frozen install passes; startup exits in 7.863s.
Pinned workerd rejects Basic date 2026-10-08: latest supported date is 2026-09-28.
This confirms the hosted early exit; no timeout or provider defect. All three owned
native creations cleaned. Correction reuses historical starter date 2026-09-18.
Human direction: Basic is not in production; correct v1 in place instead of adding
premature version history. Retained source correction is compatibility date only.
No v2/migration 0022 remains. Before development catalog correction, assert zero
Project references to Basic and exact old development descriptor; update only that
version's source_ref plus its migration hash in one transaction. Fresh databases
receive the corrected ordinary 0021 migration. App/starter remain untouched.
The local image already caches identical Basic lock/policy bytes; no repeat build
is needed to prove startup. Future image inputs use corrected retained Basic v1.

Final Basic v1 native proof passed 1/1 in 42.35s; exact initial SHA
486fdbc095ad57ecbc32d3a2e590e647ac6f2739, offline install/health/API; three owned
creations cleaned, zero residue. Focused real PostgreSQL 11/11 passed.
Development correction committed with zero Project references and exact old source
and ledger hash, admission table locks, temporary trigger disable/restore in one
transaction as existing preproduction corrections do. First attempted UPDATE was
rejected by immutable trigger and rolled back; inspection verified no side effects.
Temporary correction script removed. Before final publication: corrected retained
source plus Basic cache input is the only new runtime evidence; development-only
standard deploy publishes Project/build images (normal retained resources). No
provider acceptance until deployment acknowledged. Fresh deterministic gate and
full selected Basic lifecycle remain mandatory; source-only cleanup as before.

Final fresh gate: 29/29 tasks, zero cached, 1,794 tests, 3m6.407s.
Development rollout acknowledged successfully with corrected Basic v1 and both
cache inputs. Project image 3bd340bcd04ffa795e5882658f9511064f43cc04622b192d56ca2e38bb18eec4;
build image da68550d6850240de02b53ea0f9c19ef57b3608d0ffaebfe1ec563b0845d30e8.
Before selected hosted rerun: proven offline startup replaces the prior failed
boundary; exact catalog agrees with current retained descriptor. Same full Basic
lifecycle, native target/preflight and exact cleanup; no timeout or retry changes.

Hosted run e2e-d203ed10166a, prj_01m4etchv5fm5be0z42zev3f9k, passed hydration,
all exact manifest bytes, frozen installation and pnpm check. First failure was
fixture line 152: scanning every SQLite file counted Miniflare cache/KV/R2 and
observability storage plus D1 namespace metadata, not an application database.
Pinned Miniflare D1 getServices initializes shared/explorer namespace storage even
without bindings; existing stale-caller native proof already excludes exactly
metadata.sqlite and its WAL/SHM within v3/d1. Reuse that exact actual-D1 check,
retaining source no-binding/no-migrations and PG/provider/candidate no-D1 proofs.
No product or timeout change. Full owned cleanup verified at 22:35:19.927 UTC.
Before next hosted acceptance: native Basic now owns the same actual-D1 check;
focused native and tooling proof run first. Root gate is already green for product
inputs; rerun freshly for the final test candidate. Then selected full hosted path
is required because remaining Working/recovery/Live cannot be proved offline.

Final focused actual-D1 native proof passed 1/1 (45.10s), three owned creations,
zero residue; tooling/Platform typechecks passed. Final fresh complete gate on
clean assertion candidate: 29/29 tasks, zero cached, 1,794 tests, 2m39.384s.
Current hosted run e2e-99c6b5c1a0a7, prj_01m4etme3gfcssgxvskzwz3fty: exact
hydration/frozen check, Working UI/API/HMR, source-only checkpoint and recovery
passed; physical destroy returned 22:39:43.957 UTC. Live proof remains in progress.

Hosted provider failure after product build success: exact Workflow
 deployment-01a11dab-ef07-7a85-b513-57dfb8fb2661, version
b17d38b3-1922-4a85-bb2a-c7af1f069428, admission succeeded, build attempt ran
22:39:33.280–22:40:17.753 UTC and failed Workflow persistence with
WorkflowInternalError / "Attempt failed due to internal workflows error".
PostgreSQL build step succeeded; deployment stayed building, all later steps
pending. This is provider execution evidence, not an inferred Basic source failure.
No automatic phase replay or timeout increase. Canonical DeploymentService.cancel
used actual exact synthetic owner, exact private receipt, read-only terminal
Workflow evidence and absence of candidates/activations; no restart/provider put.
Run observed cancelled (failure, not pass), ordinary cleanup then verified all
owned resources removed 22:46:30.995 UTC; settled private receipt removed.
Next experiment: one bounded fresh full hosted Basic attempt on unchanged final
candidate, to distinguish isolated provider Workflow persistence failure from a
reproducible boundary. A cheaper local test cannot establish provider persistence.
No automatic retry in product or harness. If same failure repeats, stop fresh
journey repetition and reassess observation/provider health; cleanup stays mandatory.

Final fresh hosted pass e2e-1d83de063128 completed normally in 237.87s with every
Working/recovery/Live/no-D1 assertion intact and no public/provider retry. This
rejects a reproducible Basic source/product failure at the prior Workflow boundary;
the earlier WorkflowInternalError remains recorded as provider evidence only.
Cleanup verified at 22:50:55.109 UTC, zero failures. Source/build/candidate/route,
Project, synthetic identity/workspace and native resources were removed through
existing fixtures. No further full gate required for completion-record-only edits;
final docs/static/focused checks follow exact scratch/receipt removal.

Final residue audit: tracked/untracked diff is task-owned only; no temporary scripts
or debug configuration. Completion docs/static checks and focused registry 6/6 +
image-contract 14/14 passed after settled receipt cleanup. Scratch logs/probes were
removed after preserving the bounded failure/acceptance records above. No unresolved
owned resources. Terminal provider Workflow history remains normal diagnostics.
