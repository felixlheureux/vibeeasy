# Task 513 — Retire deployed preview resources and accept the retained product

**Status:** Suspended by human instruction, 2026-10-14. Coherent development publication and exact preview-resource retirement succeeded; retained-product hosted acceptance failed. No further retry is authorized until the human resumes this task. Cleanup/termination evidence and the deleted Project's separate private-state limitation are recorded below. **Priority:** P0. **Parent:** [505](505-hosted-preview-removal-plan.md). **Predecessor:** 512. **Final development acceptance:** [513](513-preview-removal-development-acceptance.md).

**Handoff:** [Current suspended state](#suspended-handoff--2026-10-14). The human explicitly advanced the queue to 453; that does not complete or resume 513. Earlier checkpoints below are chronological evidence.

## Task-size gate

One integrated acceptance verdict with 3 coupled milestones and the failure model below. Follow [TEMPLATE.md](TEMPLATE.md) and [task-authoring.md](../docs/task-authoring.md); recheck the actual caller inventory before coding. Split additional independently mergeable outcomes rather than exceeding three milestones or creating a generic framework. Task 452 is in flight: do not edit, reopen or absorb its implementation or acceptance. Preserve concurrent commits and completed evidence.

## Goal

Prove complete hosted-preview retirement on the authorized development deployment.

## Why now / dependency

Local deletion alone does not remove the deployed Worker, route, certificate SAN, secret or old bootstrap consumers. This is the final removal gate before 453 resumes; it does not run the later workspace/autosave redesign. Follow [README.md](README.md) for execution order. All implementation children remain local until 513 publishes the coherent removal; no partial hosted cutover or compatibility bridge.

## Required context

Read root AGENTS.md, docs/README.md, TEMPLATE.md, parent 505 and the applicable owners: docs/local-development.md; docs/platform-infrastructure.md; docs/resource-naming.md; docs/testing.md; docs/debugging.md; docs/doppler-bootstrap.md. Inspect current source and predecessor evidence; task paths are a starting map, not permission to overwrite newer correct code.

## Current implementation / starting map

- 506–512 completion ledgers and final source/config/infrastructure candidate.
- scripts/deploy-platform.ts and scripts/infra.ts — supported development deployment/plan/apply.
- Exact development OpenTofu state/resource identity and generated Wrangler bindings — never commit secrets/plans/state.
- Current cloud native/auth/Project/source/Live fixture owners and 434's retained cleanup/host-deferral evidence.

**Known-good pattern:** Reuse existing development rollout, provider identity inspection, source backup integrity and fixture-owned cleanup. This acceptance task routes defects to narrow owners instead of implementing another recovery framework.

## Engineering-quality gate and proof obligations

- Candidate → one coherent final Worker/dashboard/image/template/config set → local HEAD is not serving identity.
- Source ownership → old bootstrap/sourceRef consumers and live unsaved compute → verified exact durable source before removing dependencies; no broad reset.
- Provider/TLS → exact Worker/DNS/routes/secret/certificate ownership → bounded destructive set and active retained-domain TLS.
- Lost outcomes → inspect actual deployed version/state/provider object → never blindly repeat certificate or Worker mutations.
- Proof → stale endpoint absence plus retained real local/source/Live journey → local mocks and DNS NXDOMAIN alone are insufficient.
- Retain original useful failure/cause/phase and targeted secret redaction. Customer source/logs/screenshots remain untrusted; no provider secrets in public results.
- Follow docs/debugging.md: preserve first failure and actual serving revision, identify the owning clock and cheapest falsifiable check. Unknown cause never authorizes timeout increases, arbitrary sleeps or blind replay.

## Locked decisions / invariants

- Execute only after 506–512 and 452 complete. Scope is the existing development environment and exact preview-owned resources; production configuration is prepared but no production apply/delete is authorized. No new paid service or upgrade.
- Preserve current Project/source/DB/deployment state. Inventory old immutable bootstrap consumers; preserve their exact source using existing supported durability before removing old refs. A failed preservation blocks that destructive action. No Project-wide reset, destructive recovery, forged saved revision or automatic source rewriting.
- Use one coordinated rollout. Do not deploy intermediate missing-client/server/schema/image/template combinations or resurrect legacy routes for mixed-version support. Existing stale clients fail normally and can reload.
- For shared TLS replacement, establish and verify retained apex/Live certificate coverage before deleting the old shared pack. Preserve Auth/API/dashboard Custom Domains, Live DNS/route, production routing KV, candidate workers and auth root.
- Remove the deployed preview Worker (including direct workers.dev/custom-domain/route access), exact preview DNS/routes, dead service bindings/config/secret entries and obsolete shared certificate preview SAN through their real owners. No Terraform state-only deletion, disabled Worker, dummy endpoint or orphan resource as completion.
- Current human/agent workflow must use confirmed Live review with optional local server/Chromium. Test fixture publication is explicit; visiting the dashboard cannot publish or wake compute.
- Preserve 434's named-host image-consumption deferral and unresolved earlier cleanup. This task certifies removal; it cannot convert that separate evidence into a pass.

## Implementation decisions still open

Choose exact helper/file extraction, focused test names and routine UI composition where applicable after current-source inspection. These choices cannot change the product removal, no-compatibility requirement, source safety, trust model or stated environment scope.

## Scope

Integrated development rollout, exact resource retirement and acceptance only. No broad implementation, performance campaign, customer incident replay, new preview/staging service or 492/489 reset. Inventory a shared/unowned object and stop its deletion rather than expanding scope.

Expected touch points are the starting owners above and their directly coupled tests/docs. Adjacent exports/generated files may change only to complete this outcome. Unrelated implementation, in-flight 452 and completed acceptance records are excluded.

## External research questions

Revalidate 511's pinned provider/TLS/deletion findings immediately before execution, including current ownership and active certificate coverage. Inspect current deployment/delete commands and secret-store ownership without printing values. Dated source research is not proof of live provider state.

Record exact pin/runtime, official source, supported mechanism, guarantee versus observation, whether the assumption remains valid and its implementation consequence. If no external mechanism changes, say so; do not manufacture a research or provider exercise.

## Implementation playbook

### Milestone 1 — Freeze candidate and review exact preservation/retirement inventory

**Deliverable / implementation:** Confirm fresh deterministic evidence, matched generated configs and old sourceRef consumers. Record provider IDs privately with ownership, action and retained dependencies. Preserve exact source first; plan shared TLS and Worker/DNS/secret deletion. Verify production is excluded.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** A reviewed destructive set and verified source/retained-service prerequisites are required before apply; unknown ownership or failed preservation blocks the affected action. Fix a red boundary before the next milestone.

### Milestone 2 — Roll out and retire exact owned resources

**Deliverable / implementation:** Use the supported development release path and staged TLS/resource sequence. Observe replacement certificate Active before old pack removal. Remove old Worker/direct ingress/route/DNS/secret bindings and inspect state after any ambiguous result.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Record actual Worker/image/template/catalog/config versions and exact provider deletion/absence receipts; never infer absence from one failed browser request. Fix a red boundary before the next milestone.

### Milestone 3 — Accept retained behavior and clean fixtures

**Deliverable / implementation:** Run disposable synthetic Project creation, source read/edit/checkpoint/download, optional native App login/interaction/image and confirmed Live release review. Check stale preview REST/host/upgrade requests have no runtime effect; verify Auth/API/dashboard/Live health and previous-release continuity. Complete fixture cleanup and final repository/provider residue inventory.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** No preview residue, source loss, retained-service outage, unexplained skipped proof or unresolved task-owned resource can be hidden under a completion checkbox. Fix a red boundary before the next milestone.

## Failure / recovery cases

| Condition | Required result |
| --- | --- |
| Source cannot be confirmed durable before dependency retirement | Block that action, expose exact cause/owner; never delete or overwrite source. |
| Certificate replacement is not Active | Keep existing coverage; inspect rather than remove/retry blindly. |
| Deploy/delete response lost | Inspect exact version/resource/state before deciding next action. |
| Some preview resource is still reachable or configured | Gate remains incomplete; route to exact owner, no inactive-resource exception. |
| Required provider access is unavailable | Report blocked/remaining proof honestly; local green is not hosted retirement. |

## Tests and verification ladder

From the repository root with the documented Node/pnpm and native/DB prerequisites, inspect the current scripts and begin with:

~~~bash
corepack pnpm docs:check
corepack pnpm check:architecture
corepack pnpm check
# Then the exact retained focused cloud/native/Live selectors from 512 under the documented development test target.
~~~

Before each costly run record candidate, question, narrower proof gap, owned fixtures and cleanup. Reuse exact matching evidence without repeating full suites after every edit. Verify actual selectors and discovery. Record local/native/hosted/host-consumption results separately and no global resource sweeps.

These are current starting selectors, not permission to claim removed/new files exist or empty runs passed. Update commands after moving assertions. Use focused checks during debugging, then affected package checks, architecture checks for changed boundaries and docs:check. Run the required fresh corepack pnpm check on the final clean candidate; inspect actual CI triggers rather than claiming push ran tests. Real provider/host proof is separately owned by 513/434 as stated.

## Documentation impact

Reconcile the specific active docs listed in Required context in the same implementation diff as their owned behavior. Each changed contract has one authoritative document; link elsewhere. Planning is not deployed truth. Delete obsolete feature instructions at the assigned owner and repair incoming links; no legacy archive or backward-compatibility guide.

## Acceptance criteria

- [x] One identified development candidate contains all removal children and required fresh deterministic evidence.
- [ ] Exact affected Project source is preserved and no unrelated data/production resource is changed.
- [x] Preview Worker/routes/DNS/secret/bindings and old shared preview certificate coverage are fully retired with provider receipts.
- [x] Auth/API/dashboard and Live routing/TLS/previous release remain functional and independently owned.
- [ ] Stale preview requests cannot issue credentials, forward app traffic, wake compute or reach another Project.
- [ ] Actual native App/auth/image, source/checkpoint/download and confirmed Live review work on matching artifacts.
- [ ] Repository/config/catalog/docs residue inventory is clean, fixtures are settled, and distinct unrun 434 obligations remain explicit.

## Stop condition / non-goals

Stop when this outcome and its named proof are complete. No feature flag, legacy reader, compatibility alias, disabled preview implementation or replacement hosted preview. Retain on-demand local app execution, Chromium, source durability, production health checks and Project isolation. Do not pull future workspace/autosave changes into this task.

## Completion report

Use TEMPLATE.md's exact fields: Implemented; Engineering evidence (authoritative path, invariants/atomicity/concurrency, config ownership, applicable rules/proof, shortcuts avoided); Research (actual official source/pin and consequence); Tests (exact selectors/discovered cases/revision/results); Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations from task; Follow-ups intentionally not done. Also report Debug residues: removed / intentionally retained with reason / unresolved with exact safe next action. Update 505's ownership/assertion ledger and the queue only when evidence supports it.

## Retained evidence from retired preview-only instructions

Task 512 deletes obsolete feature instructions, not provider state. The historical
namespace cutover observed certificate `26696690-7312-45a1-8615-73f0dcec3fd2` Active
for `vibeeasy.dev` and `*.preview.vibeeasy.dev` (Google/TXT/90 days). Its reviewed
cutover replaced broad first-level wildcard routing with dedicated proxied AAAA
`100::` and `*.preview.vibeeasy.dev/*`, preserving exact Auth/API/dashboard domains.
This historical identity is inspection context, never current deletion authority;
511's staged plan and fresh exact ownership inventory remain authoritative.
That run's two-Project HTTP/HMR proof passed; its dashboard check failed at a stale
expectation, emitted cleanup, and remaining dashboard acceptance was explicitly
deferred to the later integrated owner. The aggregate command failed, not passed.
Historical native/image failures, named-host deferral and private-DO cleanup remain
in 428/434 and the pre-415 ownership record; none is erased or relabeled by 512.

## Execution checkpoint — 2026-10-14

Implemented: inspected candidate `a4d5157c` (clean worktree, completed 506–512),
ran fresh deterministic acceptance and inventoried the exact development state,
provider resources, deployed bindings, catalog and Project source prerequisites.
Milestone 1 is blocked below; milestones 2–3 were not admitted. No product code
change, deployment, migration, state move, certificate order/deletion, DNS/route
deletion, Worker deletion, secret change or compute destruction was performed.

Engineering evidence:
- authoritative path reused: `buildTofuChildEnv` → read-only development state;
  Cloudflare GETs → exact provider identities; read-only PostgreSQL → catalog,
  current checkpoint and source ownership; existing `CloudflareFixture` private
  loopback operator → safety checkpoint and bounded R2 archive verification.
- invariants/atomicity/concurrency model: migration 0030's source-preservation
  guard remains intact. No migration transaction or DB write was issued by the
  inventory. Other development activity continued during inspection: the second
  Game Project independently acquired a ready checkpoint. No global quiescence
  or coherent cutover is claimed. A failed preservation blocks the rollout.
- config/constant ownership: existing development `dev_ops`/`test` projections,
  pinned Wrangler 4.147.0, OpenTofu 1.13.0 and provider 5.23.0; no config, dependency,
  budget, timeout, retry policy or production target changed.
- applicable rules/proof: exact tracked resource IDs match 511's inventory at
  development state serial 38. Provider GET confirms the old three-host pack
  `6fd5b869-699c-4674-b000-79e65b585d85` Active, preview DNS/route still present,
  and retained Auth/API/dashboard Custom Domain and Live route identities
  unchanged. `sandbox-dev` still exists; API/dashboard retain old preview vars
  and API retains `SANDBOX_ACCESS_SECRET`. These are pending retirement, not
  accepted absences. No incoming service binding to `sandbox-dev` was observed
  in the five inspected Workers; recheck before eventual deletion.
- shortcuts avoided: no reset, forged checkpoint, template/source rewrite,
  impersonation, fence clearing, new debug endpoint, partial deployment,
  state-only deletion, forced Worker deletion or source-preservation waiver.

Research: rechecked [Cloudflare ACM rotation](https://developers.cloudflare.com/ssl/reference/certificate-rotation/)
and [Wrangler commands](https://developers.cloudflare.com/workers/wrangler/commands/#delete).
The documented create → Active → delete sequence still applies. The pinned
5.23.0 subset-diff suppression and absent wait option remain as established by
511's real isolated-provider proof; no new provider-plan observation or upstream
source retrieval success is claimed here. Replacement/readiness and non-forced
deletion were not exercised because source preservation failed first.

Tests:
- `corepack pnpm docs:check` and `corepack pnpm check:architecture`: passed.
- Fresh `corepack pnpm check`: **32/32 tasks successful, zero cached,
  4m19.376s**, exit 0. Includes Platform unit 636, PostgreSQL integration 513,
  Worker 97 plus App-auth 13, CLI Worker 8, dashboard 360 and root 353 cases;
  existing Auth/templates/Dispatch/DB/type/build/static tiers passed.
- Effective runtime candidate is `a4d5157c`; subsequent edits only record this
  task evidence/parent/queue blocker. Final docs/architecture checks are rerun
  after evidence recording and operator/scratch cleanup.
- Migrated cloud/native/Live product acceptance is unrun: deploying a candidate
  whose catalog migration cannot safely execute would violate milestone 1.
  Neither local green nor current health substitutes for hosted acceptance.

Failure/recovery evidence:
- Four Projects were inventoried. Old Game bootstrap consumer
  `prj_01m4w1ns1tfj7af5jpkbnttcj2` (internal
  `01a1381a-e43a-7c8e-a796-569aebad3242`) has checkpoint sequence 0, no current
  ready checkpoint/owned archive and a stopped native instance. Its old Game
  source reference remains in the live catalog; migration 0030 cannot pass.
- The existing private safety-checkpoint request for this exact Project returned
  HTTP 500 with intent `01a13c6b-cb31-7186-bf74-7408dfdb629f`. PostgreSQL reinspection
  still found no ready checkpoint. Do not replay it: its exact terminal native
  effect/receipt was not inspected. The helper discarded the HTTP error body;
  exact-intent diagnostic lookups found no event, which is not proof of no effect.
- Independent protected events for that same Project show the existing
  `workspace.recovery_required` / `source_preserving_recovery_blocked` fence in
  `maintenance.checkpoint`, operation `01a13822-036d-724b-84f2-2eded9435706`,
  origin error `b5db497b-d997-488b-ab54-ecf1c6d8e8db`. These background-operation
  events establish a preexisting blocker, not the exact cause of our HTTP 500.
  Private coordinator/continuity/destruction records were not inspected; do not
  infer disk loss or authorize hydration/reset from the stopped provider state.
- An earlier local operator request used UUIDv4 and was rejected HTTP 400 by its
  UUIDv7 framing guard before remote admission; corrected only that scratch
  caller. The admitted request above was issued once, without blind retry.
- The other Game Project `prj_01m4y5asp8e61902wpe30x15ac` independently gained
  a ready checkpoint during this run; our sequential script stopped before its
  call. Its owned R2 archive verified at 123406 bytes, SHA-256
  `8d7dbd3d16914338b52b6ffa31e58186d1d244fb395971db15c9274569f60fd9`.
  Existing Website checkpoint 5 also verified at 510693 bytes, SHA-256
  `c1dd3435fd6f68e718c9c8d7d8b59c20cf124cccc8cef1509e940ce246a758b1`.
  A second Website Project has no checkpoint but uses the unchanged Website ref.
  Archive verification does not establish coverage of later unsaved work.

Provider/cloud/AX evidence: current Auth/API `/ready` and dashboard HTTPS return
200. Actual Auth release is `cf1e23190c929fff5c81dcb6c010fd851a528a47`; API release
is `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. They are older serving identities,
not this candidate. Migration 0030 is unapplied (30 existing journal rows, through
0029); old App/Basic/Game catalog refs remain. No new certificate, post-retirement
TLS/absence/Live-continuity, native App/auth/image, dashboard publication or host/AX
acceptance is claimed. 434's named-host deferral and earlier private-DO cleanup
remain unchanged.

Docs impact: task/parent/queue evidence only; no active architecture or supported
workflow changed. Deployed retirement remains explicitly pending.

Deviations from task: stopped at the task's mandatory failed-preservation gate.
No acceptance criterion was waived and the queue remains at 513.

Follow-ups intentionally not done: privately inspect the exact blocked Project's
coordinator recovery/effects, native continuity/destruction and failed-intent
receipts through authorized tooling. Preserve extant source and settle admission
before any further checkpoint. If source preservation cannot be proven, an exact
separately attributed operator decision is required; this task authorizes neither
source loss nor deletion. Then refresh all source/provider inventories under
admission quiescence before the staged TLS/catalog/image/Worker rollout. Do not
start 453, reset 492/489, delete the Project or deploy around migration 0030.

Debug residues: both loopback operators closed with `cleanup(undefined)` (no
Project destruction). Temporary state/outputs, source metadata, scripts and logs
are removed after retaining this bounded evidence. Existing resources remain
owned by their Projects/platform; the failed preservation intent and preexisting
source fence are unresolved as described above. No task-created cloud resource,
new fixture Project or intentionally retained debug probe exists.

## Authorized blocking-Project deletion — 2026-10-14

Human direction after the checkpoint above: **"just dfelete that project and its
resources"**. This authorizes deletion of the exact blocked Project and loss of
its uncheckpointed source. It supersedes the preservation-only restriction for
this one Project; other Projects/shared infrastructure remain excluded.

Implemented: removed **Tamagotchi**, `prj_01m4w1ns1tfj7af5jpkbnttcj2`
(`01a1381a-e43a-7c8e-a796-569aebad3242`). Operator receipt:
`6aa64804-8f40-4f9e-ad80-fb6a88a479ca`.

Engineering evidence:
- authoritative path: exact PostgreSQL inventory/row lock → durable archive
  admission → existing private `WorkspaceOperations.destroyWorkspaceCompute`
  with `operator_retirement` attribution → verified provider result → exact
  database deletion after rechecking resource ownership. No DB transaction was
  held across network calls.
- invariants/concurrency: all nine Project-owned tables were empty: checkpoints,
  source backups, DB snapshots, deployments, candidates, activations, build
  artifacts, production databases and migration runs. Deployment pointers were
  null and serving route absent; no creation-idempotency response referenced it.
  Each transaction selected only the exact UUID and refused changed inventory.
- config ownership: existing development test projections/provider identities;
  no code, dependency, budget, namespace or Worker change.
- retained resources: Spyro `01a132b9-5cfa-7af4-9308-356dee64225b`, Pointsys
  `01a13b21-2125-76e2-8300-5c6d5798dd52` and JumpMan
  `01a13c55-66c8-7182-900b-9670c1d0954c` remain present and unarchived.
  No source/runtime operation targeted them; auth/ownership Workspaces and
  shared infrastructure were preserved.
- shortcuts avoided: no prefix deletion, shared namespace/bucket deletion,
  forged checkpoint, fence repair, blind retry, public delete endpoint or reset.

Research: the current [Container API](https://developers.cloudflare.com/api/resources/containers/)
supports exact instance observation; compute destruction uses the owning DO.
The [DO REST inventory](https://developers.cloudflare.com/api/resources/durable_objects/)
does not expose per-object KV purge. [Data Studio](https://developers.cloudflare.com/durable-objects/observability/data-studio/)
cannot write KV-API records; the [owning storage API](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)
requires an implemented private object method. No unsupported endpoint/editor
or namespace-wide deletion was attempted.

Tests: actual development preflight/postflight passed. Destruction returned
`{ destroyed: true }` at 22:04:10Z; exact instance
`83876b7e7e8b8f24001511e52437f91ccb39cbe5636a12241c2f3aaf0876512c`
remains reported `stopped`. Database deletion committed at 22:04:12Z; read-only
postflight confirms row absent, all nine ownership tables empty, serving route
HTTP 404 and retained Projects intact. A fresh affected-bootstrap-consumer query
is empty; JumpMan independently advanced to another ready checkpoint. Earlier
full local acceptance applies to unchanged executable code; final docs,
architecture and diff checks rerun after evidence/scratch cleanup.

Failure/recovery evidence: all requested archive/destruction/database actions
returned confirmed outcomes; no mutation was replayed. The failed checkpoint
intent above was not retried or reclassified as successful.

Provider/cloud/AX evidence: real hosted destruction/deletion, no mocks. No recorded
source/Live/D1/build/Workflow resources existed for this Project. No hosted
preview rollout, retained-product acceptance or AX claim.

Docs impact: task/parent/queue evidence only; active contracts unchanged.

Deviations / unresolved resources: **private-state purging remains incomplete**.
The selected ProjectCoordinator, ProjectMaintenance and ProjectSandbox may retain
KV coordination/continuity/backup/destruction receipts. Provider inventory retains
stopped-instance metadata. The deployed operations destroy compute and clear its
own work/alarm but cannot delete all three objects' storage or certify the
maintenance object's alarm inactive. PostgreSQL deletion does not erase private
source fences. Existing pre-415 private-state residues are unchanged.

Follow-ups intentionally not done: a separately scoped private operator purge
must verify exact deleted PostgreSQL ownership, settle/reject stale callbacks
and remove only this Project's state/alarms. Never delete a shared namespace.
The initial source blocker is removed; before resuming rollout, refresh retained
source/provider inventories, verify latest archives/continued-work coverage and
settle this task's private-state cleanup. No unrelated Project deletion is allowed.

Debug residues: loopback operator and DB connections closed; task-owned private
scripts/manifest/logs removed after retaining this bounded receipt. No temporary
cloud Worker or fixture Project created. Unresolved external state is exactly the
selected private records/provider metadata above; full resource absence is not
claimed.

## Resumed rollout — 2026-10-14

Candidate: `a4d5157c4c9ac4b85dcf06ea865e970e531ea4ee`; runtime source is
unchanged, with added hosted stale REST/BFF/Host/upgrade assertions in the existing
Project-access journey. Docs impact: testing/configuration/infrastructure and
local-workflow owners will describe the actual final rollout, with task evidence
kept here. The initial Tamagotchi deletion limitation remains explicit; it is not
authority to mutate other Projects or shared DO namespaces. Preview retirement
does not require rewriting workspace coordination to purge earlier private state.

Expensive-run checkpoint: verify the final preview-free development candidate,
not a new runtime design. Fresh source inventory found only retained Spyro,
Pointsys and JumpMan; all native instances stopped. Exact current Spyro/JumpMan R2
archives verified against PostgreSQL size/SHA-256; the only affected Game consumer
has a ready checkpoint. Website refs are unchanged. Live route/candidate identity
and HTTPS 200 baselines were recorded for both active applications; Auth/API/
dashboard also returned 200. No production-environment apply is admitted.

TLS observation: live state serial 38 matched 511's exact IDs. Existing ACM quota
was 4/100; old three-host pack Active. The old pack was moved under the state lock
to the temporary tracked retiring address, never removed from state. Reviewed
saved targeted plan created exactly one apex/Live pack, no changes/deletions.
New pack `e8ce95b9-f368-4a1e-992e-42a7c96a0c68` progressed from validation to
deployment to **Active**, with both leaf certificates Active. Old pack remains.
Pinned provider source was rechecked: `ModifyPlan` still suppresses subset host
changes. Reviewed full staging plan has exactly the preview DNS/route deletions;
retained domains/Live/namespace/KV and both packs are no-op.

Next costly operations: after the complete local gate, run the ordinary guarded
catalog migration, then the supported development Auth→Platform/image→Dispatch→
dashboard release. Narrow checks cannot prove provider publication or matching
image/catalog/browser behavior. Then apply only reviewed preview routing deletion,
remove old TLS after another Active/HTTPS check, delete only `sandbox-dev` without
force and remove only the retired signing key. Unknown outcomes require exact
state/provider inspection, never launcher replay. Private staging/state/plans and
logs stay outside the repository and are removed only after settled receipts.

Hosted acceptance selection: existing golden development loop, canonical App
template/native auth/HMR/Live, container verification, checkpoint download,
Project access/stale requests and exact production-release/failure preservation.
Each suite owns disposable synthetic identities/Projects/provider fixtures and
existing teardown. Run selected suites, inspect first failure and clean exact
resources before another experiment; no timeout increase or empty discovery pass.
434's separate named-host image-consumption deferral remains unchanged.

First rollout failure: registry layer commit timed out awaiting response headers
while pushing the Project image. Auth version `bfcaecf6-513e-4f52-8b33-a497440014b9`
serves the target release. Platform deployment entry changed during secret sync,
but actual `/ready` still serves `81c8699067ec080c54dd80a96a5bf990e3aff4f0`;
Dispatch/dashboard are unchanged. Exact attempted remote manifest
`api-dev-projectsandbox-project:wrangler-mv8paew5` is absent; exact local image
`sha256:8846054ba5564f966f6d0b09ab65215ea919a8f9bc8ced6734ae91dc79175688`
remains. No launcher replay or timeout adjustment. Narrow next experiment is the
documented `wrangler containers push` of that exact retained image. OCI layers
are content-addressed and existing accepted blobs are reusable; this does not
replay Project commands or publish another Worker. Inspect its manifest before
resuming Platform/Dispatch and dashboard through existing scoped launcher flags.
Cloudflare image-management/deployment docs and the pinned 4.147.0 image-push
source were checked; metadata alone is not serving-revision proof. Signed registry
upload URLs stay private and are omitted from retained evidence.

Manual upload handoff: the human reported internet issues and requested the exact
command to run personally. The focused push reused accepted layers but had not
settled. Stopped only its exact local process tree (wrapper PID 66053 and its
verified descendants) for a non-competing handoff; cancellation is not proof of
provider rollback. Keep the exact local image and private staging directory
`/private/tmp/vibeeasy-513-final` until resumed. The human runs `doppler run -p
platform -c dev_ops -- node --import tsx
/private/tmp/vibeeasy-513-final/push-known-image.mjs` from the repository root.
On return, inspect the exact remote manifest and actual serving/images before
resuming the scoped deployment. Old preview resources/TLS remain intact; migration
0030 and Auth publication are already confirmed. Task 513 is still in progress.

Manual push settled: human supplied the digest receipt; a fresh authenticated
registry manifest GET returned 200 and its independently computed SHA-256 matched
`8846054ba5564f966f6d0b09ab65215ea919a8f9bc8ced6734ae91dc79175688`
(5,045 bytes). Plain Docker inspection lacked credentials; no image replay was
used to resolve that observation failure. Resume only the supported
`development --platform-only` launcher, then `--dashboard-only`; Auth and catalog
migration already succeeded. The new evidence is a complete exact remote image,
which permits publishing the remaining coherent release. Actual readiness and
image references, rather than version metadata alone, remain acceptance checks.

The scoped launcher confirmed the Project and migration images already exist
remotely. Build-image upload failed with a Docker network `broken pipe`; its
secondary missing-local-tag error followed Wrangler's source-tag cleanup and
does not identify the original failure. API `/ready` still serves the old release.
Exact retained build image is
`api-dev-deploymentbuildrunner-build:wrangler-mv8qhqw8`, manifest digest
`sha256:5826e9438f19336eadbe69504b0e0ce241bdcff9cf2878e25ba3fe0d62804184`.
No repeated launcher run is admitted to diagnose upload. The human clarified that
**all container pushes are human-owned**; give exact commands and wait for the
receipt. Do not initiate another automatic push. A private fixed-image helper
`/private/tmp/vibeeasy-513-final/push-build-image.mjs` uses the canonical sanitized
Wrangler development environment for the remaining upload.

Human confirmed all container commands completed. Fresh authenticated registry
GETs verified all three exact deployment manifests: Project `8846054b…`, migration
`6840bf32…`, build `5826e943…`, each HTTP 200 with independently computed matching
SHA-256. The separately rebuilt migration tag has different manifest metadata;
the unchanged exact migration digest required by the supported deployment remains
present. Resume the scoped launcher with a private PATH Docker wrapper refusing
`push`/`--push`: all future container pushes remain human-owned. This is a local
operator guard, not a committed runtime/configuration change.

Final scoped publication succeeded without any automatic push. All three images
were found remotely and prepared successfully. Platform version
`2bb4c2c8-c9a7-4585-80a8-0305e898c874`, Dispatch
`3e7b1d74-6929-47f2-acdb-bd89464b4ac9`, dashboard
`41365927-a4e6-4b3c-a54c-7320e39aad73`. Auth/API actual `/ready` both return the full
target release; dashboard and both existing Live URLs return HTTPS 200. Exact
existing Live route JSON is unchanged. The fresh full saved retirement plan was
reviewed: only DNS `8b2e80b4f77d51412d4798d593a8820d` and route
`f902542ca776410486b44ae95254dcfc` delete; all retained resources and both packs
are no-op. Apply that exact plan, then separately review old-pack destruction
after another Active/TLS check. Cloud acceptance remains unrun at this point.

Retirement mutations settled: reviewed routing plan applied **0 added / 0 changed /
2 destroyed**. Fresh replacement GET again showed Active apex/Live coverage.
Removed the temporary declaration, reviewed a full saved plan with exactly the
old pack `6fd5b869-699c-4674-b000-79e65b585d85` deletion, and applied it successfully.
The replacement remains at the original stable resource address. Fresh Worker
reference/tail checks were empty; non-forced Wrangler deletion confirmed
`sandbox-dev` deleted, with only the ordinary exact-service prompt approved.
Wrangler confirmed only `SANDBOX_ACCESS_SECRET` removed from `api-dev`; Doppler
dev_ops then dev removal preserved every other secret name. No auth root rotation,
shared namespace deletion or production-environment mutation occurred.

Next costly acceptance: run the existing Project-access and App-template cloud
journeys first (`corepack pnpm test:cloud tests/cloud/project-access.cloud.test.ts
tests/cloud/app-template.cloud.test.ts --bail=1`, two discovered cases). New
evidence is successful coherent publication and exact retirement; local/provider
metadata cannot establish end-to-end native App auth/HMR, stale endpoint passivity
and Live browser behavior. Target is development with disposable harness-owned
synthetic identities, Projects, archives, DBs and deployment fixtures. Existing
teardown settles exact owned receipts. On first failure preserve useful sanitized
cause/phase and cleanup before another experiment; remaining four files stay
unrun until this boundary passes. No hosted image-rendering claim for Task 434.

Post-retirement provider proof: service and script GETs return 404; direct
`sandbox-dev.vibeeasy.workers.dev` HTTP and WebSocket Upgrade both return 404,
without cookies or redirects. Provider lists contain no preview DNS/route/Worker
or active certificate SAN; API/dashboard have no retired bindings, and the App
auth root remains present. Auth/API/dashboard Custom Domain identities and both
existing Live route JSON values are unchanged; all five retained HTTPS checks
return 200. A fresh **full** development plan returns exit 0 / no changes.
The old certificate's exact GET retains a `status: deleted` tombstone, rather
than 404; it is absent from the active list and state. The [current API schema](https://developers.cloudflare.com/api/typescript/resources/ssl/subresources/certificate_packs/)
explicitly includes `deleted`. This observed tombstone is not a retained active
pack; no repeated delete was issued. A scratch direct-upgrade check first used
fetch, which rejects Upgrade locally; corrected only that observer to Node HTTPS.
The final HTTP/upgrade observations above both reached the provider.

First hosted failure: App-template case reached successful OAuth/public creation
and dashboard Project navigation, then expected a removed `Working` heading at
`app-template.cloud.test.ts:168`. Current `WorkingWorkspace` renders the heading
`Development workspace`; its local overview tests confirm that workspace layout.
Run `cloud-8a4709f6`, Project `01a13cd0-5c2d-7dfe-8815-e7816530e531`, failed before
native compute existed. `CLOUD_CLEANUP` confirmed teardown at 23:47:45Z. The
two-file command failed, not passed; Project-access was not executed due to bail.
Hypothesis: stale test selector, not failed workspace admission. Correction changes
only that exact heading assertion, retaining source/native/auth/HMR/Live proof and
all timeouts. Smallest hosted regression is the one App-template case; its full
real path is required to reach later proof. Run after focused formatting/types;
same published runtime/images/catalog remain valid. Existing exact fixture cleanup
still owns every newly created resource. No redeployment or container push needed.

The corrected App run `cloud-1661f1ae` passed dashboard creation/passivity, exact
App manifest/Git source and generated `pnpm check` (66,281 ms), then native signup,
note visibility, cookie, signout/privacy, signin and reload assertions. Terminal
network observation failed with `notes.post.fetch.aborted.local.-1` (one unexpected
request failure). Exact native image matched `8846054b…`. Cleanup confirmed at
23:51:16Z for Project `01a13cd1-7c92-7e5f-b2b8-f6e87f0a7206`; this is a failed
aggregate, not accepted App proof. Buffered Vitest output had made the run look
stalled; an independent bounded read-only DB probe was healthy and a browser was
already running. No DB/product timeout was changed.

Hypothesis: stream cancellation after reading a response could explain an aborted
POST despite visible persisted notes. Cheapest local experiment: actual pinned
Chromium, loopback HTTP, ten POSTs with and ten without post-EOF reader cancellation.
Both produced zero request failures, rejecting that simple hypothesis. Next narrow
experiment strengthens the existing native helper with `savedResponse.finished()`
after status 201, retaining all network failure assertions; this distinguishes a
body/transport failure from merely receiving headers before later UI transitions.
Run only `container-verification.cloud.test.ts -t 'authenticates a native App'`
(one existing case, no generated full check or production publication). Prior
owned fixture cleanup settled. This exact native/browser boundary cannot be
proved by the local HTTP experiment; no blanket retry, mutation replay, failure
suppression or timeout increase is admitted. Fresh synthetic fixture and existing
teardown own its resources. Full App and remaining acceptance remain required.

Focused native result: **one passed / one intentionally unselected** in 71.09 s,
exit 0, on the same published artifacts. Signup/session/Notes/logout/privacy/
signin/reload, complete POST response, zero unexpected requests and image read
all passed with existing teardown. This does not prove a general explanation of
the earlier intermittent abort. Retain the response-completion assertion as a
stronger journey boundary. Next run the full App plus previously unrun Project
access cases on this candidate; their later HMR/checkpoint/Live and stale-access
assertions remain unproved. Narrow evidence cannot substitute for those phases.

Network interruption: full rerun `cloud-af26855a` failed during exact initial
source/generated checks with `fetch failed` caused by `read ETIMEDOUT`; host TLS
also emitted `EHOSTUNREACH`. Diagnostics timed out and native/PostgreSQL cleanup
failed, so no cleanup/absence or App pass was claimed. Exact fixture: Project
`01a13cd6-a289-72d3-8504-617b8b46a2dd`, workspace
`01a13cd6-8871-73c9-8e0c-be0cc3d57316`. Last successful in-run read showed sequence
0 and no deployment. Unknown exec was not replayed. Stop hosted fixtures until
exact ownership/native/deployment inspection and teardown settle. The human
confirmed a network issue and explicitly requested restart. Fresh bounded DB
observation is healthy; exact inspection now finds a stopped native instance,
no deployments and idle checkpoint `01a13cd9-90c7-7230-8651-a9bc9982415f` still
owned by this fixture. Existing cleanup is admitted only for this verified fixture.
One read-only tool launch hit approval-review timeout and succeeded on its
permitted retry; no product clock changed. Restart acceptance after cleanup,
on the unchanged published artifacts, without deployment or container pushes.

Interrupted fixture cleanup settled at 00:05:15Z: existing native cleanup returned,
the owned snapshot was deleted through its receipt path, owned source cleanup and
PostgreSQL Project/workspace/synthetic identity cleanup completed, and a fresh DB
query confirmed the exact Project absent. The local operator and DB clients closed.
Restart the two required App/access cases now; the human's recovered network is
the changed external condition. No unknown exec or deployment is replayed.

Final deterministic acceptance checkpoint: test changes are the stale heading fix,
complete native save-response assertion and retired endpoint/Host passivity proof;
runtime source remains the published HEAD. Focused Biome/cloud TypeScript, docs
and architecture checks pass. Run one fresh ordinary `corepack pnpm check` on this
candidate to cover the full repository rather than treating focused checks as
complete. Target is local deterministic DB/workerd/build/test owners, with their
normal isolated resources/teardown; no SaaS acceptance or cloud mutation is part
of that command. It is independent of the ongoing remote App fixture. Repository
audit shows only intentional test/docs/task changes and no untracked scratch files.
Private operator evidence stays outside the repository until final settlement.

Human stop condition for the current restarted run: **if it fails, mark 513
suspended, clean owned resources/processes, record the outstanding proof and stop
with normal termination; do not start another retry.** The in-flight App/access
command and deterministic gate may settle normally. Successful resource retirement
and published images are retained; suspension is not rollback or task completion.

## Suspended handoff — 2026-10-14

**Human direction:** this restarted run failed, so suspend 513, clean up and
terminate normally without another retry. Resume only on explicit instruction.
The human subsequently set **453 next**; queue advancement is not acceptance of
513 or parent 505. **All container pushes are human-owned**: provide commands if
needed; do not push automatically. This release's three images are already uploaded.

**Implemented:** coherent development publication of 506–512; guarded migration
0030; exact preview Worker/DNS/route/signing-secret/old-certificate retirement.
Runtime HEAD remains `a4d5157c4c9ac4b85dcf06ea865e970e531ea4ee`.
Intentional test diff: retired REST/BFF/Host/Upgrade/cold observation coverage in
`project-access.cloud.test.ts`, and the actual `Development workspace` heading
selector in `app-template.cloud.test.ts`. The diagnostic `savedResponse.finished()`
assertion was **reverted during cleanup**; `native-app-auth.ts` matches HEAD again.
Do not leave an unproved blocking observer as a fix.

**Engineering evidence:** reused the supported release launcher, guarded migration,
reviewed saved OpenTofu plans, non-forced Wrangler deletion and existing fixture
cleanup. Source pairs/checkpoints remain authoritative; no fallback, fence reset,
unknown exec replay, broad reset, timeout increase, auth-root rotation, production
mutation or second provider path was introduced. Final non-waking inventory finds
exactly Spyro, Pointsys and JumpMan, all stopped. Their Project/checkpoint/archive/
Git/deployment metadata matches the pre-cutover baseline. Spyro/JumpMan R2 bytes
again match exact digest/size; Pointsys retains unchanged Website bootstrap.

**Research:** Wrangler 4.147.0, OpenTofu 1.13.0, Cloudflare provider 5.23.0 and Neon
0.18.0. Official/pinned sources and consequences are linked above: ACM Active
before deletion, provider host-subset suppression, dependency-checked deletion,
content-addressed image reuse and deleted certificate tombstones. No version or
external mechanism changed.

**Tests:** fresh `corepack pnpm check` passed **32/32, zero cached, 4m3.334s**, exit
0, and terminated normally. Cloud TypeScript, Biome, docs and architecture checks
passed; final focused static checks follow probe removal/handoff cleanup.
The one native App case passed in 71.09s **with the temporary probe**, one other
case intentionally unselected. It is not complete acceptance of the final helper.
Latest `corepack pnpm test:cloud tests/cloud/app-template.cloud.test.ts
tests/cloud/project-access.cloud.test.ts --bail=1` **failed**, 255.60s, one App case;
Project-access did not run because of bail. Exact source and generated App checks
passed first (`pnpm check`: 73,499ms).

**Failure/recovery evidence:** latest run `cloud-390bd584`, Project
`01a13ce1-18f3-745b-8021-e34b9446eaa3`, workspace
`01a13ce0-f9d3-7a9b-b9ce-48f1beba1c08`, failed in native App Notes verification.
Save response headers reported 201, but response completion did not settle before
the native command timed out. Result: `execution_outcome: unknown`, `exit_code: 1`,
`timed_out: true`. Bounded cause: `phase=notes error=Error
other=notes.post.fetch.aborted.local.-1`, `Target page, context or browser has been
closed`. That closing error may follow timeout cleanup; it does not prove the
originating cause. Do not replay this exec or increase a deadline. The earlier
unmodified helper reached auth/reload assertions but failed the unexpected-network
counter on an aborted local Notes POST. Local Chromium's twenty-request stream
cancellation experiment did not reproduce it; one focused native run passed.
The discrepancy remains unresolved. No product correction is claimed.

The separate network-interrupted `cloud-af26855a` run had ETIMEDOUT/EHOSTUNREACH
and failed initial cleanup. After read-only ownership/native/deployment inspection,
its exact teardown settled at 00:05:15Z. Latest native cleanup returned at
**00:09:49Z**, and teardown completed without cleanup errors. Final DB inventory
confirms both fixtures absent. These are UTC times; the local handoff date is Oct14.

**Provider/cloud/AX evidence:** Auth/API `/ready` serve the full HEAD above, 200.
Publication versions: Auth `bfcaecf6-513e-4f52-8b33-a497440014b9`, Platform
`2bb4c2c8-c9a7-4585-80a8-0305e898c874`, Dispatch
`3e7b1d74-6929-47f2-acdb-bd89464b4ac9`, dashboard
`41365927-a4e6-4b3c-a54c-7320e39aad73`. Later secret deletion changes Platform
version metadata; actual readiness is authoritative. Exact image manifests verified
200/matching SHA-256: Project `8846054b…`, migration `6840bf32…`, build `5826e943…`
(full digests above); final publication reused all three without a push.

Deleted DNS `8b2e80b4f77d51412d4798d593a8820d`, route
`f902542ca776410486b44ae95254dcfc`, `sandbox-dev`, API/dev_ops/dev signing key
`SANDBOX_ACCESS_SECRET`, old pack `6fd5b869-699c-4674-b000-79e65b585d85`.
Worker/service GETs and direct ordinary/Upgrade requests return 404, no cookie or
redirect. Old certificate GET is a `deleted` tombstone, absent from active list/state.
Replacement `e8ce95b9-f368-4a1e-992e-42a7c96a0c68` is Active for apex/Live at the
original resource address; no temporary declaration/address remains. Full fresh
development plan has **no changes**. Domain/Live/namespace/KV/auth root identities
preserved. Final handoff health: Auth/API/dashboard and both existing Live URLs
HTTPS 200; both existing route JSON values unchanged. This proves retirement and
availability, not full product/native/host acceptance.

**Still required on explicit resume:** Project-access stale REST/BFF/Host/Upgrade
proof; full App HMR/checkpoint/Live; golden physical recovery/uncheckpointed loss;
container explicit startup/reuse/cold lifecycle; both checkpoint downloads; exact
production-release/failure preservation. Original selection is eight cases across
six files. Start diagnosis with the existing single native App selector, not another
broad App/generated-check/release run. Inspect exact request headers/body completion,
persistence and first browser failure on the matching image. Preserve bounded
sanitized causes; no timeout increase, shared reset, deployment/migration replay or
automatic container push. A credible fix still needs affected and complete acceptance.

**Docs impact:** infrastructure/configuration, architecture/App standard, agent/local
workflow, dashboard/design and testing owners reflect shipped development retirement;
this record preserves failed/unrun acceptance. Parent 505 remains incomplete.
**Deviations:** human-authorized Tamagotchi deletion, human-owned image handoff,
requested suspension and explicit queue advancement to 453. **Follow-ups intentionally
not done:** further native fixes/retries, remaining hosted proof, 434's separate
named-host image-consumption deferral, future workspace/autosave/diagnostics work.

**Debug residues/termination:** no task fixture Project remains. Browsers, loopback
operators, DB clients, acceptance/deployment wrappers and deterministic gate ended
normally; final process audit found no remaining task-owned process. The temporary
native probe was reverted. **Removed** the exact private scratch directory
`/private/tmp/vibeeasy-513-final` (including plans, state copies, staging, wrappers,
scripts and raw logs), preserving its symlink targets. Removed the two exact owned
failed-upload Wrangler logs containing signed URLs after retaining bounded evidence.
Tracked/untracked/ignored-path audit found no task debug traces, HARs, screenshots,
probes or scratch files. Pre-existing local state/logs/recovery files were preserved;
normal release images/build caches are intentional deployment artifacts. Only the
intentional test/docs/task diff remains. Final cloud TypeScript, Biome (two existing
environment warnings), docs/architecture and diff-whitespace checks passed after
probe removal. No further hosted test was run after the suspension instruction.

**Separate unresolved prior cleanup:** Tamagotchi
`01a1381a-e43a-7c8e-a796-569aebad3242` has private coordinator/maintenance/Sandbox
records and stopped-instance metadata. PostgreSQL/compute deletion settled;
deployed tooling cannot safely purge per-object storage/alarms. Earlier pre-415
residues also remain with their existing owner. No full private-state purge or
clean-completion claim is made. A separately scoped exact operator path is needed;
do not clear fences, delete a shared namespace or invent a purge on resume.
