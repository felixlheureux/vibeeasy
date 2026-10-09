import { RULES } from "../config";

const KEY = "game-local-best-v1";
export function readBest(): number {
  try {
    const value = Number(localStorage.getItem(KEY));
    return Number.isInteger(value) && value >= 0 && value <= RULES.target
      ? value
      : 0;
  } catch {
    return 0;
  }
}
export function saveBest(score: number): number {
  const best = Math.max(readBest(), score);
  try {
    localStorage.setItem(KEY, String(best));
  } catch {
    /* Browser storage is optional. */
  }
  return best;
}
