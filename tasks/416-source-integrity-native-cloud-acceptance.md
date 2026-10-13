# Task 416 — Native and Development-Cloud Source Continuity Acceptance

**Status:** Complete — 2026-10-12. **Priority:** P0 / beta-blocking acceptance. **Parent:** [412](412-source-integrity-recovery-plan.md). **Depends on:** 413–415.
**Type:** Acceptance/audit, not permission for an omnibus implementation. New causal defects become narrowly scoped tasks; leave the blocker open until relevant proof passes.

## Task-size gate

One integrated verdict: newer source cannot silently regress across lease recovery, later checkpoints and their releases. Reuse existing native/DO/PostgreSQL/cloud fixtures and exact-owned cleanup. At most three audit milestones; no new test framework, production infrastructure, public debug endpoint or customer Project mutation.

## Engineering-quality gate

**A — full path.** Real authorized source mutation → `withProjectLease`/coordinator completion → receiver/recovery barrier → workspace current source/preparation → checkpoint capture/R2/optional D1 → PostgreSQL ready checkpoint and manual release intent → isolated deployment build provenance/artifact → candidate/active route. Compare exact bytes/identities at every relevant boundary, not just `succeeded` booleans.

**B — existing proof to reuse.** `ide/coordinator-client.test.ts`, pure lease and actual DO tests, `sandbox/workspace.test.ts`, `source-hydration.test.ts`, current native source-backup and coordinator suites under `apps/platform/tests/runtime`, actual PostgreSQL checkpoint integration and the existing `tests/cloud` recovery/release fixture. Import actual production functions; the earlier copied-function 12-assertion script is a hypothesis seed only. Preserve all unrelated cold-state/repetition requirements and Task411's new diagnostic tests.

**C — races and truth.** Use synthetic test-owned Project/account resources only. Test clean release, release never committed, release committed but reply lost, refusal at expiry, stale heartbeat/recovery callback, pending native effect and DO recreation. No old writer can mutate a replacement; no risk-clearing state inferred merely from unavailable old data. Known saved B can be recovered after true cold loss; unverified lost B cannot be silently replaced by a successful capture of A. Error/generic deployment success does not identify UI functionality.

**D — incident safety.** Sonic Feet Maker `prj_01m4rncphhfddvp7hxrhb2sgnt`, 2026-10-12 **18:18–18:27 UTC**, remains a separate historical attribution. Do not recreate, reset, wake, hydrate, edit, checkpoint, redeploy or delete it. Routine `workspace.read/exec/ensure` can hydrate/mutate cold state and are not automatically forensic read-only tools. Use authorized operator PostgreSQL records and exact retained R2/archive metadata to reconstruct history where accessible; examine copies in an isolated location without switching pointers. User-requested potential recovery is an inspection/export assessment, not permission to overwrite the now-repaired app. Keep customer source/credentials out of repository fixtures and logs.

**E — provider evidence.** Recheck Cloudflare DO error/retry/gate and Sandbox 1.0 filesystem/backup docs in parent412 against actual pins/lockfile. Native local, PostgreSQL, deployed Container/DO and hosted app are distinct proof tiers. Task411 logs may aid diagnosis, not prove source lineage. A matching development deployment plus real R2/artifact comparison is required for a hosted claim; no new production environment is implied by testing generated-app Live in development infrastructure.

**F — config and resources.** Keep existing clocks, output limits, fixture isolation and full-gate coverage. Fault injection belongs only to existing test seams, not public production routes. Use exact IDs and read-only before/after fingerprints; no blanket deletion by prefix, forced git reset of user source, archive lifecycle change or paid resource. Track expected resource count and stop conditions before the expensive test.

**G — owner → proof.** Current coordinator/native source → B byte preservation and stale writer rejection. Checkpoint ledger/R2 → exact B backup/source+D1 pairing and no A promotion on blocked continuity. Deployment builder/artifact/route → selected checkpoint and compiled content correspond, with previous Live retained when newer candidate fails. REST/MCP → known saved versus uncertain working outcomes, no auto retry or misleading 'latest' claim. No frontend redesign, inferred model quality score or Cloudflare-dashboard screenshot used as atomicity proof.

## Goal / why now

Close the source-integrity blocker only after the complete A/B/C chain is proven through actual persistence/runtime boundaries. A local unit pass or a repaired latest deployment does not explain whether earlier source was lost and is not an adequate release gate.

## Required context / starting map

Read parent412 and 413–415 completion notes, `AGENTS.md`, `docs/README.md`, `docs/architecture.md`, `docs/agent-interface.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md`, `docs/resource-naming.md`, and actual current native/cloud fixture scripts. Inspect checkpoint ledger/service, source capture/restore, coordinator/recovery, `deployments/{intent,builder,activation,service}.ts`, and current Project/R2/test cleanup helpers. Resolve exact file/title selectors before running; an empty selection cannot pass.

## Locked experiment and evidence table

Use synthetic distinct content A (soundboard-like marker), B (visual-customizer marker with SVG code), and C (another explicit change). Do not reuse the customer's source. Include tracked modification, added file and deletion so a partial merge is detectable. Test source-only first and the same critical path with paired development DB sentinel.

