/** Every number in the game. Checked by tests/game/balance.test.ts. */
export const RULES = {
  set: 20, weakSet: 40, crit: 60, critsPerDay: 2, fresh: 20, limitExtra: 2,
  bestWindowDays: 28, floor: 0.5, recoveryFloor: 0.3, goalExtra: 3, goalMin: 4, goalMax: 16,
  health: 0.75, winkleHealth: 0.5, recoveryHealth: 0.5, minHealth: 240, emptyHealth: 480, recoveryEvery: 4,
} as const
