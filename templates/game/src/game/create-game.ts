import Phaser from "phaser";
import { RULES, WORLD } from "./config";
import { Actions, bindActions } from "./input/actions";
import { BootScene } from "./scenes/BootScene";
import { GameOverScene } from "./scenes/GameOverScene";
import { GameScene } from "./scenes/GameScene";
import { MenuScene } from "./scenes/MenuScene";
import { readBest, saveBest } from "./state/local-best";
import type { Round } from "./state/rules";

function element<T extends HTMLElement>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing game shell: ${selector}`);
  return found;
}
export function createGame() {
  const parent = element("#game");
  const status = element("#status");
  const score = element("#score");
  const best = element("#best");
  const start = element<HTMLButtonElement>("#start");
  const pause = element<HTMLButtonElement>("#pause");
  const restart = element<HTMLButtonElement>("#restart");
  const listeners = new AbortController();
  const actions = new Actions();
  let phase: "loading" | "menu" | "playing" | "paused" | "over" = "loading";
  function setPhase(next: typeof phase, message: string) {
    phase = next;
    actions.clear();
    status.textContent = message;
    start.disabled = next !== "menu";
    restart.disabled = next === "menu" || next === "loading";
    pause.disabled = next !== "playing" && next !== "paused";
    pause.textContent = next === "paused" ? "Resume" : "Pause";
  }
  function showRound(round: Round) {
    score.textContent = `Stars: ${round.score} / ${RULES.target} · Time: ${Math.ceil(round.remainingMs / 1000)}s`;
  }
  best.textContent = `Local best: ${readBest()}`;
  const gameplay = new GameScene(actions, showRound, (round) => {
    best.textContent = `Local best: ${saveBest(round.score)}`;
    setPhase(
      "over",
      round.outcome === "won"
        ? "You won! All stars collected."
        : "Round over. Choose Restart to try again.",
    );
  });
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#17243b",
    width: WORLD.width,
    height: WORLD.height,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    // No remote or fake audio. Add local assets in Boot and sound after a gesture.
    audio: { noAudio: true },
    scene: [
      new BootScene(),
      new MenuScene(() => setPhase("menu", "Ready. Choose Start to play.")),
      gameplay,
      new GameOverScene(),
    ],
  });
  const begin = () => {
    if (document.hidden || phase === "loading") return;
    for (const key of ["Menu", "Game", "GameOver"]) game.scene.stop(key);
    setPhase("playing", "Collect the gold stars. Dodge the pink sentries.");
    game.scene.start("Game");
  };
  const pausePlay = () => {
    if (phase !== "playing") return;
    gameplay.stopMovement();
    game.scene.pause("Game");
    setPhase("paused", "Paused. Choose Resume when you are ready.");
  };
  start.addEventListener("click", begin, { signal: listeners.signal });
  restart.addEventListener("click", begin, { signal: listeners.signal });
  pause.addEventListener(
    "click",
    () => {
      if (phase === "paused" && !document.hidden) {
        gameplay.stopMovement();
        game.scene.resume("Game");
        setPhase("playing", "Collect the gold stars. Dodge the pink sentries.");
      } else pausePlay();
    },
    { signal: listeners.signal },
  );
  window.addEventListener("blur", pausePlay, { signal: listeners.signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) pausePlay();
    },
    { signal: listeners.signal },
  );
  bindActions(
    actions,
    element("#controls"),
    () => phase === "playing",
    listeners.signal,
  );
  return {
    destroy(): Promise<void> {
      listeners.abort();
      actions.clear();
      // Phaser schedules destruction on its next frame. Resolve after that
      // synchronous frame finishes removing renderer/canvas/global input.
      const destroyed = new Promise<void>((resolve) =>
        game.events.once(Phaser.Core.Events.DESTROY, () =>
          queueMicrotask(resolve),
        ),
      );
      game.destroy(true, false);
      return destroyed;
    },
  };
}
