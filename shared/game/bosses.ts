import { abandoned, type Habits, habitsBefore, stuck } from './habits'
import { RULES } from './rules'
import type { BossId, FightSetup, GameWorkout, MuscleGroup, WeakSpot } from './types'

export interface BossContext {
  workouts: GameWorkout[]; weekStart: string; timeZone: string; excluded: MuscleGroup[]
  previousBossId: BossId | null; skip: BossId[]; seedKey: string
  /** For a boss who comes before his week: the day it is now, and `arrived` as in his setup. */
  today?: string; arrived?: string
}
type Plan = Pick<FightSetup, 'weak' | 'goal' | 'facts'> & { health?: number }

export const BOSS_NAMES: Record<BossId, string> = {
  gymtimidator: 'The Gymtimidator', winkle: 'Skip Van Winkle', dodger: 'The Leg Day Dodger', benchula: 'Count Benchula',
  ghost: 'The Ghost', plateaupus: 'The Plateaupus', snowman: 'The Abdominal Snowman', past: 'Past You',
}
export const bossName = ({ bossId, weak }: Pick<FightSetup, 'bossId' | 'weak'>) =>
  bossId === 'ghost' && weak?.type === 'exercise' ? `${BOSS_NAMES.ghost} of ${weak.title}` : BOSS_NAMES[bossId]

/** 32-bit FNV-1a. */
export function hashSeed(text: string): number {
  let h = 0x811C9DC5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return h >>> 0
}

const muscleGoal = (h: Habits, group: MuscleGroup) =>
  ({ type: 'sets' as const, need: Math.min(RULES.goalMax, Math.max(RULES.goalMin, Math.round(h.usualWeeklySets(group)) + RULES.goalExtra)) })
const spot = (e: { templateId: string; title: string }): WeakSpot => ({ type: 'exercise', templateId: e.templateId, title: e.title })

/** Each boss's fight. */
const PLANS = {
  gymtimidator: h => ({ weak: null, goal: null, facts: { workouts: h.workoutCount }, health: h.workoutCount ? 2 * h.usualSets * RULES.set : RULES.emptyHealth }),
  winkle: h => ({
    weak: null, goal: { type: 'workouts', need: Math.max(1, Math.round(h.usualDays) - 1) },
    facts: { workouts14: h.trainingDays(14), usual14: Math.round(2 * h.usualDays) }, health: RULES.winkleHealth * h.usualDamage(null, setLimit(h)),
  }),
  dodger: h => ({
    weak: { type: 'group', group: 'legs' }, goal: muscleGoal(h, 'legs'),
    facts: { daysSinceLegs: h.daysSince('legs'), legSets: h.setCount(28, 'legs'), totalSets: h.setCount(28) },
  }),
  benchula: h => ({ weak: { type: 'group', group: 'back' }, goal: muscleGoal(h, 'back'), facts: { chestSets: h.setCount(28, 'chest'), backSets: h.setCount(28, 'back') } }),
  ghost: (h, c) => {
    const e = abandoned(h, c.excluded)[0]!
    return { weak: spot(e), goal: { type: 'sets', need: RULES.exerciseGoal }, facts: { exercise: e.title, daysSince: e.daysSince, timesBefore: e.times } }
  },
  plateaupus: (h, c) => {
    const e = stuck(h, c.excluded)[0]!
    return {
      weak: spot(e), goal: { type: 'lighterSets', need: RULES.exerciseGoal, minReps: e.usualReps + RULES.plateauExtraReps, belowKg: e.usualKg },
      facts: { exercise: e.title, bestKg: e.bestKg, bestReps: e.bestReps, sessions: e.times },
    }
  },
  snowman: h => ({ weak: { type: 'group', group: 'core' }, goal: { type: 'sets', need: RULES.coreGoal }, facts: { daysSinceCore: h.daysSince('core') } }),
  past: h => ({
    weak: null, goal: { type: 'workouts', need: Math.max(1, Math.round(h.usualDays)) },
    facts: { usualWorkouts: Math.round(h.usualDays), usualSets: Math.round(h.usualSets) },
  }),
} satisfies Record<BossId, (h: Habits, c: BossContext) => Plan>

/** Bosses 2 to 7, in the order they are tried. */
const TRIGGERS: [BossId, (h: Habits, c: BossContext) => boolean][] = [
  ['winkle', h => h.trainingDays(14) < RULES.winkleShare * 2 * h.usualDays],
  ['dodger', (h, c) => !c.excluded.includes('legs')
    && (h.setCount(28, 'legs') < RULES.dodgerShare * h.setCount(28) || (h.daysSince('legs') ?? Infinity) > RULES.dodgerDays)],
  ['benchula', (h, c) => !c.excluded.includes('back') && h.setCount(28, 'chest') > 0 && h.setCount(28, 'chest') >= RULES.benchulaRatio * h.setCount(28, 'back')],
  ['ghost', (h, c) => abandoned(h, c.excluded).length > 0],
  ['plateaupus', (h, c) => stuck(h, c.excluded).length > 0],
  ['snowman', (h, c) => !c.excluded.includes('core') && h.setCount(28, 'core') === 0],
]

const setLimit = (h: Habits) => (h.workoutCount ? Math.round(h.usualSets) + RULES.limitExtra : RULES.emptySetLimit)

function chooseBoss(h: Habits, c: BossContext): BossId {
  if (h.activeWeeks < RULES.newWeeks) return 'gymtimidator'
  return TRIGGERS.find(([id, appears]) => id !== c.previousBossId && !c.skip.includes(id) && appears(h, c))?.[0] ?? 'past'
}

function build(bossId: BossId, h: Habits, c: BossContext): FightSetup {
  const { health, ...plan }: Plan = PLANS[bossId](h, c)
  const limit = setLimit(h)
  return {
    bossId, weekStart: c.weekStart, timeZone: c.timeZone, ...plan, setLimit: limit,
    health: Math.max(RULES.minHealth, Math.round(health ?? RULES.health * h.usualDamage(plan.weak, limit))),
    seed: hashSeed(`${c.seedKey}${c.weekStart}${bossId}`), ...(c.arrived && { arrived: c.arrived }),
  }
}

const read = (c: BossContext) => habitsBefore(c.workouts, c.weekStart, c.timeZone, c.today)

/** The fight for the week starting at `weekStart`, from the lifter's habits before it. */
export function createFight(c: BossContext): FightSetup {
  const h = read(c)
  return build(chooseBoss(h, c), h, c)
}

/** Past You has no one behind him, and the Gymtimidator is for lifters we know too little about. */
export const canSwap = (c: BossContext, current: BossId) =>
  current !== 'gymtimidator' && current !== 'past' && createFight({ ...c, skip: [...c.skip, current] }).bossId !== current
