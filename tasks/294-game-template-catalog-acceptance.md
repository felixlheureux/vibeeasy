# Task 294 — Game Template Catalog and Working/Live Acceptance

**Status:** Complete — 2026-10-09 UTC. Immutable Game v1 and hosted Working/Live/no-D1 acceptance passed.
**Priority:** P0
**Parent:** [286 — Basic, Website, and Game Starter Expansion Plan](286-starter-family-expansion-plan.md)
**Depends on:** Task 293 and optional database foundation.
**Successor:** [297 — Project creation catalog policy](297-project-creation-catalog-policy.md), following parent 296; late Task 37 follows dashboard creation acceptance.

## Task-size gate — coordinated immutable-template promotion
```text
[x] one dominant outcome: publish Game v1 and prove real DB-less Phaser Working/Live lifecycle
[x] immutable catalog + browser/provider acceptance coupled for this version
[x] no Game source redesign
[x] no multiplayer
[x] <=3 milestones
```

## Goal
Add public template key `game`, freeze exact Game v1 source, and prove a fresh Game Project from creation through Working gameplay/HMR, source-only checkpoint/recovery, DB-less release, and Live browser play.

## Catalog
Create immutable Game v1:
```text
template key = game
database_enabled = false
active version = Game v1
source_ref = game/1/sha256:<exact digest>
initial Git SHA = exact retained Game source
```

App remains default. Do not mutate existing retained artifacts.

## Public creation
Prove:
```text
projects.create({ name, template: "game" })
→ exact Game v1
→ database_enabled=false
```

## Working acceptance
Fresh Project:
```text
exact source/initial Git identity
frozen install
pnpm check
Working preview loads one canvas/game instance
health endpoint works
```

Use existing VibeEasy browser acceptance tooling to play enough of the sample game to prove actual mechanics rather than only canvas existence.

Desktop proof:
```text
start game
keyboard movement/action as applicable
collision/score progression
pause/resume
restart after game-over/completion
```

Mobile/narrow proof:
```text
touch controls visible/reachable
multiple simultaneous touch actions when required
controls release correctly across scene restart
canvas fits without clipping critical game/control area
orientation/resize remains usable
```

## HMR proof
Make one focused source change through public workspace tooling while the game is running.

Prove:
```text
HMR applies
old Phaser.Game destroyed
one replacement canvas/game instance
no duplicate input callbacks/listeners
current app remains interactable
```

Do not prove HMR by full page reload alone.

## Visibility/lifecycle proof
Using browser lifecycle controls available in existing harness, prove the starter's pause/resume policy does not advance gameplay incorrectly or leave controls stuck.

## Source-only checkpoint/recovery
Through public workspace path:
```text
manual checkpoint
snapshot_id=null
no DB snapshot
physical Sandbox destroy
rehydrate exact source
Game starts/plays again
```

Local browser preferences/high score are browser-local and are not expected to restore through Project checkpoint. The test/report must distinguish this truthfully.

## Release / Live
Release exact checkpoint:
```text
build succeeded
database skipped
migrate skipped
publish succeeded
health succeeded
activate succeeded
```

Live proof:
```text
HTML/assets load
health works
sample game starts
keyboard interaction works
representative pointer/touch interaction works
no page errors
```

## No-DB provider proof
Verify:
```text
no development DB snapshot artifact
no production database ownership row
no provider D1
candidate has no DB binding
```

## Vite/build regression
Game must use the existing Vite profile, not a task-specific build branch.

Run representative App/Basic Vite build regressions and Website Astro profile regression after all starter work is present.

## Performance sanity
Do not establish arbitrary score thresholds. Record and inspect practical starter basics:
```text
initial built asset size within existing deployment quotas
no accidental multi-megabyte demo art/audio
no repeated asset fetch loop
no obvious console/page errors
```

Do not add a full performance lab.

## Cleanup
Use exact Project/provider ownership cleanup. Capture diagnostics before cleanup on failure.

