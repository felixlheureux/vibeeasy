# Star Run — Game starter

A small Phaser 4.2.1 / TypeScript browser game, with Vite, the Cloudflare Vite
plugin and a Hono Worker. No React, authentication, database or multiplayer is
included. Replace the title, favicon, colors and mechanics freely.

## Run and verify

Use Node 24 and Corepack pnpm 12.5.1:

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm dev
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
corepack pnpm check
```

Development uses strict port 5173 on 0.0.0.0. Vite owns HMR; the development-only
Working bridge reports content-free connection state to a configured dashboard
origin and is absent from production. VibeEasy owns checkpoint/recovery and Live
publication; do not run Wrangler deploy from a Project workspace.

## Play

Collect eight gold stars in 30 seconds without touching a pink sentry. Arrows or
WASD move the blue player; hold the direction buttons for touch/pointer movement.
Two direction buttons can be held at once for a diagonal. Diagonals have the same
speed as straight movement. Start, Pause/Resume and Restart are normal accessible
HTML buttons. The fast visual arcade mechanic itself uses a canvas.

Leaving the active page or hiding the tab pauses the gameplay scene, physics and
timer, clears held actions and requires deliberate Resume. Restart creates fresh
round state. Phaser ScaleManager FIT/CENTER_BOTH preserves the 640×480 world
inside a responsive container; controls remain outside the canvas in page flow.

## Source map

- `src/main.ts` owns the single create/destroy seam. HMR waits for Phaser's
  asynchronous destroy before replacement and removes outside listeners.
- `src/game/scenes/BootScene.ts` generates tiny local textures; no art licenses or
  remote assets are required. Put future local assets in public and load in Boot.
- Menu → Game → GameOver are the native scene lifecycle. Arcade Physics exists
  only in Game, for world bounds, collectible overlap and bouncing hazards.
- `src/game/state/rules.ts` owns pure, tested scoring/time/outcome rules.
- `src/game/input/actions.ts` maps actions and tracks keys/pointers individually.
- `src/game/config.ts` owns replaceable world coordinates and sample mechanics.
- `src/styles.css` styles the page shell and controls; it does not transform canvas.
- `src/server/env.ts` owns Worker binding types. `src/server/index.ts` owns the
  read-only JSON `GET /health` and future specific validated server endpoints.

There is no sound asset or pretend mute control. Audio is disabled in create-game.
To add sound, load a small local file in Boot, enable Phaser audio, play via the
scene sound manager after a user gesture/unlock, and expose a truthful local mute
preference. Respect autoplay restrictions; clean up sounds with scene/game life.

## Persistence and future features

Only the local best score is stored in localStorage. It is optional per-browser
convenience, not shared/authoritative progress, a secure leaderboard, an account,
or a cloud save. Storage denial does not prevent play. Never store secrets there.

For shared leaderboard or cloud-save persistence, enable the Project database
capability and follow [docs/database.md](docs/database.md). Gameplay calls a
validated Worker endpoint; it never accesses D1 directly. Server-authoritative
scores need a real trust design rather than trusting browser-submitted points.

Matchmaking, leaderboard, session and cloud-save APIs are absent until requested.
Multiplayer, WebRTC and Durable Objects are outside Game v1. Do not bolt a generic
server/editor framework onto this sample.

Vitest tests pure rules/input plus real local workerd health; local browser proof
and later hosted Working/Live acceptance use the platform's existing browser
harness, without installing Playwright in this generated package.
