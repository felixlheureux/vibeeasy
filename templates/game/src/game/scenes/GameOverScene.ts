import Phaser from "phaser";
import { WORLD } from "../config";
import type { Round } from "../state/rules";
export class GameOverScene extends Phaser.Scene {
  constructor() {
    super("GameOver");
  }
  create(round: Round) {
    this.add
      .text(
        WORLD.width / 2,
        200,
        round.outcome === "won" ? "ALL STARS COLLECTED!" : "ROUND OVER",
        { fontSize: "32px", color: "#f1f5f9" },
      )
      .setOrigin(0.5);
    this.add
      .text(
        WORLD.width / 2,
        270,
        `Score: ${round.score} / 8 · Choose Restart to try again`,
        { fontSize: "18px", color: "#cbd5e1" },
      )
      .setOrigin(0.5);
  }
}
