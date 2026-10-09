import { describe, expect, it } from "vitest";
import { Actions, KEY_ACTIONS } from "../../src/game/input/actions";
import { collect, hitHazard, newRound, tick } from "../../src/game/state/rules";

describe("round rules", () => {
  it("wins only on the eighth star and keeps terminal results stable", () => {
    let round = newRound();
    for (let n = 0; n < 7; n++) round = collect(round);
    expect(round.outcome).toBe("playing");
    round = collect(round);
    expect(round).toMatchObject({ score: 8, outcome: "won" });
    expect(collect(round)).toBe(round);
    expect(hitHazard(round)).toBe(round);
    expect(tick(round, 60_000)).toBe(round);
  });
  it("loses on collision or elapsed time and starts a fresh round", () => {
    expect(hitHazard(collect(newRound()))).toMatchObject({
      outcome: "lost",
      score: 1,
    });
    expect(tick(newRound(), 29_999).outcome).toBe("playing");
    expect(tick(newRound(), 30_001)).toMatchObject({
      outcome: "lost",
      remainingMs: 0,
    });
    expect(tick(newRound(), -1)).toEqual(newRound());
    expect(newRound()).toEqual({
      score: 0,
      remainingMs: 30_000,
      outcome: "playing",
    });
  });
});
describe("action input", () => {
  it("maps arrows and WASD to the same actions", () => {
    for (const [arrow, wasd] of [
      ["ArrowUp", "KeyW"],
      ["ArrowDown", "KeyS"],
      ["ArrowLeft", "KeyA"],
      ["ArrowRight", "KeyD"],
    ]) {
      expect(KEY_ACTIONS[arrow]).toBe(KEY_ACTIONS[wasd]);
    }
  });
  it("supports simultaneous touch and keyboard sources without faster diagonals", () => {
    const input = new Actions();
    input.press("finger:1", "up");
    input.press("finger:2", "right");
    expect(Math.hypot(input.vector().x, input.vector().y)).toBeCloseTo(1);
    input.press("KeyW", "up");
    input.release("finger:1");
    expect(input.vector().y).toBeLessThan(0);
    input.release("KeyW");
    expect(input.vector()).toEqual({ x: 1, y: 0 });
    input.clear();
    expect(input.vector()).toEqual({ x: 0, y: 0 });
  });
  it("cancels opposing directions", () => {
    const input = new Actions();
    input.press("a", "left");
    input.press("b", "right");
    expect(input.vector()).toEqual({ x: 0, y: 0 });
  });
});
