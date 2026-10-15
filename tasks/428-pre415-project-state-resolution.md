# Task 428 — Resolve Pre-415 Project State Without Legacy Product Code

**Status:** Six obsolete Projects and their serving/source resources removed; retained private DO-state cleanup remains unresolved. **Priority:** P0 incident follow-up. **Direction:** 2026-10-12 Toronto, human explicitly rejects legacy support in product code and permits state repair or removal of pre415 Projects and their resources. This does not reorder unrelated queued implementation.


## Assignment and completion contract

Retained operator incident/handoff, not a newly assignable numbered implementation task. The exact filename distinguishes this historical 428 record from the separate browser parent.

Blocked: serving/source deletion is complete, but the exact private DO-state cleanup remains unresolved. Preserve the receipt and selected/protected IDs below; no automatic retry or shared-namespace deletion.

Executable children use [TEMPLATE.md](TEMPLATE.md) and [task-authoring.md](../docs/task-authoring.md): stable ACs, explicit scope/owners/failure proof, required gates, and the exact task-filename commit subject followed by push and remote verification. This index does not create a second implementation or acceptance authority.

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups. Parent closure requires all owned child outcomes and integrated gates, with exact limitations preserved. A planning-only update commits/pushes its own descriptive change; it never checks implementation criteria as passed.

Maintain a concise continuation record: completed children/criteria, exact blocker/question and resolution owner, evidence/candidate, owned resources, remaining work and safe next action. Preserve failed/unrun results and all previously scoped human deferrals.

## Scope and authoritative path

One outcome: resolve the obsolete Project state through an exact attributed operator action, with no legacy bootstrap/fence bypass in runtime code. PostgreSQL owns Project/artifact/provider ownership; native DOs own coordination/continuity; existing private operator tooling handles compute and recorded R2 objects. Provider absence must be verified before removing ownership records. Never delete shared namespaces/buckets or match resources by name prefix alone. Do not use test-run ownership assertions as authorization for customer Projects; the operator receipt must identify the human-selected IDs.

Existing implementation remains unchanged. A one-time migration/repair, if selected, must inspect retained recovery evidence and preserve the exact current source/D1 identity; missing evidence cannot be fabricated as historical checkpoint coverage. Removal, if selected, explicitly ends the selected Live applications and removes retained source. No new public reset/delete/repair endpoint or compatibility branch is approved.

## Confirmed preflight / reviewable removal set

Read-only development PostgreSQL inspection selects `source_continuity_bootstrap=false`, the persisted pre415 provenance, rather than guessing from a Git commit timestamp. Six exact Projects were returned:

| Project | Public ID | Source archives | Build artifacts | Candidates | Live |
| --- | --- | ---: | ---: | ---: | --- |
| funny little shooter game | `prj_01m4jacvn0fynanbr92657va9r` | 1 | 0 | 0 | no |
| Pew Pew | `prj_01m4k9d1phf02vft2xkwad6hjz` | 11 | 4 | 4 | yes |
| Spyro marketing | `prj_01m4rkgazce7rshh72bh6x750z` | 0 | 0 | 0 | no |
| Spryo marketing | `prj_01m4rkszdhekws4paxd9wfmtfr` | 11 | 1 | 1 | yes |
| Sonic Feet Maker | `prj_01m4rncphhfddvp7hxrhb2sgnt` | 4 | 4 | 4 | yes |
| premier projet | `prj_01m4rnw86sew69r0gwe77h1gvw` | 3 | 1 | 1 | yes |

Totals:30 source archive ownership records,10 build artifact records,10 candidate records,4 active deployment pointers. No development D1 snapshots, production database ownership records, or queued/building/deploying/reconciling deployments in this selection. These are database inventory observations; actual provider existence, terminal Workflow state, native effects and possible unpublished/orphan resources are not yet certified. Refresh the exact inventory before a destructive action; refuse changed/new ownership or unknown effects rather than broadening deletion.

Removal sequence for human review: persist exact selected intent/admission fence; inspect terminal workflow/provider/native state; explicitly stop selected compute with operator attribution; remove the four owned serving routes and verify read-only convergence; verify exact candidate account/namespace/tag/etag and delete; remove exact recorded build/source/snapshot objects and any verified integrity/receipt companion objects; verify provider absence; delete restrictive provider ownership and dependent Project records in database transactions. Inspect retained native coordination/continuity storage separately: destroying compute does not delete DO storage, and shared DO namespaces must remain. Any unsupported object-state cleanup stays explicitly unresolved; do not claim all resources removed from a PostgreSQL-only deletion. Unknown mutation outcomes are inspected, never automatically replayed.

