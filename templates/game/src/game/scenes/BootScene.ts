import Phaser from "phaser";
export class BootScene extends Phaser.Scene {
  constructor() {
    super("Boot");
  }
  create() {
    const graphics = this.make.graphics({ x: 0, y: 0 });
    for (const [key, color, radius] of [
      ["player", 0x7dd3fc, 14],
      ["coin", 0xfde047, 10],
      ["hazard", 0xfb7185, 18],
    ] as const) {
      graphics.clear().fillStyle(color).fillCircle(20, 20, radius);
      graphics.generateTexture(key, 40, 40);
    }
    graphics.destroy();
    this.scene.start("Menu");
  }
}