## Acceptance criteria
- [x] Game v1 immutable identity/source retained;
- [x] game selector works while app remains default;
- [x] Game starts DB disabled;
- [x] Working sample gameplay is actually interactable;
- [x] desktop + touch controls proven;
- [x] responsive resize/orientation usable;
- [x] scene restart/pause releases controls correctly;
- [x] HMR leaves exactly one live Phaser instance/canvas;
- [x] source-only checkpoint survives physical replacement;
- [x] database/migrate skipped;
- [x] no D1/provider DB binding exists;
- [x] Live gameplay/health pass;
- [x] starter assets stay bounded/practical;
- [x] App/Basic/Website build regressions pass;
- [x] owned cleanup verified.

## Stop condition
Stop when Game is a public immutable DB-less starter with proven Working and Live browser gameplay. Do not add multiplayer.

## Non-goals
```text
No database enable fixture
No leaderboard/cloud save
No multiplayer/P2P/DO
No game accounts
No game editor
No 3D
```

## Completion report
```text
Game version ID:
Source_ref:
Initial SHA:
Fresh Project:
Desktop gameplay:
Touch/mobile:
Resize/orientation:
Pause/restart:
HMR single-instance proof:
Source-only checkpoint/recovery:
Release steps:
No-D1 proof:
Live gameplay:
Asset/performance sanity:
Framework regressions:
Cleanup:
```

## Implementation record

Authoritative path: PostgreSQL catalog → ProjectsService → immutable registry →
leased WorkspaceManager bootstrap. Existing checkpoint/DeploymentBuilder/Vite
publisher owns exact source, DB-less skipping and unknown outcomes; no new branch.
App remains default; historical artifacts are unchanged. Trust/bounds and cleanup
remain owned by public services and the existing release fixture.
Docs impact: architecture.md, agent-interface.md, app-standard.md, testing.md,
README.md and docs/README.md describe immutable Game selection and acceptance.

Research: checked official Cloudflare Vite, Phaser Game and Playwright CDPSession
docs against pinned Phaser 4.2.1, Vite 6.4.3/plugin 1.57.0 and root Wrangler
4.147.0/Playwright 1.63.0. No dependency/provider API upgrade. Browser response
instrumentation observes actual Phaser instances without changing retained source
or production assets. Actual blur uses Chromium window minimization, followed by frozen/active lifecycle.

Game v1: 01995b6f-0000-7000-8000-000000000008
Source_ref: game/1/sha256:95ecdca17c8a6222a4936c84e7dc442a5396f90f58291bcaf98e83ba7e6e1190
Initial SHA: add450628a6fe78a6e080e29568cf1979cb2d9e8

First focused registry proof passed 8/8; image contract 15/15; cloud tooling types
passed. Initial unit command referenced a nonexistent config (no tests executed);
corrected to the actual package script. Restricted integration/server startup
could not access Docker/local sockets; retry unchanged with authorized access.
Before native image build: question is whether the retained manifest/cache supports
exact offline Game managed startup. Unit proof cannot establish native compute.
Build one ordinary local Project image and run the selected native Game fixture,
with its exact owned compute teardown. No hosted resources yet.

Focused harness evidence: headless bringToFront does not change document focus;
Chromium minimization pauses only after disabling Playwright focus emulation.
Protocol probe confirmed this sequence, without synthetic visibility events.
Touch teardown originally canceled an already-ended gesture and masked its failure;
track actual active gesture ownership. Narrow scroll rounds fractional CSS pixels:
a button bottom was 812.46875 at height 812, while its gesture center is reachable.
Use actual touch-center geometry (and visible controls/canvas/no horizontal overflow)
instead of falsely requiring fractional scroll positioning. No product change,
timeout increase or synthetic physics/input substitution.

Credible candidate: exact native offline Game startup passed 1/1 (55.69s test,
71.29s total), 3 owned creations/zero residue; PostgreSQL selector/retry 9/9 and
migration 1/1 passed; registry 8/8, image contract 15/15 and tooling types passed.
Final focused local Chromium proof passed real keyboard/collectible collision/score and round loss,
pause/window blur/frozen-active, three narrow/landscape sizes, simultaneous touch,
restart while pointers remain held, actual HMR old loop/event/canvas teardown and
single replacement. Original Game source restored byte-for-byte; browser closed.
Temporary local browser/protocol scripts removed, local server stopped next.

