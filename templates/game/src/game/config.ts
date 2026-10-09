// Sample mechanics, not platform/runtime quotas. Re-theme freely.
export const WORLD = { width: 640, height: 480 };
export const RULES = { durationMs: 30_000, target: 8, speed: 220 };
export const COINS = [
  [80, 80],
  [320, 80],
  [560, 80],
  [80, 240],
  [560, 240],
  [80, 400],
  [320, 400],
  [560, 400],
] as const;