For each stage record: operation/lease epoch and physical runtime generation (private), local Git HEAD and dirty-file digest, exact `App.tsx` blob/file hash, checkpoint ID/sequence/reason, source backup ID/archive hash, paired D1 identity, selected deployment checkpoint/Git/artifact fingerprint and served marker. Null/unknown fields stay null/unknown; don't infer ordering from SHA lexicography or build timestamps. Diagnostics may contain bounded identifiers/hashes, never tokens or raw customer source.

Two required scenarios:
1. Save A → write/acknowledge B → inject completion loss/refusal → subsequent operation/checkpoint. **B must survive, or the path blocks explicitly without destructive recovery or new A checkpoint/release.** A warning after B was automatically destroyed is not a preservation pass.
2. Save B durably → cold recovery → edit/save C → delayed old B/A completion or release. Current checkpoint and new release must remain C; replay must not rewind. If C release fails, prior Live B may stay active while Working/current saved C remain intact. Distinguish this expected Live behavior from source rollback.

## Acceptance playbook

### Milestone 1 — actual repository/native regression chain

Run imported unit/DO tests from 413, real native receiver/disk/D1 checks from 414 and real checkpoint/PostgreSQL/R2 tests from 415 in the same selectable fixture. Inject at the exact identified request/response boundary, not by replacing the code that owns settlement. Verify B/C bytes and archive contents before and after recovery, old-owner rejection and no-op/blocked outcomes. Preserve the original full suites; add the smallest new selectable scenario when a monolith obscures the fault.

### Milestone 2 — selected development-cloud proof

Using existing explicit development preflight/deployment workflow, verify matching Platform/Container image/artifact revision. Exercise one bounded owned A/B/C scenario through real coordinator/Container, immutable R2 and generated-app release. Observe actual file/archive and release provenance, not only UI or HTTP 200. Include absence of destructive source loss under injected bookkeeping failure and exact clean checkpoint recovery. Remove test hooks before final validation; no resetting the incident Project. Missing credentials/provider capability means **pending hosted proof**, not completion or automatic waiver.

### Milestone 3 — historical evidence and final verdict

Where authorized data is available, read the Sonic Feet Maker window's checkpoint → backup/Git SHA → deployment source → artifact lineage. Determine whether B ever existed in a retained durable revision, whether a recycle/restore/write matches the loss window, and whether the two early successful releases used A or B. State confirmed, ruled out and unknown separately; no success-time inference. Identify recoverable copies without restoring over current work. If operator history is inaccessible, leave incident attribution explicitly unresolved while reporting the independently proven generic defect/fix; do not block protective implementation merely because that data is unavailable.

After removing temporary fault injection/debug artifacts, run the selected regression again and fresh `corepack pnpm check`, reconcile all owned native/cloud/DB/R2/candidate resources and update parent412/queue with actual outcomes. Product acceptance requires the generic native/cloud proofs; historical RCA completeness is reported separately, never invented.

## Verification ladder

Selected Platform `test:unit` → actual `test:worker` and `test:integration` files → `test:runtime:sandbox:foundation` plus applicable existing native DB lane → affected typecheck, `check:architecture`, `docs:check` → fresh repository `check` → selected real development-cloud scenario on the final matching revision. Inspect script support for filters and record selected names/counts. A failure returns to its smallest causal boundary; no broad retry loops, timeout increases, missing-cleanup reruns or unrelated test-performance changes.

## Documentation impact

Record evidence in this task and concise current recovery behavior in the existing architecture/debugging owner if needed. Keep prior tasks' passed/failed/waived records intact. Explain to operators how to inspect exact lineage without overwriting the current app; no new history browser, monitoring service or automatic recovery tool.

## Acceptance criteria

- [x] Imported/real DO tests distinguish all four release-completion cases and protect successors; no copied-function-only proof.
- [x] Native B files/Git and applicable D1 remain intact during recoverable lease ambiguity; unresolved paths block without automatic destruction or stale save.
- [x] Actual saved B and later C checkpoint/R2/DB identities remain coherent across cold recovery, replay and lost acknowledgements.
- [x] Real development-cloud artifact/served revision matches the selected checkpoint; failed C does not roll Working C back to prior Live B.
- [x] Public results accurately report known saved versus uncertain/lost working state and do not induce replay/publication of old source.
- [x] Historical Sonic Feet Maker attribution/recoverability is evidence-based or explicitly unknown, with no customer Project mutation.
- [x] Final clean deterministic and targeted hosted results, matching versions and exact owned cleanup are recorded; no fake green/waiver.

## Stop condition / completion report

Stop at a documented source-integrity verdict. Additional independent defects become explicit tasks rather than speculative patches here. Report before/after evidence matrix, native/PostgreSQL/cloud boundaries actually exercised, source/archive/artifact IDs and safe hashes, old-owner exclusion, current versus desired/Live behavior, historical findings/limits, official research/pins, tests, docs/deviations and `Debug residues: removed / intentionally retained / unresolved`. Parent412 cannot be called accepted from compilation, a warning-only workaround or the latest human Project looking correct.

## Execution record — 2026-10-12

Baseline `55d8b60fc2fc50c583c4716c736d9a2bdfdf5a26`, clean worktree.
Docs impact: this task/queue and testing.md for acceptance coverage; product
semantics remain owned by the existing coordinator, native continuity ledger,
checkpoint service/PostgreSQL and deployment builder/activation path.
No customer Project mutation is authorized or performed by this acceptance.

