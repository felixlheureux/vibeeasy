# Task 293 — Game Starter Source

**Status:** Complete — 2026-10-08. Source only; ready for Task 294 catalog/hosted acceptance.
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
- [x] templates/game is a standalone Phaser 4 package;
- [x] exact current Phaser version pinned and researched;
- [x] no React/D1/Drizzle/multiplayer baseline;
- [x] small complete Arcade-Physics game loop exists;
- [x] scene organization is clear and not over-engineered;
- [x] keyboard + touch controls are both usable;
- [x] responsive scaling handles representative viewport changes;
- [x] pause/restart does not leave stuck controls/timers;
- [x] HMR destroys/recreates one game cleanly;
- [x] health endpoint works without DB;
- [x] localStorage is limited/documented as local-only;
- [x] `docs/database.md` conforms to Task 311 exactly for the Game/Hono server boundary;
- [x] AGENTS.md contains the short Task-311 Database capability section;
- [x] README links to `docs/database.md` for leaderboard/cloud-save persistence;
- [x] README/AGENTS explain multiplayer boundaries;
- [x] standalone pnpm check and root gate pass.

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

## Implementation record — 2026-10-08

Authoritative path: standalone templates/game, reusing Basic's pinned Vite/Hono
DB-less Worker, Working bridge and twelve-section recipe. No catalog/runtime
business mutation. Phaser scenes own ephemeral gameplay; pure rules own round
transitions; optional browser-local best is the only persistence. Input tracks
individual key/pointer sources, clears on pause/restart and uses abortable outside
listeners. HMR waits for Phaser 4.2.1's next-frame destroy event, then creates one
replacement; noReturn remains false. Untrusted browser state is never server truth.
Docs impact: app-standard.md + testing.md + README.md plus Game source guides.

Research: official Phaser release page and npm registry both report 4.2.1.
Official Scene/Input/ScaleManager/Arcade docs checked; pinned Game.js confirms
asynchronous destroy, DESTROY event and noReturn=false for replacement. Cloudflare
Vite/Worker docs checked against retained Basic 1.57.0 plugin / Vite 6.4.3 /
Wrangler 4.136.0 configuration. No framework upgrade or provider mutation.

Focused validation plan: pure input/rule tests, actual local workerd health and
standalone type/build; existing root Chromium for scene/keyboard/multi-touch,
resize, lifecycle pause and actual source HMR. Independent frozen install outside
the monorepo proves no hidden workspace dependency. Full fresh root check follows
only once this candidate is credible, since focused checks cannot prove every
repository gate owner. Owned resources are local processes/temp directories only;
stop/remove exact owned resources and keep redacted task evidence.

Focused diagnosis: initial typecheck lacked DOM.Iterable; added that DOM library.
Restricted local workerd launch then failed EPERM before Worker execution; reran
with approved local socket access and all 8 tests/build passed. Initial standalone
install with --ignore-workspace ignored its source-owned build policy; a real
isolated copy installed frozen with its own pnpm-workspace.yaml successfully.
Root install attempted unrelated peer re-resolution; retained only Game importer
and Phaser package/snapshot, preserving every existing root resolution.

