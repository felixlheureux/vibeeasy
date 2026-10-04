# Task 213 — Prove Development Startup and Checkpoint Process Lifecycle

**Status:** Complete — one verified development deployment and two consecutive fresh owned lifecycle journeys passed; Task 215 is next.
**Priority:** P0 — immediately after Task 212.
**Parent:** [211](211-native-recovery-closure-plan.md).
**Depends on:** [212](212-native-foundation-gate-stabilization.md).
**Blocks:** Task 193 final acceptance.

## Goal

Deploy the already-implemented readiness/supervisor fixes to development only after Task 212 passes, then prove the narrow process lifecycle that previously blocked Task 193 before rerunning the expensive three-cycle recovery suite.

This task owns:

~~~text
dev-server startup readiness
semantic managed-role readiness/restart
checkpoint quiesce/stop convergence
bounded process-supervision diagnostics
~~~

It does not own the full three-cycle source+D1 recovery acceptance.

## Current cloud failures to address

### Dev startup

Observed:

~~~text
initial ensure
~40s startup phase
readiness probe outcome uncertain
status/log observations unavailable
cleanup confirmed
no trustworthy readiness
~~~

Implemented correction:

~~~text
curl HTTP timeout remains 1s
native probe command budget grows from 2s to at most 10s
probe remains clipped by the original role-readiness deadline
~~~

### Checkpoint quiesce

Observed:

~~~text
workspace.checkpoint
→ prepareLocalCheckpoint
→ quiesceDevServer
→ stopRole
→ Native supervision failed
→ workspace.outcome_unknown / inspect_first
~~~

A real process-identity race was reproduced locally:

~~~text
process exits between /proc identity observations
cmdline may disappear/be empty for exited or zombie process
PID reuse/live mismatched identity must remain unknown
~~~

Implemented correction reobserves process state and only settles exit when the identity evidence proves exit/disappearance for the same process generation.

This task must prove the behavior in real development without claiming it caused every historical failure.

## Pre-deployment gate

Before deployment require:

- Task 212 complete;
- exact rebuilt image digest recorded;
- full deterministic repository check green;
- full native foundation + DB/fencing aggregate green;
- development still points at the intended native namespace/application;
- no production or dispatch changes;
- no unsettled owned checkpoint;
- prior synthetic fixtures inspected and cleaned by ownership.

## One controlled forward deployment

Deploy the verified development artifact once.

Record:

~~~text
repository SHA
Worker version
container image digest
ProjectSandbox namespace/application
coordinator/browser quota/Hyperdrive/R2 bindings
~~~

No deployment retry loop.

Verify 100% development traffic is on that exact artifact.

## Narrow cloud acceptance

Use owned synthetic Projects only. Do not start the three-cycle Task-193 recovery yet.

### A. Startup readiness

For one fresh Project:

1. cold ensure;
2. verify dev role running;
3. verify real preview HTTP readiness;
4. record phase timing;
5. physically replace owned compute once;
6. cold ensure again and verify readiness.

No outcome_unknown is allowed for a passing run.

### B. Semantic lifecycle

Run:

~~~text
source read
code.outline
terminate only owned semantic role
next semantic request restarts it
source read / workspace.exec still work
~~~

Use the existing 60s semantic budget. Record timing. Do not increase it again in this task.

### C. Checkpoint quiesce

With dev server running:

1. make unique source change;
2. write unique D1 marker;
3. invoke one checkpoint;
4. verify quiesce/stop completes;
5. independently verify exact Git SHA + checkpoint/snapshot pair;
6. verify runtime resumes afterward.

Require:

~~~text
no Native supervision failed
no unknown checkpoint certified as success
no blind retry
~~~

If checkpoint outcome is unknown, inspect Git SHA, PostgreSQL pointer and snapshot ownership before cleanup. Do not replay automatically.

### D. Process-exit convergence

Using an existing private owned test seam where safe, prove the fixed race:

~~~text
matching process exits/disappears/zombifies during identity observation
→ converges to exited/clean stop

PID reuse/live mismatched identity
→ remains unknown
~~~

Do not add a public arbitrary fault endpoint.

## Diagnostics

On failure preserve safe bounded evidence:

~~~text
phase
supervision category
role state
timing
cleanup result
current durable checkpoint pointer
~~~

No raw customer output in public errors.

## Repetition

After one full A–D pass, repeat the same narrow lifecycle journey on one fresh owned Project.

Two consecutive full narrow passes are required to unblock Task 193.

A failed run must be inspected and cleaned before another attempt; do not retry until green.

## Cleanup

For each run:

- destroy only owned compute;
- delete only receipt-owned repository/snapshot resources;
- verify absence before PostgreSQL ownership cleanup;
- retain Test1;
- no broad R2 deletion;
- no production changes.

