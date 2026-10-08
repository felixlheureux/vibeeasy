# Task 293 — Game Starter Source

**Status:** Queued — execute after Task 292.
**Priority:** P0
**Parent:** [286 — Basic, Website, and Game Starter Expansion Plan](286-starter-family-expansion-plan.md)
**Depends on:** optional database foundation, App authentication Tasks 303–310, [311 — Database Capability Recipe Standard](311-database-capability-recipe-standard.md), and the existing Vite production profile.
**Successor:** [294 — Game Template Catalog and Working/Live Acceptance](294-game-template-catalog-acceptance.md)

## Task-size gate
```text
[x] one dominant outcome: create templates/game as a clean DB-less 2D browser-game starter
[x] Phaser/Vite source only
[x] no catalog activation
[x] no multiplayer
[x] <=3 milestones
```

## Goal
Create a small, understandable 2D game starter that gives coding agents correct browser-game foundations without turning VibeEasy into a game engine/editor.

## Framework — locked
Use Phaser 4.

Planning research:
- Phaser v4.2.1 was released July 9, 2026;
- Scenes are the framework's native lifecycle/composition model;
- Arcade Physics is intended for lightweight platformer/top-down/puzzle behavior;
- input handles pointer/touch and supports keyboard/gamepad;
- ScaleManager owns canvas sizing/alignment.

Re-check exact current Phaser release/source/docs before coding:
- https://phaser.io/download/phaser4
- https://docs.phaser.io/phaser/concepts/scenes
- https://docs.phaser.io/phaser/concepts/physics/arcade
- https://docs.phaser.io/phaser/concepts/input
- current Phaser ScaleManager docs

Pin an exact compatible Phaser release in the starter lockfile. Do not track latest loosely.

## Locked baseline stack
```text
Phaser 4
TypeScript
Vite
Cloudflare Vite plugin
Hono for /health and future stateless server seam
plain CSS for page/canvas shell
Vitest for pure game logic/tooling
```

Do NOT include by default:
```text
React
shadcn/Tailwind unless a concrete game-shell need proves useful
D1/Drizzle/migrations
TanStack libraries
Matter Physics
auth
multiplayer/WebRTC/Durable Objects
large asset packs
third-party game editor runtime
```

Arcade Physics is enabled only where sample mechanics need it.

## Sample game
Ship one small, complete, asset-light 2D game designed to teach architecture rather than content.

Preferred shape:
```text
top-down collect/dodge arcade loop
short session
score
hazards
win/lose or timed completion
restart
```

Use primitive/generated/local graphics so the starter has no licensed art dependency and stays easy to re-theme.

Do not build multiple levels, inventory, dialogue, procedural worlds, or a large demo.

## Scene ownership
Use a small clear scene lifecycle, for example:
```text
BootScene     → create/generate/load tiny assets
MenuScene     → start/mute/basic instructions
GameScene     → gameplay
GameOverScene → score/restart
```

Do not create one Scene per trivial object.

Game-specific reusable code may use:
```text
input/
entities/
systems/
state/
```
only where real source exists. Avoid empty architecture folders.

## Input baseline
Provide one small action-oriented input layer so game logic does not depend directly on a single keyboard layout.

Prove:
```text
keyboard: arrows and/or WASD
touch/pointer: usable mobile controls
controls do not stay logically pressed across scene restart/pause
multiple simultaneous touch actions work where layout requires them
```

Do not add a generic remapping framework.

Gamepad support may rely on Phaser's normal capability but is not a required v1 UI/settings feature.

## Responsive canvas
Use Phaser ScaleManager/current recommended mechanism to:
```text
fit available viewport/container
preserve game aspect/usable world coordinates
center appropriately
respond to resize/orientation
avoid unreachable off-screen controls
```

Do not implement canvas scaling with arbitrary DOM transforms that fight Phaser.

Test representative narrow/tall and desktop sizes in later acceptance.

## Pause / lifecycle
Handle browser lifecycle truthfully:
```text
document hidden / page loses active play context
→ pause gameplay/timers/physics as appropriate
→ resume deliberately
```

Do not let background tabs continue an accidental real-time game loop if starter semantics expect pause.

Keep menu/game-over state distinct from browser visibility pause.

## Audio baseline
Include the architecture for sound/mute only if a tiny generated/local sound can be shipped cleanly.

Requirements if included:
```text
browser autoplay restrictions respected
sound begins only after user gesture where required
mute state obvious and local
no remote media
```

If no useful sound asset is included, document the supported Phaser sound location/pattern instead of shipping fake audio controls that do nothing.

## HMR-safe lifecycle
Vite HMR must not create multiple Phaser.Game instances or duplicate input/audio listeners.

Own exactly one bootstrap/destroy seam.

Expected pattern conceptually:
```text
create Phaser.Game once
on Vite HMR dispose → game.destroy(...)
remove DOM/listeners owned outside Phaser
new module instance creates one replacement
```

Use exact Phaser 4 destroy semantics after inspecting current types/source.

## Backend seam
Keep one Hono Worker with:
```text
GET /health
```

