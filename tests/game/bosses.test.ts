import { describe, expect, it } from 'vitest'
import { type BossContext, bossName, canSwap, createFight } from '../../shared/game/bosses'
import { addDays } from '../../shared/game/calendar'
import type { GameExercise, GameWorkout, MuscleGroup } from '../../shared/game/types'
import { ex, workout } from '../helpers'

const WEEK = '2026-12-21'
const ago = (days: number) => addDays(WEEK, -days)
const ctx = (workouts: GameWorkout[], over: Partial<BossContext> = {}): BossContext =>
  ({ workouts, weekStart: WEEK, timeZone: 'Europe/Madrid', excluded: [], previousBossId: null, skip: [], seedKey: 'lifter-1', ...over })
const boss = (workouts: GameWorkout[], over?: Partial<BossContext>) => createFight(ctx(workouts, over)).bossId

type Mix = Partial<Record<MuscleGroup, number>>
const TITLES: Record<MuscleGroup, string> = { legs: 'Squat', back: 'Row', chest: 'Bench Press', shoulders: 'Overhead Press', arms: 'Curl', core: 'Crunch', other: 'Carry' }
/** Sets per muscle, with weights that rise by 1 kg a session unless `steady`. */
const sets = (mix: Mix, step: number) => (Object.entries(mix) as [MuscleGroup, number][]).filter(([, n]) => n > 0).map(([group, n]) => ex(TITLES[group], group, n, { kg: 50 + step }))
const BALANCED: Mix = { legs: 5, chest: 4, back: 5, core: 2, arms: 2 }

interface Options { weeks?: number; days?: number[]; mix?: (daysAgo: number) => Mix; steady?: boolean; extra?: (daysAgo: number) => GameExercise[]; keep?: (daysAgo: number) => boolean }
/** A lifter's history: `days` are weekdays from Monday = 0. */
function train({ weeks = 8, days = [0, 1, 3, 4], mix = () => BALANCED, steady = false, extra = () => [], keep = () => true }: Options = {}) {
  const list: GameWorkout[] = []
  for (let w = weeks; w >= 1; w--) for (const d of days) {
    const daysAgo = w * 7 - d
    if (keep(daysAgo)) list.push(workout(`${ago(daysAgo)}T18:00`, [...sets(mix(daysAgo), steady ? 0 : list.length), ...extra(daysAgo)]))
  }
  return list
}
/** Extra workouts of one exercise on chosen days. */
const on = (days: number[], title: string, group: MuscleGroup, kg: (i: number) => number) => days.map((d, i) => workout(`${ago(d)}T07:00`, [ex(title, group, 1, { kg: kg(i) })]))

describe('Past You', () => {
  it('appears when nothing else matches', () => {
    // 72 sets, 2 rest bonuses, 2 critical hits on each of 4 days: 1440 + 40 + 480
    expect(createFight(ctx(train()))).toMatchObject({
      bossId: 'past', weekStart: WEEK, timeZone: 'Europe/Madrid', weak: null, goal: { type: 'workouts', need: 4 },
      health: 1470, setLimit: 20, facts: { usualWorkouts: 4, usualSets: 18 },
    })
  })
})

describe('The Gymtimidator', () => {
  it('appears with fewer than 3 weeks of workouts, with two workouts of health', () => {
    expect(createFight(ctx(train({ weeks: 2 })))).toMatchObject({ bossId: 'gymtimidator', weak: null, goal: null, health: 720, facts: { workouts: 8 } })
    expect(boss(train({ weeks: 3 }))).not.toBe('gymtimidator')
  })
  it('greets a lifter with no workouts at all', () => {
    expect(createFight(ctx([]))).toMatchObject({ bossId: 'gymtimidator', weak: null, goal: null, health: 480, facts: { workouts: 0 } })
  })
})

describe('Skip Van Winkle', () => {
  const five = { days: [0, 1, 2, 3, 4] }
  it('appears below 60% of the usual workouts in 14 days', () => {
    const recent = (n: number) => train({ ...five, keep: d => d > 14 || (n === 6 ? [14, 13, 12, 7, 6, 5] : [14, 13, 12, 7, 6]).includes(d) })
    expect(boss(recent(6))).not.toBe('winkle')
    // median week: 90 sets, 1 rest bonus, 2 critical hits on 5 days = 2420, of which half
    expect(createFight(ctx(recent(5)))).toMatchObject({ bossId: 'winkle', weak: null, goal: { type: 'workouts', need: 4 }, health: 1210, facts: { workouts14: 5, usual14: 10 } })
  })
})