## Acceptance

- [x] Verified rebuilt image is deployed once to development.
- [x] Two fresh owned Projects each pass cold startup.
- [x] Each passes one physical replacement + re-ensure.
- [x] Semantic role restart passes with timings.
- [x] Checkpoint quiesce succeeds with independently verified exact source+D1 pair.
- [x] Runtime resumes after checkpoint.
- [x] Unknown checkpoint outcomes are never replayed automatically.
- [x] Exit race converges correctly; PID reuse remains fail-closed.
- [x] Two consecutive narrow lifecycle runs pass.
- [x] Owned cleanup is independently verified.
- [x] Task 193 remains acceptance-only and paused behind R2 migration Tasks 214–221; Task 215 becomes next after this lifecycle gate closes.

Stop after narrow process-lifecycle convergence. Do not run the full three-cycle recovery inside this task.


## Implementation and pre-deployment evidence — 2026-10-03

The explicit `development-process-lifecycle.cloud.test.ts` journey reuses the real OAuth/MCP, browser and provider fixtures. One sequential test owns two fresh Projects and stops on the first failed journey or cleanup. Each performs cold ensure/preview, one physical replacement, source/semantic reads, termination of only the validated semantic role, next-request restart, seven controlled identity observations through the shipped image helper, and one source+D1 checkpoint. Independent GitHub source, PostgreSQL checkpoint/snapshot ownership and bounded private R2 hash/size/marker inspection verify durability; changed dev-role identity plus preview/database requests verify quiescence and runtime resume. Unknown checkpoint responses are observed without replay. Provider cleanup/absence is verified before PostgreSQL ownership deletion.

The local operator returns only snapshot SHA-256, byte count and synthetic-marker presence. It validates exact Project/key/marker selectors and enforces the canonical snapshot byte policy before accumulation. Fifteen deterministic operator tests passed, including cross-Project rejection, metadata/actual-byte limits and cancellation. Cloud/tooling typechecking passed. Docs impact: updated `docs/testing.md` and `docs/local-development.md` for the narrow acceptance and private bounded artifact inspection; no product deadlines or public contracts changed.

Fresh pre-deployment full deterministic check passed: **1,045 tests / 25 tasks**, 1m44.706s. The full native aggregate passed **29/29 / seven files**, 6m24.696s: foundation 25/25, 263.94s, and real PostgreSQL/fencing 4/4, 111.77s. Receipt-owned cleanup verified zero residue after fifty foundation and ten DB-lane creations. The local OCI index is `sha256:b67f88d29c55a7a922f92cd13dd3023ad4996b22ee3c6eb596d6c739c97d6bc9`; the final Wrangler dry run reproduces application manifest `sha256:6a611e54527c1adfd128403ec02901edb991833b78c6b84e80daa1f9f5bcbc1d` and config `sha256:cc18408c75ed58bf2609d242082207e09c0392c06e4f30c17ce962fc50e12f85`.

Read-only development inventory confirmed the native application/namespace and retained coordinator/browser-quota/Hyperdrive/R2 bindings, old namespace absence, only retained Test1 in PostgreSQL, and no unsettled checkpoints or synthetic identities. Eight recorded prior repositories were absent; Test1's private repository identity remained verified. All six recorded snapshot prefixes were empty. Production and dispatch are excluded.

Shared queue edits introduced the R2 persistence migration during this work. Preserve that sequencing: Task 213 proves the current process lifecycle; Task 215 follows, and Task 193 remains paused until Task 221. The queue's overlapping completion/migration paragraphs were reconciled without dropping either decision.


One controlled Wrangler deployment published `api-dev` version **`796c9e41-58e6-46d6-8127-eebd6125b6da`**, release **`5cba47d763c44284f2501a78adfd72105e697bf8`**, uploaded image **`registry.cloudflare.com/672764fb301314616907f08c99358164/api-dev-projectsandbox-project@sha256:6a611e54527c1adfd128403ec02901edb991833b78c6b84e80daa1f9f5bcbc1d`**. Provider deployments show exactly that version at 100%; public `/ready` agrees. Native application/ProjectSandbox namespace `ed09350c2a0940cf8ac2bff08bdb472a`, coordinator `04b1d0f22e3e46cc892d54193cca0e39`, browser quota `0d18c4b8db8047f1844b95e64528f098`, Hyperdrive `eff3c3328b12413b9efafdf1ee226aea` and `snapshots-dev` are retained; old namespace remains absent. No secret update, Auth/preview/dashboard rollout, infrastructure migration, production or dispatch change was needed. A prior local deployment guard rejected test-generated fixture config before any provider command; canonical config was regenerated and dry-run verified before the single actual deploy.