## Blocked Project recovery candidate

Existing Project `prj_01m4rkszdhekws4paxd9wfmtfr` has current ready checkpoint11, finalized October12 at15:35:18 Toronto, source Git SHA `0f40bff576275b0ee9929c82d14c337af6ead1e1`. Copied its exact PostgreSQL-owned archive through the existing loopback R2 operator and verified221572 bytes and SHA256 `ac4fa2bbbcb88a460a0069e534c5ffe3da08e56b57fa6c79f9e14be40d3286f8`. No source bytes were printed, written to disk, restored into Project compute or committed. This proves retained archive integrity, not coverage of unknown newer unsaved work.

First archive-copy attempt passed the provider UUID as the object key and was rejected400 before R2 access. Corrected to the documented `development-source/v1/<provider-backup-uuid>.tar.zst` key; the bounded second copy verified integrity. Both exact operator processes/config directories were cleaned through existing fixture teardown. No Project compute was woken or mutated.

Current official [Data Studio documentation](https://developers.cloudflare.com/durable-objects/observability/data-studio/) distinguishes SQL data from KV API records; the continuity/coordinator records use KV API. Current [DO REST API](https://developers.cloudflare.com/api/resources/durable_objects/) inventory is not a private KV repair API. Existing [remote bindings support](https://developers.cloudflare.com/workers/local-development/bindings-per-env/) and pinned Wrangler4.147.0 were consulted for the existing R2 operator. No undocumented state-edit endpoint was invented and no legacy support code was added.

## Independent diagnostic launcher correction

Confirmed first failure: `pnpm diagnose` starts with the TypeScript loader, but its Doppler restart omits it and fails to resolve `scripts/diagnose/cli.js`. Small correction in `scripts/diagnose.ts`: pass `nodeArgs: ["--import", "tsx"]`, matching existing deploy-tool launcher usage. This changes only operator process startup, with no Project state/provider/runtime semantics, constants, credentials or API changes.

Validation:43/43 existing diagnostic/model/target/adapter root tests pass. Actual repaired `corepack pnpm diagnose 53fe6642-c46d-4d57-b52d-46023eaf9b31 --env development --since 24h --limit 10 --json` succeeds through Doppler and finds the original event. Biome passes with its existing undeclared CLOUDFLARE_API_TOKEN cache warning; documentation/whitespace checks pass. No full/cloud mutation gate was run for this one-line operator-launcher change. Earlier focused continuity tests passed2/2 as recorded in415; no product continuity behavior was modified.

## Pending action and cleanup

Subsequent human selection: delete the pre415 set, preserving Spyro. The human supplied the authoritative saved Project ID `prj_01m4sbjq7tfbt9621ndqq688jv`; PostgreSQL confirms its name is Spyro and `source_continuity_bootstrap=true`. It is a distinct post415 Project, not the old Spyro marketing entry. The exact six obsolete public IDs above are the removal allowlist; the saved ID is explicitly rejected by every mutation selector. The corrected interpretation was communicated before execution. The protected Project will be checked before/after, with no resource operation targeting it.

Costly operator-action checkpoint: question—can the six authorized obsolete Projects and their exact recorded routes/candidates/source/build resources be removed while keeping modern Spyro? New evidence is the user's deletion selection and exact protected ID, plus inspected pinned DirectoryBackup deletion (one archive object; no R2 companion metadata keys). Scope is the exact six-ID allowlist only; no shared namespace/bucket, auth/user/workspace or modern Project deletion. Cheapest next experiment is read-only full metadata, route/candidate identity, terminal Workflow and native-target preflight. Then durable archive admission fences precede attributed compute destruction, exact provider deletion/absence checks, and database dependency removal. A private temporary operator manifest records requested/completed actions before calls; lost responses reconcile read-only without automatic replay. Existing loopback R2/compute operator teardown owns temporary resources. DO KV state cannot be deleted by the currently exposed operator methods and must remain an explicit retained-state limitation, not a namespace deletion workaround. No platform rollout, legacy code or new public route.

First removal run: full read-only provider preflight passed, all12 deployment Workflows terminal, all selected native compute stopped/absent, route/candidate provider identities agreed. funny little shooter game and Pew Pew were removed with verified provider absence and database deletion. Old Spyro marketing was fenced and compute destruction confirmed, but the operator rejected its empty source-key deletion with HTTP500. No archive keys existed for that Project, so the owning receipt reconciles the requested action by the empty exact inventory without replaying a provider delete. The temporary operator now skips empty deletion lists and admits resumption only for exact confirmed archive/deletion receipts; already deleted Projects must remain absent and are skipped. Modern Spyro remains the explicit protected selector. This is a one-off script correction, not product legacy support.

Receipt-driven resumption completed the remaining four Project removals. All six database deletions, exact compute destructions/absence, four serving-route removals,10 candidate removals,10 build artifact removals and30 source archive removals were confirmed. The explicit saved Spyro Project remains unarchived with modern continuity provenance. No protected-ID mutation was attempted. Next cleanup question: remove the12 terminal, exactly deployment-owned Workflow histories too, and inspect all three native Container application inventories for remaining exact Project/deployment names. Pinned Wrangler4.147.0 exposes `workflows instances delete` through the batch/delete API; terminal-state inspection and recorded deployment IDs provide scope. No shared Workflow/class/namespace deletion. Preserve the operator receipt until postflight finishes; then remove temporary script/receipt/configs and retain only bounded task evidence.

At the initial preflight, the human's two alternatives had materially different irreversible consequences. A definite selection was requested after the exact six-Project/four-Live inventory and verified incident archive were available. No Project/resource deletion, database update, physical reset, checkpoint or deployment had been performed at that point. The later authorization and actual removal result are recorded below.

Debug residues: temporary operator processes/directories removed; all database connections closed. Intentionally retained: this bounded operator preflight, the earlier415 investigation, and the diagnostic launcher correction. No unresolved owned resources. Preserve the concurrent human edit to `tasks/_notes.md` (Project deletion policy); it is unrelated working-tree content and was not changed by this investigation.

## Removal result — October12,2026 Toronto

Operator receipt identity: `78f1a126-d483-4f55-8e2a-76a2fafeaf60`. All47 recorded actions confirmed; no uncertain provider mutation is pending. All six exact obsolete Projects in the table were deleted, including old Spyro marketing and Spryo marketing. The later human-supplied protected ID `prj_01m4sbjq7tfbt9621ndqq688jv` is the distinct modern Spyro Project and was never a mutation target.

Verified results:

- PostgreSQL: zero selected Project rows, zero pre415 Project rows, and zero selected rows in checkpoints/source backups/DB snapshots/deployments/candidates/build artifacts/activations/production databases. Auth identities, personal Workspaces and unrelated modern Projects were not targeted.
- Serving/source: four owned serving routes,10 recorded immutable WfP candidates,10 build-artifact R2 objects and30 source-archive R2 objects removed with exact provider absence confirmation. Shared route namespaces, dispatch namespaces, buckets, Container applications and Worker deployments remain unchanged.
- Compute: exact inspected native ownership across all three Container applications;12 selected deployment build instances and five extant Project instances report stopped, and the sixth Project instance is absent. Zero selected instances running; no migration instance matches the owned deployment IDs.
- Workflow history: the single accepted12-ID batch deletion initially returned before all immediate GET observations were absent. No delete was replayed. Subsequent12 exact read-only GETs all returned404, settling the receipt. This is observed provider convergence, not a changed product timeout or general latency guarantee.
- Protected Spyro: actual authenticated `projects.inspect` confirms exact ID/name, unarchived, started, checkpoint available. Final PostgreSQL independently confirms the exact protected row, modern provenance and a current ready-checkpoint pointer. Its development continued independently; no source/preparation/checkpoint operation was invoked on it by this cleanup.

**Retained / unresolved provider state:** exact deleted Project IDs remain possible owners of private ProjectCoordinator, ProjectMaintenance and ProjectSandbox KV records (coordination/continuity/backup receipts), and deleted deployment IDs of build-runner receipts/stopped native instance metadata. The currently exposed operator methods destroy compute, not DO storage. Maintenance alarm state was not inspected and is not certified inactive; absence of running compute does not prove absence of private scheduling. Do not claim complete removal of all provider metadata. Safe follow-up is a separately scoped private operator purge that verifies deleted PostgreSQL ownership and exact IDs, prevents stale callbacks/alarm recreation, and removes only selected objects' state; never delete a shared namespace or invent an external KV editor. No compatibility/legacy-support code was added to avoid this limitation.

**Debug residues:** temporary operator script, local manifest and owned loopback/config directories removed after preserving these bounded results; all subprocesses and database connections closed. Intentionally retained: diagnostic launcher correction and investigation/operator records under415/428; unrelated human `_notes.md` edit preserved. Unresolved external residue is the private DO state described above, under the exact selected IDs in the table and their12 previously owned deployments. Project and serving/source deletion is complete; an all-provider-state clean completion is not claimed.