describe('a break from training', () => {
  it('asks a once-a-week lifter for one workout, not none', () => {
    expect(createFight(ctx(train({ days: [0], keep: d => d > 14 })))).toMatchObject({ bossId: 'winkle', goal: { type: 'workouts', need: 1 }, facts: { workouts14: 0, usual14: 2 } })
  })
  it('does not count empty weeks as usual weeks', () => {
    // off for 3 of the last 6 weeks: health still comes from the weeks with training
    const gap = train({ keep: d => d <= 7 || d > 28 })
    expect(createFight(ctx(gap, { previousBossId: 'winkle' }))).toMatchObject({ bossId: 'past', health: 1470 })
  })
})

describe('The Leg Day Dodger', () => {
  it('has the health and goal of the design for a constant lifter', () => {
    const history = train({ weeks: 6, steady: true, mix: d => (d % 7 === 0 || d % 7 === 4 ? { legs: 5, chest: 6, back: 5, core: 2 } : { chest: 8, back: 8, arms: 2 }) })
    expect(createFight(ctx(history))).toMatchObject({
      bossId: 'dodger', health: 1260, setLimit: 20, weak: { type: 'group', group: 'legs' }, goal: { type: 'sets', need: 13 },
      facts: { daysSinceLegs: 4, legSets: 40, totalSets: 288 },
    })
  })
  it('appears below 20% leg sets', () => {
    const mix = (short: number) => (d: number): Mix => ({ legs: d === short ? 3 : 4, chest: 4, back: 6, core: 3, arms: d === short ? 4 : 3 })
    expect(boss(train({ mix: mix(0) }))).toBe('past')
    expect(boss(train({ mix: mix(14) }))).toBe('dodger')
  })
  it('appears after 10 days without legs', () => {
    const until = (last: number) => train({ mix: d => (d >= last ? { ...BALANCED, legs: 9 } : { ...BALANCED, legs: 0 }) })
    expect(boss(until(10))).toBe('past')
    expect(createFight(ctx(until(11)))).toMatchObject({ bossId: 'dodger', facts: { daysSinceLegs: 11 } })
  })
  it('does not mind a lot of cardio', () => {
    const run = () => [ex('Run', 'other', 3, { kg: null, reps: null, seconds: 600, kind: 'cardio' })]
    expect(boss(train({ mix: () => ({ legs: 4, chest: 4, back: 6, core: 3, arms: 3 }), extra: run }))).toBe('past')
  })
  it('knows when legs were never logged', () => {
    expect(createFight(ctx(train({ mix: () => ({ ...BALANCED, legs: 0 }) })))).toMatchObject({ bossId: 'dodger', goal: { need: 4 }, facts: { daysSinceLegs: null, legSets: 0 } })
  })
})

describe('Count Benchula', () => {
  it('appears at 1.5 chest sets per back set, and never asks for more than 16 sets', () => {
    const mix = (short: number) => (d: number): Mix => ({ legs: 6, chest: d === short ? 5 : 6, back: 4, core: 2 })
    expect(boss(train({ mix: mix(14) }))).toBe('past')
    expect(createFight(ctx(train({ mix: mix(0) })))).toMatchObject({
      bossId: 'benchula', weak: { type: 'group', group: 'back' }, goal: { type: 'sets', need: 16 }, facts: { chestSets: 96, backSets: 64 },
    })
  })
})

describe('The Ghost', () => {
  const deadlift = (...days: number[]) => [...train(), ...on(days, 'Deadlift', 'back', i => 100 + i)]
  it('appears for an exercise done 4 times before, and not in the last 21 days', () => {
    expect(createFight(ctx(deadlift(40, 35, 30, 22)))).toMatchObject({
      bossId: 'ghost', weak: { type: 'exercise', templateId: 'deadlift', title: 'Deadlift' }, goal: { type: 'sets', need: 3 },
      facts: { exercise: 'Deadlift', daysSince: 22, timesBefore: 4 },
    })
    expect(boss(deadlift(40, 35, 30, 21))).toBe('past')
    expect(boss(deadlift(40, 35, 30))).toBe('past')
    expect(boss(deadlift(84, 35, 30, 22))).toBe('ghost')
    expect(boss(deadlift(85, 35, 30, 22))).toBe('past')
  })
  it('never haunts anyone over cardio', () => {
    const run = [40, 35, 30, 22].map(d => workout(`${ago(d)}T07:00`, [ex('Run', 'other', 3, { kg: null, reps: null, seconds: 600, kind: 'cardio' })]))
    expect(boss([...train(), ...run])).toBe('past')
  })
  it('is named after the exercise', () => {
    expect(bossName(createFight(ctx(deadlift(40, 35, 30, 22))))).toBe('The Ghost of Deadlift')
    expect(bossName(createFight(ctx([])))).toBe('The Gymtimidator')
  })
})

