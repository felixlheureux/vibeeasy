export type Direction = "up" | "down" | "left" | "right";
export const KEY_ACTIONS: Readonly<Record<string, Direction>> = {
  ArrowUp: "up",
  KeyW: "up",
  ArrowDown: "down",
  KeyS: "down",
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
};
// Sources (keys/pointer IDs) matter: releasing one finger must not release another.
export class Actions {
  private held = new Map<string, Direction>();
  press(source: string, direction: Direction) {
    this.held.set(source, direction);
  }
  release(source: string) {
    this.held.delete(source);
  }
  clear() {
    this.held.clear();
  }
  vector() {
    const directions = new Set(this.held.values());
    const x = Number(directions.has("right")) - Number(directions.has("left"));
    const y = Number(directions.has("down")) - Number(directions.has("up"));
    const length = Math.hypot(x, y) || 1;
    return { x: x / length, y: y / length };
  }
}
export function bindActions(
  actions: Actions,
  controls: HTMLElement,
  isPlaying: () => boolean,
  signal: AbortSignal,
) {
  window.addEventListener(
    "keydown",
    (event) => {
      const direction = KEY_ACTIONS[event.code];
      if (
        !direction ||
        !isPlaying() ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      )
        return;
      event.preventDefault();
      actions.press(event.code, direction);
    },
    { signal },
  );
  window.addEventListener("keyup", (event) => actions.release(event.code), {
    signal,
  });
  for (const button of controls.querySelectorAll<HTMLButtonElement>(
    "[data-direction]",
  )) {
    const direction = button.dataset.direction as Direction;
    button.addEventListener(
      "pointerdown",
      (event) => {
        if (!isPlaying()) return;
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        actions.press(`pointer:${event.pointerId}`, direction);
      },
      { signal },
    );
    const release = (event: PointerEvent) =>
      actions.release(`pointer:${event.pointerId}`);
    button.addEventListener("pointerup", release, { signal });
    button.addEventListener("pointercancel", release, { signal });
    button.addEventListener("lostpointercapture", release, { signal });
  }
}
