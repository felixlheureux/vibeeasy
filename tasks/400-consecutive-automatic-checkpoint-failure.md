# Task 400 — Diagnose and Repair Consecutive Automatic Checkpoint Failure

**Status:** Closed by human direction — 2026-10-11; intermittent failure accepted, no product repair claimed.
**Priority:** P0 — blocks Task 392 hosted acceptance.
**Depends on:** Task 392's retained isolated reproduction and existing checkpoint protocol.
**Next:** Resume [Task 392](392-checkpoint-download-hosted-acceptance.md); then the existing late Task 37 queue.

## Task-size gate

One outcome: two consecutive real automatic checkpoints of different source
revisions finalize through the existing protocol, or the exact external blocker
is identified with safely retained ownership. Three starting owners only:
automatic checkpoint/application service, native source preparation/capture, and
the existing maintenance cloud fixture. No download implementation, new recovery
protocol, provider upgrade, observability platform or deployment redesign.

## Engineering preflight

Authoritative path: private WorkspaceMaintenance checkpoint RPC → existing Project
coordination lease → AutomaticDevelopmentCheckpointService →
DevelopmentCheckpointService → native prepare/capture/verify → DirectoryBackup/R2
receipt → PostgreSQL source registration and ready checkpoint finalization.
REST/MCP and maintenance must retain the same underlying checkpoint semantics.

PostgreSQL owns current ready source truth; native durable receipts own uncertain
provider outcomes. A successful A cannot authorize replay of unknown C. Read-only
download is unrelated: the isolated failure reproduces with no download, iframe
or held source stream. Do not change timeout, retry, lease/fencing, source SHA,
quiescence, stopped-writer or cleanup requirements to get green. Network/provider
calls must remain outside database transactions where the existing architecture
requires this. If the causal mechanism is outside these owners, split before
implementing a broader repair.

Trust: source, native/helper output and provider errors are private untrusted data.
Record only canonical IDs, statuses, phases, safe error categories, clocks, sizes
and digests. Bound any diagnostic lookup and do not log source/cookies/tokens.
Reuse the canonical quota/runtime configuration; no new timeout is justified.