describe('The Plateaupus', () => {
  const incline = (days: number[], ...kg: number[]) => [...train(), ...on(days, 'Incline Press', 'chest', i => kg[i]!)]
  it('appears for a weighted exercise done 4 times in 42 days with no new best', () => {
    expect(createFight(ctx(incline([42, 30, 20, 9], 62.5, 60, 60, 60)))).toMatchObject({
      bossId: 'plateaupus', weak: { type: 'exercise', templateId: 'incline-press' }, goal: { type: 'lighterSets', need: 3, minReps: 11, belowKg: 60 },
      facts: { exercise: 'Incline Press', bestKg: 62.5, bestReps: 8, sessions: 4 },
    })
    expect(boss(incline([42, 30, 20, 9], 60, 60, 60, 62.5))).toBe('past')
    expect(boss(incline([30, 20, 9], 62.5, 60, 60))).toBe('past')
    expect(boss(incline([43, 30, 20, 9], 62.5, 60, 60, 60))).toBe('past')
  })
})

describe('The Abdominal Snowman', () => {
  it('appears after 28 days without core sets', () => {
    // a different core exercise each time, or the abandoned one would come back as a Ghost first
    const until = (last: number) => train({ days: [0, 1, 3, 4, 6], mix: () => ({ ...BALANCED, core: 0 }), extra: d => (d >= last ? [ex(`Core ${d}`, 'core', 2)] : []) })
    expect(boss(until(28))).toBe('past')
    expect(createFight(ctx(until(29)))).toMatchObject({ bossId: 'snowman', weak: { type: 'group', group: 'core' }, goal: { type: 'sets', need: 4 }, facts: { daysSinceCore: 29 } })
  })
})

describe('variety, swaps and injuries', () => {
  const noLegs = train({ mix: () => ({ ...BALANCED, legs: 0 }) })

  it('passes over last week’s boss, except the two that need no weakness', () => {
    expect(boss(noLegs)).toBe('dodger')
    expect(boss(noLegs, { previousBossId: 'dodger' })).toBe('past')
    expect(boss(noLegs, { skip: ['dodger'] })).toBe('past')
    expect(boss(train(), { previousBossId: 'past' })).toBe('past')
    expect(boss([], { previousBossId: 'gymtimidator' })).toBe('gymtimidator')
  })
  it('allows a swap only when another boss would come', () => {
    expect(canSwap(ctx(noLegs), 'dodger')).toBe(true)
    expect(canSwap(ctx(train()), 'past')).toBe(false)
    expect(canSwap(ctx([]), 'gymtimidator')).toBe(false)
  })
  it('never fights over a muscle that is left out', () => {
    expect(boss(noLegs, { excluded: ['legs'] })).toBe('past')
    const lunges = (days: number[], kg: number[]) => [...train(), ...on(days, 'Lunge', 'legs', i => kg[i]!)]
    const ghost = lunges([40, 35, 30, 22], [50, 51, 52, 53])
    const stuck = lunges([40, 30, 20, 9], [50, 50, 50, 50])
    expect([boss(ghost), boss(stuck)]).toEqual(['ghost', 'plateaupus'])
    expect([boss(ghost, { excluded: ['legs'] }), boss(stuck, { excluded: ['legs'] })]).toEqual(['past', 'past'])
  })
  it('leaves out back and core the same way', () => {
    const chesty = train({ mix: () => ({ legs: 6, chest: 6, back: 2, core: 2, arms: 2 }) })
    const noCore = train({ mix: () => ({ ...BALANCED, core: 0 }) })
    expect([boss(chesty), boss(noCore)]).toEqual(['benchula', 'snowman'])
    expect([boss(chesty, { excluded: ['back'] }), boss(noCore, { excluded: ['core'] })]).toEqual(['past', 'past'])
  })
  it('still gives a boss with every muscle left out', () => {
    const excluded: MuscleGroup[] = ['legs', 'back', 'chest', 'shoulders', 'arms', 'core', 'other']
    expect(boss(noLegs, { excluded })).toBe('past')
    expect(boss([], { excluded })).toBe('gymtimidator')
  })
})

