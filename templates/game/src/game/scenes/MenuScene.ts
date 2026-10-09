import Phaser from "phaser";
import { WORLD } from "../config";
export class MenuScene extends Phaser.Scene {
  constructor(private show: () => void) {
    super("Menu");
  }
  create() {
    this.add
      .text(WORLD.width / 2, 185, "STAR RUN", {
        fontSize: "44px",
        color: "#7dd3fc",
      })
      .setOrigin(0.5);
    this.add
      .text(
        WORLD.width / 2,
        250,
        "Collect 8 gold stars. Dodge the pink sentries.",
        { fontSize: "18px", color: "#f1f5f9" },
      )
      .setOrigin(0.5);
    this.add
      .text(WORLD.width / 2, 290, "Choose Start below to play.", {
        fontSize: "18px",
        color: "#cbd5e1",
      })
      .setOrigin(0.5);
    this.show();
  }
}
