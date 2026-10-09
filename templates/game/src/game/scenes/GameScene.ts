import Phaser from "phaser";
import { COINS, RULES, WORLD } from "../config";
import type { Actions } from "../input/actions";
import { collect, hitHazard, newRound, type Round, tick } from "../state/rules";
export class GameScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Image;
  private round = newRound();
  private finished = false;
  constructor(
    private actions: Actions,
    private show: (round: Round) => void,
    private finish: (round: Round) => void,
  ) {
    super({
      key: "Game",
      physics: { default: "arcade", arcade: { gravity: { x: 0, y: 0 } } },
    });
  }
  create() {
    this.round = newRound();
    this.finished = false;
    this.actions.clear();
    this.physics.world.setBounds(0, 0, WORLD.width, WORLD.height);
    this.player = this.physics.add
      .image(320, 240, "player")
      .setCircle(14, 6, 6)
      .setCollideWorldBounds(true);
    const coins = this.physics.add.staticGroup();
    for (const [x, y] of COINS) {
      const coin = coins.create(x, y, "coin") as Phaser.Physics.Arcade.Image;
      coin.setCircle(10, 10, 10);
    }
    const hazards = this.physics.add.group();
    for (const [x, y, vx, vy] of [
      [210, 140, 105, 65],
      [430, 340, -95, -75],
    ]) {
      const hazard = hazards.create(
        x,
        y,
        "hazard",
      ) as Phaser.Physics.Arcade.Image;
      hazard
        .setCircle(18, 2, 2)
        .setVelocity(vx, vy)
        .setBounce(1)
        .setCollideWorldBounds(true);
    }
    this.physics.add.overlap(this.player, coins, (_, coin) => {
      (coin as Phaser.Physics.Arcade.Image).disableBody(true, true);
      this.round = collect(this.round);
      this.settle();
    });
    this.physics.add.overlap(this.player, hazards, () => {
      this.round = hitHazard(this.round);
      this.settle();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.actions.clear());
    this.show(this.round);
  }
  stopMovement() {
    this.actions.clear();
    this.player.setVelocity(0, 0);
  }
  update(_time: number, delta: number) {
    const { x, y } = this.actions.vector();
    this.player.setVelocity(x * RULES.speed, y * RULES.speed);
    this.round = tick(this.round, delta);
    this.settle();
  }
  private settle() {
    if (this.finished) return;
    this.show(this.round);
    if (this.round.outcome !== "playing") {
      this.finished = true;
      this.physics.world.pause();
      this.finish(this.round);
      this.scene.start("GameOver", this.round);
    }
  }
}