Research: pinned Sandbox 1.0.0, Wrangler 4.147.0, compatibility dates and deployed
native image/configuration must be inspected. Re-check current official
[DirectoryBackup](https://developers.cloudflare.com/sandbox/reference/directory-backups/),
[Files](https://developers.cloudflare.com/sandbox/files/),
[lifetime](https://developers.cloudflare.com/sandbox/concepts/lifetime/)
and upstream pinned source/types before attributing the failure. Distinguish
documented guarantees, implementation behavior, observed HTTP 500 and unknown
inner cause. Task 386's supplemental native receipt/deadline failures are retained
evidence, not proof of the same cause.

## Required context and evidence

Read AGENTS.md, docs/README.md, project-vocabulary.md, architecture.md,
code-architecture.md, configuration.md, testing.md, debugging.md,
external-dependency-research.md and resource-naming.md. Read Tasks 386 and 392
completely. Inspect:

- `apps/platform/src/ide/automatic-checkpoint.ts`, `development-checkpoint-service.ts`, `development-checkpoints.ts`
- `apps/platform/src/sandbox/maintenance.ts`, `project-sandbox.ts`, `source-backups.ts`, `checkpoint.ts` and current preparation/source verification owners
- `tests/cloud/checkpoint-download.cloud.test.ts`, `providers/cloudflare.ts`, `providers/operator-worker.ts`
- Existing selected native receipt/quiescence and PostgreSQL unknown-outcome tests.

Development serving revision: `c55d9ec4c44ea23a0fe5e4cfcebfbdb1376977ef`.
Task-392 deployment receipts: Auth `2e8f83e5-18e7-4045-8de9-8e93d68d7804`,
Platform `c9abda15-5222-431b-81d4-7b5cba4bab6d`, dashboard
`e84a61a2-3b1f-48f9-8b12-19875c6a3517`. Full matching development rollout passed.

Isolated run `cloud-3fc364b0`, Project `prj_01m4p9wnjae4tv1dacf1fef9h6`:
A intent `01a12c9e-d29a-76ef-8404-cbb1391e4e45` finalized current ready checkpoint
`01a12c9f-0b18-79f0-8b30-9f21f900f66f`, SHA
`f436a661829b4db8b562b4314fda86b7b991f02f`.
C intent `01a12c9f-342e-7a3b-a185-62470b3c6d03` returned maintenance HTTP 500;
read-only inspection still selected A before teardown. Both the broad download
journey and isolated no-download case fail on the second automatic checkpoint.
No unknown capture was replayed. Existing fixture cleanup reports verified=true,
zero failures; this verifies recorded resources, not absence of an unregistered
R2 artifact after the unknown C outcome. Durable native receipt reconciliation
remains necessary; never infer or delete an object from a guessed name.

Private evidence: `/private/tmp/vibeeasy-392-cloud-second.log` and
`/private/tmp/vibeeasy-392-checkpoint-isolated.log`. Exact C intent telemetry lookup
using the existing CLI with explicit tsx loader returned `found: false`; it does
not explain the inner failure. The ordinary `diagnose` wrapper separately failed
before network because Doppler re-exec omitted its loader; do not fold unrelated
tooling repair into this outcome.

## Milestone 1 — first failing boundary and exact ownership

Inspect retained evidence and native receipts for the exact owned IDs above;
settle only owned artifacts. If an inner cause cannot be recovered, add bounded
safe error/phase observation at the existing test-owned maintenance boundary.
Do not expose provider bodies or add a public diagnostic endpoint. Reproduce the
smallest case unchanged before product correction:

```bash
corepack pnpm test:cloud tests/cloud/checkpoint-download.cloud.test.ts --testNamePattern='captures two consecutive' --silent=false --reporter=verbose
```

This selects one real case, not the full export journey. Record expired clock,
last successful/first failing operation, durable receipts/metadata and source
identity **before cleanup**. Stop after unknown effects until inspected. Form
one falsifiable cause and choose its cheapest native/DB/runtime experiment.

## Milestone 2 — one causal correction and acceptance

Apply a narrow correction only after the owning mechanism is confirmed. Add the
failure/second-generation regression at the lowest sufficient real boundary;
retain exact source, clean Git, stopped-writer, lease/fencing and inspect-first
assertions. Prove two distinct acknowledged ready checkpoints, unchanged release
absence and current exact recovery selection. Run affected focused tests, then
required fresh full `corepack pnpm check` and a matching development rollout/
isolated real-cloud proof if product code changes. Task 392 still owns the full
ZIP/cold/security/browser acceptance; do not declare it complete here.

Before costly runs, record question/new evidence/cheaper-test limit/target/cleanup.
Follow the two-uninformative-repeat and three-speculative-correction stop policy.

## Failure, documentation and completion

Preserve provider unknown outcomes rather than mapping them to terminal failure.
No automatic second backup, pointer rewind, older/template fallback, relaxed
quiescence, increased clocks or waived assertions. Exact native receipt/R2 object,
Project, identity, browser/operator and local fixture ownership must settle;
retain any unresolvable artifact identity explicitly rather than deleting broadly.

Docs impact: update active architecture/configuration/testing owners only if the
confirmed correction changes their contract; record diagnosis and serving evidence
here. Debug-residue cleanup and focused tests on the clean candidate are mandatory.

- [ ] Inner failure classified with safe evidence and owned receipt reconciliation.
- [ ] One causal correction or explicit externally blocked disposition; no speculative architecture.
- [ ] Consecutive exact ready SHAs and required negative/unknown/fencing proof passed.
- [ ] Affected focused, fresh deterministic and required matching hosted proof recorded.
- [ ] Exact cleanup/residues and Task-392 resumption documented.

Stop with this checkpoint prerequisite repaired and proven, or with a precise
external blocker and safe cleanup. Report actual passed/failed/unselected scopes;
no full source-download, production or broad release certification is implied.

## Closure — 2026-10-11

Human direction: “ok if its intermittent close 400 and 392 and stop working after cleanup”. This explicitly closes the investigation and waives further repair/acceptance; unchecked requirements above are not passes. No checkpoint product code, timeout, retry or provider configuration was changed.

The unchanged development checkpoint path passed the isolated two-checkpoint case in run `cloud-8482b621`: Project `prj_01m4pab8k2ev5vf5fvce2m4x38`, intents `01a12ca6-0a05-7428-b3b8-fdc134e8aabc` / `01a12ca6-610e-7a67-ad92-fa42f1795d57`, distinct ready SHAs `a86c9c6e207bca8f4513616c2d6bafc4bf1f5698` / `67ae176a155abb09609e2b0caf79d786b2358d92`, no release intent. Recorded-resource cleanup verified=true, zero failures; private operator settled. This establishes intermittency, not a root cause or repair. Private evidence: `/private/tmp/vibeeasy-400-classification.log`.

A bounded read-only provider lookup in the earlier exact failure window did not recover the owned inner cause; unrelated events were excluded from the retained record and the two temporary raw provider JSON files were removed. Temporary test-operator error classification was removed. The proper independently selectable checkpoint regression remains intentional coverage.

The already-running Task-392 journey also finalized C, then failed waiting for its download success message; known owned teardown verified=true, zero failures. No subsequent provider test/deployment/repair was started. See Task 392 for scope and retained evidence.

Debug residues: temporary diagnostic code and raw provider dumps removed; private redacted failure/run logs intentionally retained as evidence. Earlier unregistered source-artifact/native-receipt absence remains unresolved for the exact failed C intent/Project recorded above; metadata cleanup cannot certify it. Safe future action is read-only inspection of those exact durable receipts before any object cleanup, never guessed keys or bucket scans. Closure does not assert these unknown artifacts are absent.

Final cleanup verification: the in-flight deterministic and hosted runners exited; fixture cleanup verified=true, zero failures; exact owned runner/operator process inspection found no survivors. Tooling types, restored-fixture Biome, docs and diff checks passed. No follow-on task was started. The independently queued assistant-guide Task 400 is unrelated and remains queued.