describe('a fight setup', () => {
  it('ignores workouts from the week itself', () => {
    const history = train({ mix: () => ({ ...BALANCED, legs: 0 }) })
    expect(createFight(ctx([...history, workout(`${WEEK}T06:00`, [ex('Squat', 'legs', 30, { kg: 200 })])]))).toEqual(createFight(ctx(history)))
  })
  it('counts sets per day, so split sessions do not shrink the limit', () => {
    const split = train().flatMap(w => [w, { ...w, id: `${w.id}b`, startedAt: w.startedAt.replace(/T\d\d/, 'T09') }])
    expect(createFight(ctx(split))).toMatchObject({ setLimit: 38, goal: { need: 4 } })
  })
  it('keeps health above a floor for very short workouts', () => {
    expect(createFight(ctx(train({ days: [0], mix: () => ({ legs: 1, back: 1, core: 1 }) }))).health).toBe(240)
  })
  it('is seeded by lifter, week and boss', () => {
    const seed = (over?: Partial<BossContext>) => createFight(ctx(noSeedChange, over)).seed
    const noSeedChange = train()
    expect(seed()).toBe(seed())
    expect(new Set([seed(), seed({ seedKey: 'lifter-2' }), seed({ weekStart: addDays(WEEK, 7) }), createFight(ctx([])).seed]).size).toBe(4)
  })
})

describe('a boss who comes early', () => {
  const NEXT = '2026-12-28'
  /** Beaten on Thursday 24 December, in a week like the others. */
  const early = { weekStart: NEXT, today: '2026-12-24', arrived: '2026-12-24T17:00:00.000Z' }
  const thisWeek = [21, 22, 24].map((d, i) => workout(`2026-12-${d}T18:00`, sets(BALANCED, 40 + i)))

  it('knows the days up to now, and does not take half a week for a usual one', () => {
    const usual = createFight(ctx(train(), {}))
    const next = createFight(ctx([...train(), ...thisWeek], early))
    expect(next).toMatchObject({ bossId: 'past', weekStart: NEXT, arrived: early.arrived, goal: usual.goal, setLimit: usual.setLimit, health: usual.health })
  })
  it('counts days from the day he came', () => {
    const noLegs = train({ mix: d => (d < 9 ? { ...BALANCED, legs: 0 } : BALANCED) })
    const upper = [21, 22, 24].map((d, i) => workout(`2026-12-${d}T18:00`, sets({ ...BALANCED, legs: 0 }, 40 + i)))
    const { bossId, facts } = createFight(ctx([...noLegs, ...upper], early))
    expect(bossId).toBe('dodger')
    // last legs on Friday 11 December
    expect(facts.daysSinceLegs).toBe(13)
  })
  it('sees the workout that beat the last boss', () => {
    const noLegs = train({ mix: d => (d < 20 ? { ...BALANCED, legs: 0 } : { ...BALANCED, legs: 9 }) })
    const legDay = workout('2026-12-24T18:00', sets({ legs: 12 }, 60))
    expect(boss(noLegs)).toBe('dodger')
    expect(createFight(ctx([...noLegs, legDay], early)).facts.daysSinceLegs ?? 0).toBe(0)
  })
  it('is never the one who was just beaten', () => {
    const noLegs = train({ mix: () => ({ ...BALANCED, legs: 0 }) })
    expect(boss([...noLegs, ...thisWeek], early)).toBe('dodger')
    expect(boss([...noLegs, ...thisWeek], { ...early, previousBossId: 'dodger' })).not.toBe('dodger')
  })
  it('has a sensible size for someone whose first workouts were this week', () => {
    expect(createFight(ctx(thisWeek, early))).toMatchObject({ bossId: 'gymtimidator', health: 720, setLimit: 20, facts: { workouts: 3 } })
  })
  it('is an ordinary boss when his week has begun', () => {
    const { arrived, ...rest } = createFight(ctx(train(), { today: '2026-12-23', arrived: early.arrived }))
    expect(arrived).toBe(early.arrived)
    expect(rest).toEqual(createFight(ctx(train())))
  })
})