Initial imported selectors passed 90/90 (coordinator-client, coordinator-lease,
workspace and source-hydration). Development preflight passed with Auth release
`266064fa10836e8f1a6a2dea3b517ad406c77838` and Platform release
`5bc6f86e58eecbc76196c517050fc70c492441fd`, contract 1. This is readiness evidence,
not a matching rollout or source-continuity pass.

Next experiment: selected actual DO, PostgreSQL checkpoint and native recovery
files, followed by the joined checkpoint fixture. Question: do the production
owners preserve actual B files/Git/Working-D1 and exact ready backup selection
under the new completion/recovery semantics? Unit doubles cannot prove disk,
DirectoryBackup/R2, SQL or restart behavior. Reuse offline local fixture images
and exact fixture-owned teardown; no cloud resources or incident operations.
Expected resource class: existing Docker native fixtures and isolated PostgreSQL;
the native observer verifies every run-image-owned creation is removed. Retain
first failure and stop broad repetition if a smaller boundary explains it.

First focused results: actual DO 37/37; native foundation preservation/cold
selectors 2/2 (four unselected), three owned creations removed. Checkpoint
integration resolved to `git-checkpoint.integration.test.ts` and passed 69/69;
the initially guessed nonexistent file selected nothing and is not evidence.
The first parameterized native selector included `completion=` and selected
zero tests because Vitest renders parameter values with quotes; its one owned
observer was removed. Corrected semantic selector `request_lost|expired|reply_lost`
passed 3/3 (two original DB cases unselected), 275.10s, eight owned creations,
zero residue. Those joined cases execute real A capture, B write, completion
request/reply loss or expiry refusal, preserved B with blocked manual save and
stale native rejection, or clean B cold restore followed by durable C and old
A/B-intent/completion replay without pointer rewind. No product code changed.
The next focused run retains the original paired-D1 cases and adds the same
request-loss path with actual Wrangler-created Working D1 and synthetic SVG
App.tsx content; no new timeouts or retries.

Historical read-only observation (PostgreSQL plus copied immutable R2 bytes):

| Saved sequence / time UTC | Git SHA | App.tsx SHA-256 / observed content | Release |
| --- | --- | --- | --- |
| 1 / 18:21:28.419 | `219d9aaf3477995b00162cd2c16bad508a506ba8` | `b4bc5b38f364b688cf66bbc5cdceed0f384237416a6390c7f0efd376122dc5d6`; soundboard token present, SVG absent | `dep_01m4rnjaq1fmqspzacfqqxmz5h`, succeeded |
| 2 / 18:23:11.271 | same Git SHA | same App hash and classification | `dep_01m4rnnf4ee55a2kx9484gx2eh`, succeeded |
| 3 / 18:26:51.787 | `ee36248532ca07545a8122e5c41332dbb2852f73` | `1231416a0ea7383822504cb343dbd2352f9e889ffc1dee7afb46f91bcd5e5c61`; SVG present, soundboard token absent | `dep_01m4rnw6saf7maq4h8h8mf1jcy`, succeeded |

Each release artifact row selects its exact checkpoint and source-backup row.
Verified retained archive hashes respectively:
`7322c592490a3b4bcda82e5a946f2729a0fb99f1b1b42e629877fd216217ff50`,
`fa657988361c6e228cfe06f74fa1f5d98dfda8aced01162929cd33148547ca4f`,
`2a35b6ab9ed01bc217d148989901efbc36a75c28a8d6a1d3b1d8add28d39fd81`.
The two early immutable source copies contain identical App bytes; deployment
success did not mean they contained the visual customizer. Sequence3 is a
retained recoverable SVG-containing source revision. This does not establish
when earlier unsaved B existed, physical recycling, a stale overwrite, or the
causal reason for the first two saves selecting A. No incident compute was
contacted; no pointers/source/releases were changed. Only canonical App blob
hash, byte count and literal-token presence were emitted, never customer source.

The initial metadata query projected an undeployed/new or nonexistent column
and failed; corrected projections selected only existing lineage columns.
Archive1–3 checksum/classification succeeded. A fourth, outside-window archive
inspection failed with provider details withheld; its bytes/contents are unknown
and were not retried. Private local operator teardown completed. The metadata
query saw current/desired/active on newer sequence4 at 18:30:48.719, which remains
untouched. Artifact row provenance is confirmed; compiled artifact bytes remain
uninspected. Historical causal attribution remains unresolved.

Hosted fixture preparation: the existing provider request/receipt and loopback
operator now support bounded exact source/build copies and a disposable private
named-entrypoint Worker. It is allowlisted to one receipt-owned Project, binds
existing coordinator/native namespaces and imports production lease/receiver
functions. It exposes no HTTP mutation, workers.dev URL or Platform hook.
Source-only committed-reply loss proceeds to B artifact/Live verification, clean
idle retirement/cold B recovery and failed saved C with Live B retained; DB-backed
request loss stays fenced with B/Vite/SQL intact and no B save/release. Real
retirement is observed rather than pretending an explicit reset is clean provider
loss. No manual override of native continuity/recovery records is introduced.
Private copies are inspected only outside Project compute with bounded zstd/TAR
and build-payload validation; no source is emitted to evidence logs.

Fixture typecheck initially placed a Worker entrypoint under the Node cloud graph,
which imported Worker-only types/owners into the wrong TS environment. Moved it
to the existing Platform runtime-fixture owner and included it and the joined
native checkpoint file in Platform tsc. Fixed explicit fixture-Env typing and
nullable checkpoint assertions without changing product behavior. Platform tsc
and cloud tsc passed; operator tests 27/27, architecture/docs/conventions passed.
Temporary incident-query scripts and the unused temporary stub were removed.