Browser first failure: Pause click awaited an enabled button after the multi-touch
phase, but it was disabled (Playwright's 30s action clock, no timeout changed).
Last good: menu, one canvas, actual health, keyboard movement. Hypothesis: harness
observed previous round coordinates before restart finished, or real sentry
collision ended the movement round. Next smallest experiment adds restart readiness
and exact safe position/status observation at that phase; no product patch yet.

Browser diagnosis outcome: simultaneous touch moved both axes and encountered a
real sentry at x371.85/y291.85 after ~366ms. The pause test incorrectly assumed
that round remained active; its own fresh restart is the legitimate prerequisite.
The next focused run found resume drift of exactly one frame (3.6667px at 220px/s):
Arcade retains velocity while the scene is paused and steps before scene.update
clears it. Correction: GameScene.stopMovement clears action sources and physics
velocity before pause/resume. Retain exact no-drift browser assertion; no timeout
increase, replay, sleep or test coverage reduction.

Credible final candidate: focused local Game check is green; actual Chromium
proof passed health/one canvas/start/restart, arrows+WASD, simultaneous CDP touch,
paused positions/timer, blur and explicit visibility-handler branch, no resume
drift, actual Arcade hazard loss/eight collectible win, local best, four viewport
sizes (1280×900, 375×812, 812×375, 320×568) and three source HMR replacements.
Old instances had detached canvases, stopped loops and no remaining game events;
page had no uncaught errors. Phaser inspection was browser response instrumentation
only, not product source. Visibility branch was explicitly simulated; blur and
real scene/physics/frame behavior were observed. Hosted/OS lifecycle proof remains
Task 294. Original config bytes restored after every browser run.

Final costly-run checkpoint: question is whether the clean Game source plus root
validation integration preserves the entire deterministic repository gate. New
evidence is the passing browser/lifecycle correction and independent frozen
installation. Scope is fresh corepack pnpm check, no cached owners, with existing
real local PostgreSQL/workerd/D1 infrastructure; no hosted/cloud deploy. Cheaper
Game checks cannot prove the root integration, architecture and docs owners.
Owned local browser/server/temp directories will be removed; ordinary ignored
build/Turbo outputs may remain. No cloud resources or credentials are created.

## Completion report — 2026-10-08

- Phaser version/research: exact 4.2.1, confirmed by official release page/npm and
  pinned source/types. Native scenes, Arcade Physics and ScaleManager used.
- Game loop/scenes: Boot generates tiny textures, Menu introduces controls, Game
  collects eight stars/dodges bouncing sentries within 30s, GameOver permits restart.
  Pure tested rules keep terminal outcomes stable; no large assets/editor.
- Desktop/touch: arrows/WASD and per-pointer HTML direction buttons, simultaneous
  diagonal actions normalized; all controls cleared on pause/restart/teardown.
- Responsive: ScaleManager FIT/CENTER_BOTH, four tested desktop/narrow/landscape
  viewports, no horizontal overflow and reachable controls in page flow.
- Pause/audio: actual scene physics/timer paused; deliberate Resume clears velocity
  before physics steps. Blur observed; visibility handler explicitly simulated.
  No audio asset/fake mute shipped; README documents local Phaser sound/unlock pattern.
- HMR: async destroy(true, false), abortable DOM listeners and serialized replacement;
  three actual source updates proved one canvas, detached old canvases, stopped loops
  and removed old game event listeners, with no uncaught browser errors.
- Local storage: best score only, optional browser-local convenience, explicitly
  non-authoritative; no cloud save/account/leaderboard/session API.
- Backend: actual local workerd JSON /health, no DB binding, missing API returns 404.
- README/AGENTS/recipe: lightweight guidance, twelve-section Hono database recipe
  with exact pins/binding/migration policy and real-D1 test pattern; no Accounts guide.
- Standalone: isolated frozen install and final pnpm check passed outside the
  monorepo (types, 8 tests, production build). Exact isolated directory removed.
- Browser: local root Chromium proof passed the scenes/input/touch/resize/lifecycle,
  actual physics win/loss and HMR assertions described above. Temporary response
  instrumentation/harness removed; exact source bytes restored and server stopped.
- Root: fresh corepack pnpm check passed 33/33 tasks, zero cached, 3m4.794s;
  Game tests/typecheck/build and formatting are now included in the normal gate.
- Docs impact: updated docs/app-standard.md, docs/testing.md and docs/README.md
  to describe Game authoring source and validation boundaries; Game guides added.
- Deviations: none. Default Vite large-chunk notice reflects the ~1.69MB Phaser
  bundle; no warning threshold or test clock was changed. Hosted/catalog/provider
  proof was not run here because it belongs to Task 294. No provider resources.
- Cleanup: no probes, bypasses or debug configuration remain. Failure evidence is
  summarized/redacted above. Temporary raw gate log is removed; ordinary ignored
  build/Turbo/standard Wrangler diagnostic outputs remain as development artifacts.
  No unresolved debug residue.

Research references: [Phaser 4 releases](https://phaser.io/download/phaser4),
[Scenes](https://docs.phaser.io/phaser/concepts/scenes),
[Arcade Physics](https://docs.phaser.io/phaser/concepts/physics/arcade),
[Input](https://docs.phaser.io/phaser/concepts/input),
[ScaleManager](https://docs.phaser.io/phaser/concepts/scale-manager),
[Game destroy](https://docs.phaser.io/api-documentation/class/game),
[Cloudflare Vite](https://developers.cloudflare.com/workers/vite-plugin/).

Next executable: Task 294 — immutable Game catalog and Working/Live/no-D1 acceptance.