Before fresh full gate: question is whether this cleaned final catalog/cache and
acceptance integration preserves all deterministic owners, including App/Basic
Vite and Website Astro regressions. Cheaper focused checks cannot answer that.
Run fresh corepack pnpm check with normal PostgreSQL/workerd infrastructure;
owned tests handle teardown. No hosted Project has been admitted. Normal ignored
local image/build/Turbo outputs are development artifacts. Development migration
and standard platform-only rollout follow only a passing credible final gate.

Before additional build-profile regression: final Game native/browser proof is green.
Task explicitly requires representative Vite/App/Basic and Website Astro proof.
Fresh root gate owns Basic/Website authored builds; run authored App Vite build and
existing native exact-backup Vite/DB-less/Astro build cases on the unchanged trusted
builder. A static/type check cannot prove actual offline native artifact/recovery.
Existing local build image suffices for these unchanged fixtures (none needs Game
packages); no hosted mutation or runtime-image rebuild required for this proof.
Native fixture owns exact backup/artifact/compute teardown.

First fresh full gate failed in capability-upgrade's exhaustive retained catalog
expectation: actual Game v1/false was absent from the expected list. 451 other
integration tests passed. Add that exact entry while preserving the historical
upgrade/default/immutability assertions. Focused capability regression precedes
the required new fresh full gate; no product or provider correction. Native
Vite/DB-less/Astro exact-source build regression passed 3/3 (6 unrelated cases
intentionally unselected), 10 owned creations/zero residue; actual App Vite build
passed. Development migration remains unapplied, with exact 23-entry preflight
verified and every retained version recorded for post-migration comparison.

Focused capability-upgrade regression passed 1/1, then fresh full gate passed
33/33 tasks, zero cached, 3m6.541s. All 452 PostgreSQL integration cases passed.
Before development promotion: verified exact existing test-target 23-entry ledger,
unchanged prior catalog and passing final deterministic/native/browser candidate.
Apply ordinary additive 0023 through the canonical Drizzle migrator, compare all
prior retained versions unchanged, then standard development --platform-only
rollout. Local proof cannot certify deployed images/registry/routing; no production
rollout or deletion/replacement of existing Projects. Hosted acceptance owns only
its synthetic identity/Project/source/deployment/candidate/route via existing
receipt-backed cleanup. The development image and Worker history are intentional
normal deployment outputs. Inspect unknown acknowledgements before retrying.

Development additive 0023 migration committed and verified: Game v1 active,
DB/Accounts false, every previous retained version unchanged. Migration scratch
helper removed. Fresh gate, actual App build and native profile regressions passed.
Proceed with ordinary development-only Platform/Dispatch/Preview rollout.

Development rollout: Project image layers reported Pushed, but CLI has not
acknowledged its manifest/Worker upload. Read-only exact tag inspection returned
no such manifest for api-dev-projectsandbox-project:wrangler-mv0ct93b. This remains
registry finalization unknown, not deployed Game code. No second push, retry,
timeout change or hosted acceptance Project admitted. Await owning CLI outcome.

Human took over deployment. The first rollout stopped before acknowledgement
of Game Worker code: registry build-layer PUT timed out awaiting response headers
for d56773564b81dce346820089212039e81b99674abc7e9e924c67f04018fe5742;
Docker then reported missing local build tag
api-dev-deploymentbuildrunner-build:wrangler-mv0ctetw (exit 1). Project image
24854f4630a9ad3ce75c61f5b43a4e793e33e0c8b604ecf7a07a229b0e2d36e6
was acknowledged; unchanged migration image was ready. No hosted acceptance
Project was admitted. The additive Game catalog migration is already applied.
Handoff command: corepack pnpm deploy:development --platform-only. Inspect
Platform serving version/config before a replacement attempt, per rollout wrapper.
Hosted Game acceptance remains pending after successful human deployment.
Debug residues: temporary source/protocol/migration scripts removed and local
browser/server/native resources closed. Bounded task evidence retained here;
Task-294 raw logs remain under /tmp/vibeeasy-task294-*.log for this unfinished
rollout/acceptance handoff. Normal ignored build/Turbo/image outputs retained.