Full-gate question: do the clean final fixtures, runtime types, builds and retained
repository contracts agree? Focused imported/DO/native/PG/operator evidence is
now green; the full graph cannot be inferred from those subsets. Run one fresh
`corepack pnpm check --force` with unchanged deterministic tasks/cache policy and
existing teardown. Then apply only the additive Task415 migration through the
existing development migration owner and use canonical platform-only development
rollout (Platform/Dispatch/preview; no Auth/dashboard behavior change). Live
Platform is older than HEAD. Image-tooling and Dockerfiles have no diff between
that serving revision and HEAD, so preserve the existing matching pinned image
content; canonical deployment owns image verification/publication. No namespace,
infrastructure, database reset, incident runtime or terminal release mutation.
Hosted selected budget: two sequential synthetic Projects, one private source
control Worker per case, one release-control Worker in the successful B/C case,
A/B/C source archives, one A Working-D1 snapshot in the refusal case, at most two
manual releases/candidates, existing dev/build compute only. Stop on first case
failure/cleanup uncertainty, inspect before rerun and never replay unknown edits
or checkpoint effects. Close previews, settle Workflows, delete exact recorded
candidate/archive/snapshot resources, then exact Project/account rows and fixture
Workers/loopback configuration; retain private receipts on unknown cleanup.

Final joined native run passed 6/6, 730.86s total across independently bounded
fixtures; all 15 owned native creations cleaned, zero residue. This includes the
original ready B/Working-D1 recovery and warm unfinished A-stage paths plus
source-only completion request loss/refusal, committed lost reply→saved B→cold
B→saved C→stale replay, and DB-backed request loss preserving the actual B SQL
sentinel through read-only native inspection. Original 180-second fixture clocks
remain unchanged. Type-only fixture refinements after module loading are covered
by fresh Platform/cloud tsc; no runtime/product mechanism changed.

Development read-only preflight confirms the Task415 bootstrap column is absent
and no deployment is building/deploying/reconciling. Apply the existing additive
migration before canonical rollout; no reset or data repair. The preflight script
was removed immediately afterward. This does not prove all workspace operations
are idle and does not authorize disrupting them: keep existing namespaces/image
content and use the ordinary provider rollout without forced retirement/destruction.

Fresh `corepack pnpm check --force` passed 32/32 tasks, zero cached, 3m46.832s.
Task415 additive migration applied successfully through the canonical Drizzle
migrator using the verified test-config development database coordinate; the
first `dev_ops` invocation had no DATABASE_URL and failed before connecting.
No database reset, customer source operation or release replay occurred.
Final fixture-only refinements (safe cleanup control flow, A→B D1 sentinel and
non-waking generation observation) receive fresh owning Platform/cloud tsc and
hosted execution; product code/images are unchanged from the full-gate candidate.
Canonical `deploy:development --platform-only` is now selected, with normal
publication/image ownership and exact live-version postflight before cloud tests.
Preserve the concurrent human edit to tasks/_notes.md; it is unrelated to 416.

Canonical development rollout completed: Platform version
`c1af8583-0149-4f26-883e-48650b68fed0`, Dispatch
`53f11183-a558-41ff-b95c-bc816b639d55`, preview
`09ad2cff-ffe2-4e21-a4eb-4ffe65099ccb`. Project image digest
`a4783b746db0fc63fa608edbd097027d265cc6d63b44ada64711865c2ab745f4`;
build image digest `abfea00c6ca1c1c274a64adbb2fd817e001897f38325ab66fa04f23ad863eada`.
Existing images were cached/already remote; no forced existing-instance reset.
Postflight and selected hosted execution follow; rollout alone is not acceptance.

Additional incident artifact evidence: read-only copied payload bytes verify
against each retained artifact descriptor's digest and exact checkpoint/backup
provenance. The two early releases have **identical compiled payload SHA256**
`e3e5e6441f7341d56618fef045a2aa465e1c357993baa030d16ca42067167629`;
both contain the soundboard token. Their different artifact fingerprints encode
different backup/checkpoint identity, not different compiled application bytes.
The 18:26:53 release selects sequence3 and payload digest
`1eeec0a2c9333c1f8cdb782f32505aa0a4162f8aa0b1369f9d97f13b8a8f00b4`,
without that token. SVG tokens in whole compiled bundles can also come from
shared icons and do not independently prove the customizer; the exact App blob
observation above is the feature-content evidence. No unreferenced source-backup
rows exist for this Project at observation time (bounded limit40 query).
No old Git-object scan or runtime forensic query was performed; earlier unsaved
B, physical recycle and historical causal mechanism remain unknown. All archive
and artifact inspections operated on copies outside compute with exact hashes,
no extraction/execution or source output. Both private operators closed; all
three temporary historical scripts are removed.

Postflight passed with Platform release
`9e1fe1f006f5b0ea3c65c521aeb88d61ec7a83e2` and unchanged Auth release
`266064fa10836e8f1a6a2dea3b517ad406c77838`, contract1. Concurrent commits
`8aeb2969` and `9e1fe1f0` changed only docs/queue (Tasks422–427); product/image
inputs remain identical to the locally tested baseline. Preserve their queue
order and task content. The new hosted fixture requires exact HEAD/ready equality
before creating a Project. Selected hosted file uses `--bail=1`, two sequential
cases, unchanged global 20-minute per-test bound and existing release/readiness
clocks. Provider mutation is restricted to the recorded test resources described
above; incident metadata inspection is complete and no incident runtime is used.