Research checked pinned `@cloudflare/sandbox` 1.0.0 Files/native Container types and Wrangler 4.136.2 against current official [Sandbox command guidance](https://developers.cloudflare.com/sandbox/commands/), [SDK reference](https://developers.cloudflare.com/sandbox/reference/), [native Container API](https://developers.cloudflare.com/containers/api/durable-object-container/) and [Wrangler deployment commands](https://developers.cloudflare.com/workers/wrangler/commands/#deploy). Reviewed the official [Wrangler native scheduling changelog](https://github.com/cloudflare/workers-sdk/blob/main/packages/wrangler/CHANGELOG.md): the namespace-backed application and image metadata are version-owned, and physical compute identity requires separate observation. Local skills still describe the older stable/preview split; installed 1.0.0 and current docs establish the native Container + Files mechanism. No package upgrade or old Sandbox API was introduced.


## Narrow development acceptance closed — 2026-10-03

Exact command: `corepack pnpm test:cloud tests/cloud/development-process-lifecycle.cloud.test.ts --silent=false --reporter=verbose`. **One sequential test / two full fresh owned journeys passed**, 569.193s test / 570.12s Vitest, exit 0, no test retry, no deployment retry, no unknown product outcome and no `Native supervision failed`. OAuth/MCP calls and actual signed Chromium previews use the deployed release above.

| Phase | First fresh Project | Second fresh Project |
| --- | --- | --- |
| Cold startup + preview | 62.780s | 57.794s |
| Physical replacement + startup | 71.983s | 57.371s |
| Semantic cold readiness | 31.607s | 26.373s |
| Semantic restart | 24.185s | 22.433s |
| Shipped identity decision seam | 0.867s | 0.898s |
| Checkpoint quiesce + resume | 46.691s | 43.492s |

Run `cloud-a30d3259`, public Project `prj_01m42dgsj1e1wtw2vc9qx9qmb8`: physical boot `0c8533cd-c198-4ef2-a2fe-39b770593afb` → `dc0a75db-a2a3-4e52-8c43-0996fc9057be`; exact source `cc589d3686516168e49b1f074436c6c473a7c37c`, checkpoint `01a104dc-1a5c-7d86-88ff-8ad3999723cd`, snapshot `01a104dc-1648-723a-add6-6685568e11c2`.

Run `cloud-3c2a1383`, public Project `prj_01m42dsxj3f7h8jtrevt3n4k93`: physical boot `7c6ba707-87a6-4cfe-b3de-14f799cd2a0f` → `a5233b64-4d09-4250-990c-b4068ac77ea0`; exact source `93d4ec8409dcd2222a6b86a97cb453bc1118518b`, checkpoint `01a104e0-3937-77a2-a503-a08fe9b2ed42`, snapshot `01a104e0-3533-7534-a143-721fa65a799c`.

Each verified changed semantic-role token within the same physical generation, subsequent source reads/exec, changed dev-role token after checkpoint, matching GitHub source, ready owned PostgreSQL pair, independently matching R2 SQL SHA-256/size and unique D1 marker, then actual rendered preview and D1 HTTP response. Seven controlled cases per Project exercise disappearance/matching zombie convergence and live mismatched/reused identity rejection through the shipped image helper. They prove those decisions, not that every historical failure had this cause. The unchanged semantic budget remains 60 seconds; no production deadline was increased.

Each journey completed receipt-owned compute/repository/snapshot deletion and verified absence before ownership-row cleanup. A separate final read-only inspection verified both exact owned native actors use the `6a611e54...` image and are stopped, both repositories return absent with independently issued installation credentials, both exact R2 prefixes contain zero objects, and PostgreSQL contains only retained Test1 with zero development checkpoints/snapshots and no identities for either run. No broad bucket deletion, Test1 reset, production or dispatch change occurred. The native actor IDs are `263a8807d868a8350f99cdda38215bbe885d8fca9253078c3778249b98d1c6cd` and `7efcbed6d841af003c69676556453274ca2014264476a61baab2105ef3e668e4`.

After cloud acceptance, diagnostics gained explicit marker/pair/resume phase labels, and partial setup cleanup now retains durable ownership if Project creation is unknown or repository inspection is unavailable. These fail-closed guards do not change the accepted successful journey. Final cloud typecheck, formatting, documentation and whitespace checks passed. No unknown checkpoint was injected or observed in this cloud sample; the harness performs only observations on that failure path and never replays the mutation. This is bounded lifecycle regression evidence, not reliability statistics, full three-cycle recovery, inactivity acceptance or historical Test1 attribution.

Task 211's native lifecycle prerequisite gate is closed. Task 215 is next under parent 214; Task 193 remains acceptance-only and paused until Tasks 214–221 complete. The expensive three-cycle acceptance was not run in this task.