Human reports successful standard development rollout. Before hosted acceptance:
local/native/fresh gate and additive catalog proofs are green; deployed lifecycle
is the remaining question. Run only tests/cloud/game-template.cloud.test.ts via
the existing cloud credential/target preflight, ordinary public OAuth/MCP and
receipt-owned source/candidate/route cleanup. This single fresh Game journey
certifies the acknowledged human rollout; no further deployment requested.

### Hosted failure diagnosis — 2026-10-09 UTC

- User completed the development rollout. Auth release `5d7ba96b65e5267c673e3e2906b1061330472799`; Platform release `6ef68e852a580fa9440458facef50ba9242abedb`, serving Worker version `552fd869-5155-40a9-be97-dbe7e128e65f`.
- Run `e2e-33b4bdee3e89`: exact Game catalog/hydration, no D1, Working gameplay/HMR and physical checkpoint recovery passed. Live failed at the build boundary. Project `prj_01m4f96k06eahtbad6vq603a8v`; internal Project `01a11e93-4c06-72a3-a5a9-a6ddcc01a91b`; checkpoint `01a11e95-75a0-70d8-83c7-e8da806c8b7e`; deployment `01a11e95-7983-752a-9930-efcd47313a6e`.
- Workflow is terminal errored, `deployment_step_reconciling`. Build ran 02:54:42.584–02:55:49.100 UTC; PostgreSQL build/deployment remain reconciling. No persisted build artifact, candidate, production database or activation exists. Workspace runtime destruction was acknowledged. Remaining Project/source/identity ownership is retained until canonical build inspection and cancellation settle it. Private ownership receipt: `/var/folders/kb/2qscjqm10fbg1c5pfzlgrbz80000gn/T/vibeeasy-release-ueX8Sc/ownership.json`.
- Bounded provider traces show the exact DeploymentBuildRunner read the source archive and persisted a final build receipt; no artifact upload trace. No automatic build replay is authorized by this observation.
- Hypothesis: the trusted production build fails for the actual Game source/dependency set, despite successful authoring build and preview. Smallest falsifying experiment: add Game to the existing native exact-backup/offline Vite production-builder regression and run only that case. Rebuild the local Builds image because the previous native image omitted Game's dependency cache. This proves native execution/output against the same wrapper without another hosted Project, and cannot be replaced by `pnpm build` outside the trusted build wrapper. Target: owned local Docker/workerd; expected one test and bounded owned containers/R2, cleaned by existing fixture. A pass redirects diagnosis to provider/runtime or checkpoint differences.

- Canonical public `deployments.cancel` inspected the terminal build and returned cancelled. Exact existing fixture cleanup verified the old Project removed, its source archives deleted, and Workspace/identities removed. Cleanup used a fresh ordinary Better Auth OAuth test actor granted membership only in the receipt-verified synthetic Workspace; no forged credentials or altered deployment status. Temporary actor was removed.
- The first native filter selected zero tests because Vitest filters the parameterized title before case substitution. This is no acceptance evidence; existing exact-backup title selection now covers four cases (prior Vite DB/no-DB and Astro plus new retained Game), with the same cleanup plan. Updated build image manifest `70ef9f3332e77e7d574bfbe910949798ce13eab47db798165b5a6cef98e97ddd`.

- Focused native exact-backup regression passed 4/4 (Vite DB, Vite no-DB, Astro and actual retained Game), six unrelated negative cases intentionally omitted by title selection. Duration 84.22s; 13 owned creations, zero residue. Hypothesis of a reproducible retained Game build-wrapper failure rejected locally; hosted failure cause remains unknown.
- Acceptance diagnostics now preserve Game assertion location and original failure alongside cleanup errors. Shared release cleanup retains the authenticated client until terminal Workflow inspection and canonical cancellation of an uncertain owned deployment; the production fixture still refuses unresolved outcomes. This matches the manually proven old-run settlement and changes no product retry or timeout.
- Next expensive experiment: one fresh complete Game cloud acceptance on the unchanged deployed revision, after old-run cleanup and successful exact Game native build. Question: reproducible hosted build failure vs a transient provider/runtime failure. Sample budget: two total hosted attempts; if the same build boundary fails again, stop the broad journey and isolate provider execution with better first-error observation. Full journey remains mandatory for Task 294; unchanged local build cannot certify cloud production. Existing explicit non-production test credentials and exact receipt/provider cleanup apply. Expected one Project/release/runtime and browser. In parallel run the fresh deterministic gate for final test/cleanup edits; it cannot substitute for hosted proof.

