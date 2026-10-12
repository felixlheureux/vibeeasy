# Task 416 — Native and Development-Cloud Source Continuity Acceptance

**Status:** Queued — 2026-10-12. **Priority:** P0 / beta-blocking acceptance. **Parent:** [412](412-source-integrity-recovery-plan.md). **Depends on:** 413–415.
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

- [ ] Imported/real DO tests distinguish all four release-completion cases and protect successors; no copied-function-only proof.
- [ ] Native B files/Git and applicable D1 remain intact during recoverable lease ambiguity; unresolved paths block without automatic destruction or stale save.
- [ ] Actual saved B and later C checkpoint/R2/DB identities remain coherent across cold recovery, replay and lost acknowledgements.
- [ ] Real development-cloud artifact/served revision matches the selected checkpoint; failed C does not roll Working C back to prior Live B.
- [ ] Public results accurately report known saved versus uncertain/lost working state and do not induce replay/publication of old source.
- [ ] Historical Sonic Feet Maker attribution/recoverability is evidence-based or explicitly unknown, with no customer Project mutation.
- [ ] Final clean deterministic and targeted hosted results, matching versions and exact owned cleanup are recorded; no fake green/waiver.

## Stop condition / completion report

Stop at a documented source-integrity verdict. Additional independent defects become explicit tasks rather than speculative patches here. Report before/after evidence matrix, native/PostgreSQL/cloud boundaries actually exercised, source/archive/artifact IDs and safe hashes, old-owner exclusion, current versus desired/Live behavior, historical findings/limits, official research/pins, tests, docs/deviations and `Debug residues: removed / intentionally retained / unresolved`. Parent412 cannot be called accepted from compilation, a warning-only workaround or the latest human Project looking correct.