First hosted run failed 1/2 selected cases (the second was not started by bail1):
run `e2e-12438f252b41`, owned Project `prj_01m4s5ed7pehmt2den7a2vc3rf`,
57.815s, phase "save A without publication", safe error kind Error without a
canonical public code. No fault/B/C/release/artifact acceptance was reached.
Existing cleanup verified all owned cloud/Project/account resources removed;
private source control cleanup also returned successfully. Preserve this failure,
not a pass. The phase included ensure, writes, safety RPC and archive verification,
so it cannot distinguish the first failed boundary. Add fixed boundary receipts
and allow only fixture-authored, punctuation-restricted constant error wording;
never log MCP content/SQL/provider bodies/source. Next cheapest experiment is the
same first-case selector on a new disposable Project, with bail1 and identical
provider/product clocks. Prior resources are settled/removed; no unknown request
is replayed and no product correction or timeout change is presumed. Predict:
initial ensure/source writes pass, then the new receipt identifies either private
safety/R2/archive framing or an actual source continuity refusal. A focused
owned cloud run is necessary because the previous opaque Error omitted its
owning boundary and the native equivalent passed; do not repeat the full cloud
suite or infer SaaS/cloud behavior from the local R2/native pass.

Second source-only hosted selector reached new boundaries on run
`e2e-a5375c7d9dbf` / `prj_01m4s5js64esjrh1k6nz3qt2vw`: A ready archive,
actual native B with one dropped committed completion reply and no replay,
exact B archive/App hash, successful B deployment, validated compiled payload
provenance/assets and actual Live B marker. Then verified idle retirement reached
cold state and retained another exact B archive (sequence3, same Git/App bytes).
It failed with safe kind Error before finishing the broad cold-B/C phase,
246.976s. No canonical public code was emitted. Cleanup verified, including
fixture Workers; no owned resource was reused. This is partial hosted proof,
not a pass. Add exact cold-read/C-write/control-create/C-checkpoint phase receipts
and constant fixture-error classification; the earlier diagnostic wording patch
had not matched the formatted catch and therefore did not emit its new field.
No product correction, reset, timeout change or known-side-effect replay.

Independent next experiment selects only the DB-backed request-loss case to prove
its separate refusal/source/D1 invariant; it does not repeat the ambiguous cold/C
boundary. A cheap read-only account subdomain prerequisite distinguishes external
release-control setup from source recovery before choosing that boundary's next
experiment. Retain the failed source-only proof and its ownership receipts until
bounded evidence/cleanup audit is complete.

DB-only run `e2e-95b5709b06dc` / `prj_01m4s5zbzfe99r5kgyyr961jqz`
failed before fault injection with AssertionError in A source/sentinel setup,
65.30s; owned cleanup verified. Source inspection identifies a fixture omission:
`WorkspaceRuntime.exec` performs source preparation without the ensure-only
migration/dev-server reconfiguration phase. The existing Basic authoring helper
explicitly calls ensure after configuration changes. Add that actual canonical
ensure before the first D1 INSERT; retain the real CLI/D1 result assertion and
emit only safe exit/outcome/missing-table classification on failure. No product
change, command replay or timeout adjustment.

Account subdomain preflight passed (HTTP200, field present); it does not explain
the earlier opaque C-phase error. The C fixture needs no distributed build-control
service: replace that optional dependency with a build-only Vite buildStart hook
throwing the same fixed test-authored compile-failure condition, using the existing
hook pattern. Real exact-source build, checkpoint, failed-deployment and prior Live
assertions are retained. This is fixture simplification, not claimed incident or
cold-recovery causality. The next run has explicit cold B read/C write/plugin/save
receipts and safe controlled failure wording/location. The planned resource budget
shrinks to one private source control Worker per case; no release-control Worker
or new DO namespace is needed. Add explicit receipt disposal only after confirmed
provider/Project cleanup, with read-only absence verification; unrelated fixture
owners retain their existing lifecycle behavior.

Next final hosted experiment: both original cases, bail1, fresh exact owned IDs,
same published product revision and clocks. New evidence is the verified source
preparation/ensure distinction and simplified unnecessary C fixture dependency;
no broad provider/full-cloud-suite retry. Prior three runs' resources are settled
and deleted. If a product cold/continuity boundary now fails, preserve it and route
a causal product correction to a scoped follow-up rather than patching 416 broadly.

Final source-only hosted case passed 1/1 so far (DB case still running),
276.828s, run `e2e-8894af425b5f`, Project `prj_01m4s67dt4ebn83prp315ptqmg`.
Clean B cold read, subsequent C write/checkpoint and deliberately failed C build
all passed with current saved C and prior Live B intact. Source and build paths
were real production implementations; only completion transport and the test
application's build-only error were injected. Exact source/archive evidence:

| Stage | Checkpoint / sequence | Git SHA | Archive SHA256 | App SHA256 |
| --- | --- | --- | --- | --- |
| A | `01a13264-9140-7c0e-bb01-bb3d7b9f4d58` / 1 | `deeb563595c0b4323d46acb882a72ab744752910` | `c9f6d301bb4cc794f50cce7baf1533a4eafa751d011c78a5ee91629c185f8c00` | `fcd79dc4a8a25cfd8ba44633db2ab7946becff919271e81b20117718c31935e1` |
| B manual | `01a13265-182d-7488-bcb7-bea335251c9e` / 2 | `2636ce29fd3d3e64f3c1658221846ade5591a0a3` | `0f333f908c6a106311c79f4af8c975b2a0ead4e0fd10fb44ff81a11727e0890b` | `fd1434569953d7c998d8b2ec001ce84616d8277c869e1c261185a25c021e6638` |
| B verified retirement | `01a13266-c4ef-777b-8a7b-360c0761b4a7` / 3 | same B SHA | `b67a41e1faf221b5e29c845111e160ee0896877e34156a2c3eeeb7d452863338` | same B App hash |
| C saved | `01a13267-3998-7ac9-b743-6341668c1e2f` / 4 | `50e52ed0ab265be3d3609dbd173d8364173adda3` | `355930155a374d26e035b007c74dba9e80720805a141e865b74dee675c11e8e3` | `e47cce011d041b0e060890aa0cb8dfa80c96a2402a08394c15a9c1b93d8378e3` |

B release `dep_01m4s6a721e8atdd47h15w86z5` succeeded; exact artifact
fingerprint `785fc8b8f25d0b567738316647e878f16096b44477eb457ec2db070108eb84e4`
matched source/backup/checkpoint/Git and verified compiled bytes. Live rendered B.
C release `dep_01m4s6efk2essvck1nbrznyasa` failed; current saved/desired
remain C, active route/Live remain B. Old B lease completion and native mutation
were rejected after C. Added file and deletion matched the immutable B/C archives.
Source-only pair snapshot references remain null. All case resources and its
private Worker/receipt cleaned with verified absence; no incident mutation.

Debug cleanup: four old exact receipt directories were independently tied to the
three recorded failed fixtures, then removed after Project/provider absence checks.
Automatic approval review initially rejected deletion because the command did not
explicitly enforce that mapping; a stricter command validated canonical Project,
run and Worker identity before any deletion and was accepted. No bypass or broader
cleanup was used. Temporary historical/preflight scripts and old test/deploy logs
are removed after preserving bounded evidence. Normal fixed test phase receipts,
permanent fault fixtures and tool-managed ignored build/cache files are retained
under their normal test/tool owners. No production hook, scratch source, debug flag,
forced result, timeout/retry increase or broad namespace cleanup.

Final clean-gate question: do the final corrected hosted fixtures and clean docs,
transport/runtime types and retained repository assertions remain coherent?
The initial fresh gate passed on the product candidate; subsequent test-only
corrections are now proved through the source-only hosted path and owning tsc.
Run required fresh `corepack pnpm check --force` on this final candidate using
normal cache-disabled local lanes and exact fixture teardown. No cloud mutation
or deployment in that gate; independent DB refusal scenario continues on its
own already-admitted synthetic Project. A failure returns to its focused owner.

Final selected hosted file passed **2/2**, 425.67s total (source-only 276.828s;
DB refusal 148.019s), unchanged published release `9e1fe1f0`. DB run
`e2e-a5574341d268`, Project `prj_01m4s6fzs2erevh4r5p3ze1fxn`:
A checkpoint `01a13269-61f9-738a-bbc3-410acbc82760`, source backup
`01a13268-f183-7853-94e1-15269c84702c`, Git
`037ac42b07f70a78b950d5463bf66c09f19bc459`, archive
`d905f6b56707ecc20854df574b5b93534a03009af6a319a01b4a9ca90c66ab9c`,
paired D1 snapshot `01a13269-5dfe-7e3e-956e-a1e10205201a`.
After actual B SVG/App/add/delete and A→B Working-D1 mutation, one deliberately
lost completion request returned `workspace.outcome_unknown`; a later ordinary
manual save returned `workspace.recovery_required`. B was still served by the
same actual physical generation, with the B SQL sentinel; no destruction receipt,
no new checkpoint/release and no stale-owner write. PostgreSQL still selected the
exact A pair. Native direct-disk/D1 observations independently prove actual B
bytes at the lower tier. Both hosted cases completed exact Project/account,
archive/snapshot/candidate/route/compute and private-Worker cleanup. The DB case
removed its one recorded R2 SQL snapshot; source-only created no D1. Explicit
receipt disposal verified absence and removed current test receipts.

Current/desired/Live verdict: verified ready B recovers without a source read
requiring manual ensure; new saved C remains current/desired when C build fails,
while confirmed active/served B is retained. Unconfirmed native completion instead
keeps extant B and blocks admission/save, without restoring/promoting A. Old intent
and completion replay cannot move the current checkpoint or mutate a successor.
No result is interpreted as a generic 'latest functionality' claim.

Remaining final fence selector: existing native `lease-settlement` and
`stale-caller` files, unchanged product/image/assertions. Question: do actual
pending/native/detached-effect and delayed-caller paths retain source/fencing
alongside the new joined checkpoint acceptance? DO ledger/unit proof cannot
alone certify native process lifetime. Use existing offline Docker/PostgreSQL
fixtures and owning clocks, no cloud mutation or new framework. Exact observer
teardown and post-run audit remain required; preserve any first failure before
focused diagnosis. This supplements unchanged 414 evidence with fresh final proof.