- Exact first-failure trace correlation finally exposed the provider boundary: trace `f3e49f056d9131b33fd9a75005e061fe`, DeploymentBuildRunner DO `c934df915e8b39d134db7ad034dcc077fd2c8c79fa5a866e0c27b7090d4cf0f2`, reported “The container connection is temporarily unavailable, try again shortly”. No Game compile error was observed. This is observed provider failure, not proof of a product/source defect; native Game build passed. Platform correctly retained inspect-first state rather than automatically replaying the build. The fresh run had reached building when independently inspected.

### Final acceptance — 2026-10-09 UTC

- Fresh hosted run `e2e-da696747b92f` passed 1/1, 185.39s test / 186.28s total, against the same deployed Auth/Platform revisions. Project `prj_01m4fa8j6kecnrn3ga6ssyzhwx` (internal `01a11ea4-48d3-732b-8a8e-0a3673efc79d`); exact source-only checkpoint `01a11ea6-2d6b-7761-8fe7-8059ac84fff8`; deployment `dep_01m4facc2mer6rj1x4rzqf2sqp`.
- Proven: exact retained identity/all files, frozen install/check; actual collectible collision/score and keyboard movement; pause/blur/frozen-active policy; 375×812, 812×375 and 320×568 usable canvas/controls; simultaneous right/down touch and restart while pointers remain held; round loss/restart; HMR old canvas detached, loop stopped, events removed, one replacement instance and functioning callbacks.
- Public source-only checkpoint has no snapshot/D1. Physical Sandbox destruction followed by cold recovery restored the saved edit and exact checkpoint Git identity; an uncheckpointed edit did not survive. Browser-local high score/preferences are not source checkpoint state.
- Exact release build/publish/health/activate succeeded; database/migrate skipped. Real candidate settings contain no D1 binding; scoped provider queries, durable DB ownership and snapshot-object inspection prove no D1/snapshot. Live HTML/assets/health, keyboard and simultaneous touch gameplay, resize and lifecycle all passed, without page errors or a repeated asset request loop.
- Actual build artifact passed the existing 8 MiB total / 4 MiB per-file production bounds. Standalone final Game build: main JavaScript 1,692,089 bytes and CSS 1,301 bytes; no demo art/audio payload. Hosted response sizes were bounded and observed by the test; no arbitrary performance score threshold.
- Fresh deterministic `corepack pnpm check`: 33/33 tasks, zero cached, 3m9.065s; Platform integration 452/452, unit 590/590, root tests 316/316. App/Basic Vite and Website Astro builds passed. Real native exact-backup builder regression 4/4 includes Game; native Game hydration/startup 1/1; native fixtures verified zero residue.
- Both hosted attempts' exact provider/Project cleanup verified. First unknown build was inspected/cancelled through the canonical public path before cleanup; no automatic replay, timeout increase or source/provider bypass. The unchanged second revision passed, consistent with the observed first-run provider connection failure.
- Debug residues: temporary scripts/probes/credentials/provider traces and raw task logs removed after preserving this bounded evidence. Exact receipt directories removed after cleanup verification. Reusable named native test images retained for their documented test purpose; no owned running browser/process/container/provider resource remains.
- Parent 286 closes. Task 297 is the next executable according to the current queue; multiplayer remains deferred and Accounts remain App-only.

Post-cleanup focused checks: registry 8/8; release evidence + image contracts 17/17; docs and diff whitespace checks passed. A direct post-cleanup command named a nonexistent unit config and executed no tests; the canonical package `test:unit` command corrected it and passed. Independent exact successful-run PostgreSQL inspection returned zero Projects, deployments, synthetic users and admission records. Final worktree contains only intentional implementation/tests/docs; no scratch scripts remain.
