/** Every number in the game. Checked by tests/game/balance.test.ts. */
export const RULES = {
  set: 20, weakSet: 40, crit: 60, critsPerDay: 2, fresh: 20, limitExtra: 2,
  bestWindowDays: 28, floor: 0.5, recoveryFloor: 0.3, goalExtra: 3, goalMin: 4, goalMax: 16,
  health: 0.75, winkleHealth: 0.5, recoveryHealth: 0.5, minHealth: 240, emptyHealth: 480, emptySetLimit: 20, recoveryEvery: 4,
  // the most a boss can lose before his week begins, as a share of his health
  headStart: 0.25,
  // gym buddies, as a share of a usual workout
  buddyHealth: 0.75, emptyBuddyHealth: 180,
  // when each boss appears
  newWeeks: 3, winkleShare: 0.6, dodgerShare: 0.2, dodgerDays: 10, benchulaRatio: 1.5,
  ghostTimes: 4, ghostQuietDays: 21, ghostLookbackDays: 63, plateauTimes: 4, plateauDays: 42, coreGoal: 4, exerciseGoal: 3, plateauExtraReps: 3,
} as const