Research: inspected Platform/lockfile/config pins (Sandbox1.0.0, Platform/root
Wrangler4.147.0, Miniflare5.20261001.0-alpha, compatibility2026-09-21), installed
production types/source and official [DO error handling](https://developers.cloudflare.com/durable-objects/best-practices/error-handling/),
[input/output gates and interleaving](https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/),
[DO release notes](https://developers.cloudflare.com/durable-objects/release-notes/),
[Sandbox files](https://developers.cloudflare.com/sandbox/files/),
[1.0 backup migration](https://developers.cloudflare.com/sandbox/sdk/migrate/backups/),
[Service Binding RPC](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/rpc/),
[Wrangler deployment](https://developers.cloudflare.com/workers/wrangler/commands/#deploy)
and [Worker practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/).
Documentation supports fresh-stub/idempotency discipline, private entrypoints and
ordinary immutable file restoration; it does not prove an arbitrary finished
process group has no detached writers. Source-preservation and hosted behavior
above are observed fixture proof. Stable/preview skill prose predating pinned
1.0 was not applied; no dependency/runtime/date/image compatibility upgrade.
The Containers REST API lists/observes instances but supplies no documented
per-instance destruction API in this inspected surface; use verified actual idle
retirement rather than inventing a provider reset or clearing native risk.

Supplemental native gate first failure: lease-settlement 2/2 and stale-caller
fencing 3/3 passed, but four existing automatic retirement/fallback variants
failed their first manual save with `workspace.source_continuity_unknown`, before
recovery. Total 5 passed/4 failed, 237.42s; all17 owned creations cleaned.
The fixture inserted a legacy-default Project and hand-seeded Git/files/D1 plus
a prepared marker without native continuity admission/establishment. This is
correctly refused under415, not evidence the hosted new-Project path lost source.
Correction: explicitly stamp this new test-owned Project's creation provenance,
admit it before seeding and establish actual native generation after real setup/
readiness; no checkpoint coverage or risk clearance is fabricated.

The fallback variant previously expected automatic hydration after destroying
newer uncovered files. Migrate that unsafe expectation to a canonical cold
non-waking refusal with unchanged current pair, then separately authorize the
exact existing archive/paired SQL provider restore solely for retained file/D1
fidelity assertions. Ordinary ensure remains fenced after that explicit restore.
Retirement variants retain the original real maintenance-alarm, lost destroy
reply, exactly-one destroy, source-only/optional-D1 and genuine ready-pair cold
recovery checks. No cases/clocks/negative assertions are removed. Typecheck this
fixture under its owning Worker environment. First focused experiment selects
only the original retirement+DB-used variant to validate the causal initial
admission correction; existing Docker/PG/R2 teardown owns exact resources.

Focused native retirement+used-D1 case passed 1/1 (six unselected), 223.01s,
original240s fixture/180s operation clocks unchanged, four owned creations,
zero residue. Initial trusted admission/establishment correction therefore
resolves the first failed boundary without relaxing product continuity. Owning
Platform tsc now includes this existing fixture; its Vitest context augmentation
is imported from the canonical native config and its hand-seeded private marker
uses the observed file path rather than accessing a TS-private class member.
No product API was exposed for fixture convenience.

Next exact native selector: `fallback|enabled=false|used=false`, three remaining
variants only. DB-backed fallback proves uncovered-loss refusal plus separately
selected source/SQL restoration without risk clearance; optional/disabled DB
retirement retains real clean recovery and no-D1 resource assertions. Same image,
original clocks, fresh owned fixtures and observer cleanup; no broad repeat of
already-passed pending/stale/retirement cases. After these pass, only test-fixture
code and docs differ from the already-passed final gate, so run the required final
clean full gate once more on the actual completed candidate, without cloud rerun
or publication (product/images/hosted scenario remain unchanged).

Remaining native selector result: disabled and enabled-but-unused retirement
passed 2/2; fallback failed only the expected error-code assertion at its first
cold refusal. Total2 passed/1 failed (four unselected),471.12s; nine owned
creations cleaned. Actual direct `CloudflareWorkspaceRuntime.ensure` wraps its
provider/RPC uncertainty as `workspace.outcome_unknown`; the test had incorrectly
expected the checkpoint service's `workspace.source_continuity_unknown` code.
No successful hydration/capture occurred. Correct the owning-adapter expectation
to exact outcome_unknown+inspect_first, additionally assert cold compute, native
sticky risk+exact B coverage and unchanged B pointer, then retain the separate
selected source/SQL restoration and add an ordinary manual-save source-continuity
refusal afterward. This strengthens the state oracle without accepting arbitrary
errors or weakening the checkpoint denial. Product/hosted behavior is unchanged.
Next focused experiment selects fallback only, original clocks and exact cleanup;
no repeat of the newly passed retirement variants or hosted suite.

All product/hosted code is unchanged; the remaining native-only candidate now has
correct trusted fixture provenance, strict observed runtime error classification,
explicit sticky-risk/coverage assertions and retained canonical save refusal.
Platform tsc, conventions, formatting and docs passed. Final required clean gate
runs on these completed fixture changes while the already-admitted focused native
fallback finishes its own independent local resources. Existing clocks, root
scheduler and test coverage are unchanged; no cloud fixture/deployment repeat.
This gate is necessary because the newly typechecked fixture imports and migrated
negative assertions were added after the previous fresh32/32 pass.

Focused fallback first cold-denial/risk/current-B assertions passed, but the extra
operator-restoration work added by416 expired the original shared180s fixture
operation deadline at `restoreSource`; total188.12s, four owned creations cleaned.
Measured preceding manual capture66.991s and automatic capture62.031s plus setup
had already consumed that clock. No timeout was increased, provider restore was
not replayed, and cleanup completed. Reassess the method: the existing fallback
case must now prove non-waking refusal after uncovered loss, not automatic recovery
or a newly added operator workflow. Remove that extra operator step from this
case, retaining exact current-B/risk/coverage, no new pair, ordinary manual-save
refusal and cold-state assertions. Positive clean source/optional-D1 recovery
remains in all three unchanged retirement variants and the actual joined/hosted B
recovery. Separately selected provider-restoration/source+SQL fidelity remains in
the existing native development-db fixture with415's recorded3/3 real proof; its
source/SQL assertions were not deleted or mocked. The unsafe old fallback success
expectation is explicitly migrated, not hidden-skipped. No product behavior changed.
One final fallback selector now verifies only its owning changed admission
contract with the original clocks/resources; no extra unrelated work is timed
inside that fixture. The prior expired optional step remains a failed experiment.


## Final verdict / completion — 2026-10-12

**Accepted:** the generic source-integrity blocker is closed at the exercised
boundaries. Unconfirmed native completion preserves newer Working source/D1 and
blocks unsafe save/release; exact verified saved B recovers, saved C stays current
when C release fails, Live B remains active, and old writers/intents cannot rewind.
No warning-only containment, disabled coordinator, universal durable-write promise,
new backup platform, production infrastructure or incident overwrite.

**Fresh evidence:** imported unit/preparation90/90; actual DO37/37; real PostgreSQL
checkpoint69/69; operator27/27; joined native source/R2/PG/D1/completion6/6;
foundation preservation/cold2/2 plus concurrent expired-native refusal1/1; native
pending-effect/stale-caller5/5 unchanged paths, real-D1 retirement1/1, optional/
disabled DB retirement2/2, final fallback refusal1/1. Selected hosted2/2 passed on
matching release9e1fe1f0, with verified source/archive/build/served lineage and
exact owned cleanup. Final clean full gate passed32/32, zero cached,3m42.113s;
final native-only expectation refinement was followed by owning Platform tsc,
focused actual native proof and fresh90/27 imported/operator regressions. Static
checks follow final evidence/queue edits. Earlier failed/empty selections, fixture
classification/setup and optional-step deadline failures remain recorded above.
No timeouts, retries, worker caps, coverage or trust/fencing assertions were reduced.

The final fallback predicate passed1/1 (six unselected),178.86s, original clocks;
three owned creations cleaned. The concurrent foundation predicate passed1/1
(five unselected),5.40s, three owned creations cleaned: two replacement requests
both returned recovery_required, compute stayed extant with no destruction receipt,
and the old token could not advance source generation or mutate. That existing
assertion formerly expected destruction and was explicitly migrated to414's
source-preserving contract, without removing its actual concurrency test.

**Historical limits:** read-only incident metadata/retained copies prove the two
early releases saved and compiled identical soundboard bytes; the later retained
sequence3 contains SVG source and different compiled bytes. A recoverable retained
copy exists, but it was not restored over current work. Earlier unsaved B, physical
recycle and historical causal attribution remain unknown. The outside-window
sequence4 App inspection failed and was not relabeled a pass. No customer runtime
was woken/read/edited/checkpointed/released/reset/deleted.

**Docs impact:** updated testing.md and debugging.md for actual proof tiers,
private receipt-owned operator fixtures and read-only lineage inspection;416,
parent412 and queue record actual acceptance. No public schema/error/tool,
production/runtime clock, infrastructure or starter convention changed. Current
product recovery semantics were implemented in413–415 and rolled out here.

**Debug residues:** temporary scripts, old/current run logs and exact failed-run
receipt directories removed after bounded evidence was preserved; no temporary
product hooks, probes, bypasses, source dumps, forced results or debug config.
Permanent named fault fixtures and fixed phase attribution remain under test
ownership; ignored build/cache files remain tooling-owned. Native observers
verified exact teardown for every reported run. Cloud fixture cleanup removed
owned compute, archives/snapshot, candidates/routes, metadata/accounts and private
Workers, then verified Project/Worker absence before deleting receipts. Existing
long-lived namespaces and bounded provider-native bookkeeping follow the normal
fixture/platform lifecycle and were not reset; no running task-owned compute,
owned source artifacts or unresolved cleanup is retained. Pre-existing developer
PostgreSQL and the human's tasks/_notes.md changes remain untouched. Final audit
below confirms local state. Next executable:422; no browser/guidance/performance
implementation was started under this task.

Final post-residue audit: only the pre-existing `vibeeasy-postgres` developer
container is running; no task-owned native container remains. All exact temporary
run logs were deleted after the bounded records above; no scratch scripts or
probe configuration remain. Post-cleanup imported regression90/90 and private
operator27/27 passed. Final architecture/docs/test-convention and owned-diff
whitespace checks passed. Worktree audit contains only the intended test/fixture,
typechecking, documentation and acceptance/queue changes plus the untouched
human edit to tasks/_notes.md. No unresolved owned cleanup or unreported waiver.
