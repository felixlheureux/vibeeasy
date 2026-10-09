import { RULES } from "../config";
export type Round = {
  score: number;
  remainingMs: number;
  outcome: "playing" | "won" | "lost";
};
export const newRound = (): Round => ({
  score: 0,
  remainingMs: RULES.durationMs,
  outcome: "playing",
});
export function collect(round: Round): Round {
  if (round.outcome !== "playing") return round;
  const score = round.score + 1;
  return {
    ...round,
    score,
    outcome: score >= RULES.target ? "won" : "playing",
  };
}
export function tick(round: Round, delta: number): Round {
  if (round.outcome !== "playing") return round;
  const remainingMs = Math.max(0, round.remainingMs - Math.max(0, delta));
  return {
    ...round,
    remainingMs,
    outcome: remainingMs === 0 ? "lost" : "playing",
  };
}
export const hitHazard = (round: Round): Round =>
  round.outcome === "playing" ? { ...round, outcome: "lost" } : round;
