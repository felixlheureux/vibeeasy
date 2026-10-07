# Task 294 — Game Template Catalog and Working/Live Acceptance

**Status:** Queued — execute after Task 293.
**Priority:** P0
**Parent:** [286 — Basic, Website, and Game Starter Expansion Plan](286-starter-family-expansion-plan.md)
**Depends on:** Task 293 and optional database foundation.
**Successor:** late Task 37 API audit after starter parent 286 closes.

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
- [ ] Game v1 immutable identity/source retained;
- [ ] game selector works while app remains default;
- [ ] Game starts DB disabled;
- [ ] Working sample gameplay is actually interactable;
- [ ] desktop + touch controls proven;
- [ ] responsive resize/orientation usable;
- [ ] scene restart/pause releases controls correctly;
- [ ] HMR leaves exactly one live Phaser instance/canvas;
- [ ] source-only checkpoint survives physical replacement;
- [ ] database/migrate skipped;
- [ ] no D1/provider DB binding exists;
- [ ] Live gameplay/health pass;
- [ ] starter assets stay bounded/practical;
- [ ] App/Basic/Website build regressions pass;
- [ ] owned cleanup verified.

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