No database binding.

Do not invent a leaderboard/session API in Game v1.

README explains future server uses such as matchmaking/leaderboards/cloud save but they are absent until requested.

## Local persistence
For starter-owned convenience only, browser localStorage may store:
```text
mute preference
local best score
```

Clearly label this as per-browser/local, not authoritative/shared/cloud progress.

Shared leaderboard/cloud saves require Project database enablement later and must follow `docs/database.md`.

## Source shape
Suggested:
```text
templates/game/
  README.md
  AGENTS.md
  docs/database.md
  package.json
  pnpm-lock.yaml
  index.html
  vite.config.ts
  wrangler.jsonc
  public/favicon.svg
  src/
    main.ts
    game/
      config.ts
      create-game.ts
      scenes/
      input/
      state/
    server/
      index.ts
    styles.css
  tests/
```

No React application root.

## Verification loop
Starter declares:
```text
pnpm typecheck
pnpm test
pnpm build
pnpm check
```

Unit-test pure deterministic game state/rules rather than Phaser internals.

Focused runtime/browser proof during implementation should establish:
```text
one game instance
scene start/restart
keyboard action mapping
touch controls
resize
visibility pause/resume
HMR dispose/recreate without duplicate canvas/listeners
health endpoint
```

Use existing VibeEasy browser tooling for browser acceptance; do not install a competing heavy game E2E framework in every generated Project.

## README / AGENTS / database recipe

Task 311 is authoritative.
Follow the durable [database recipe standard](../docs/generated-app-database-recipe.md)
for all twelve sections, exact pins, runtime access, AGENTS guidance and README link.

This starter MUST ship:
```text
docs/database.md
```

The guide contains the full Task-311 recipe using the Game Hono server boundary:
```text
src/server/db/schema.ts
server Env with DB: D1Database
server endpoint → drizzle(c.env.DB)
```

Gameplay/canvas code never talks directly to DB.

AGENTS.md MUST contain the concise Task-311 `## Database capability` section and point to `docs/database.md`; keep it lightweight.

README covers:
```text
Phaser scene lifecycle
where game rules/entities/input live
assets
responsive scaling
keyboard/touch
audio lifecycle
localStorage limits
adding server endpoints
adding DB later for leaderboard/cloud save
multiplayer is not in Game v1
pnpm check
```

AGENTS stays short and tells coding agents to keep gameplay logic testable outside scene glue where practical, avoid giant scenes, and verify controls on both desktop/mobile.

## Database/multiplayer boundary
Game v1 database_enabled=false and has no DB source.

Do not add a database because games might eventually need leaderboards.

Do not add P2P/WebRTC or Durable Objects. Task 295 owns future multiplayer capability research/implementation.

## Acceptance criteria
- [ ] templates/game is a standalone Phaser 4 package;
- [ ] exact current Phaser version pinned and researched;
- [ ] no React/D1/Drizzle/multiplayer baseline;
- [ ] small complete Arcade-Physics game loop exists;
- [ ] scene organization is clear and not over-engineered;
- [ ] keyboard + touch controls are both usable;
- [ ] responsive scaling handles representative viewport changes;
- [ ] pause/restart does not leave stuck controls/timers;
- [ ] HMR destroys/recreates one game cleanly;
- [ ] health endpoint works without DB;
- [ ] localStorage is limited/documented as local-only;
- [ ] `docs/database.md` conforms to Task 311 exactly for the Game/Hono server boundary;
- [ ] AGENTS.md contains the short Task-311 Database capability section;
- [ ] README links to `docs/database.md` for leaderboard/cloud-save persistence;
- [ ] README/AGENTS explain multiplayer boundaries;
- [ ] standalone pnpm check and root gate pass.

## Stop condition
Stop when Game source is independently green and ready for immutable catalog promotion. Do not add multiplayer or public catalog entry yet.

## Non-goals
```text
No catalog activation
No DB
No leaderboard/cloud save
No auth
No multiplayer
No WebRTC
No Durable Objects
No 3D
No level editor
No React shell
```

## Completion report
```text
Phaser version/research:
Game loop:
Scene structure:
Input desktop/touch:
Responsive scaling:
Pause/audio:
HMR lifecycle:
Local storage:
Backend health:
README/AGENTS:
Standalone check:
Browser proof:
Root gate:
Deviations:
```

## Conditional optional authentication documentation (Task 321)

If and only if Task 320 was explicitly approved and implemented **before authoring this starter**, require the auth-less starter's `docs/auth.md` to conform to [Task 321](321-authentication-capability-recipe-standard.md), add its short `AGENTS.md` Authentication capability pointer and a single README link. The recipe is documentation for *opt-in integration by agents*, not Better Auth libraries/UI/DB/schema in default source. Source and Project accounts_enabled remain off. Existing `docs/database.md` remains mandatory. If Task 320 remains blocked or unsupported, do not claim Accounts can be enabled, and do not ship a misleading actionable auth guide. No extra starter implementation or standalone auth acceptance is added to this task; Task 322 owns integration proof.
