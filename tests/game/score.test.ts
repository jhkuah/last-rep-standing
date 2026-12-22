import { describe, expect, it } from 'vitest'
import { estimatedMax, rawDamage, scoreWeek } from '../../shared/game/score'
import type { FightSetup, GameExercise, GameWorkout } from '../../shared/game/types'
import { at, ex, workout } from '../helpers'

const WEEK = '2026-12-21'
const TZ = 'Europe/Madrid'
const legs: FightSetup = {
  bossId: 'dodger', weekStart: WEEK, timeZone: TZ, weak: { type: 'group', group: 'legs' }, goal: { type: 'sets', need: 13 },
  health: 1410, setLimit: 20, seed: 1, facts: {},
}
const open: FightSetup = { ...legs, bossId: 'past', weak: null, goal: null }
const score = (setup: FightSetup, workouts: GameWorkout[], { recovery = false, now = '2026-12-27T20:00' } = {}) =>
  scoreWeek(setup, workouts, { recovery, now: new Date(at(now)) })

const bench = (count: number, kg = 80, reps = 8) => ex('Bench Press', 'chest', count, { kg, reps })
const squat = (count: number, kg = 50, reps = 8) => ex('Squat', 'legs', count, { kg, reps })
const row = (count: number, kg = 50, reps = 8) => ex('Row', 'back', count, { kg, reps })
/** Every exercise trained before, ending on Saturday 19 December. */
const history = [workout('2026-12-17T18:00', [squat(3), row(3)]), workout('2026-12-19T18:00', [bench(3), row(3)])]
/** Trained on Sunday, so Monday earns no rest bonus. */
const sunday = (...exercises: GameExercise[]) => workout('2026-12-20T18:00', exercises.length ? exercises : [bench(1), squat(1), row(1)])

describe('the example in the design', () => {
  const tue = workout('2026-12-22T18:00', [bench(13), squat(5)])
  const thu = workout('2026-12-24T18:00', [row(17), bench(1, 80, 9)])
  const sat = workout('2026-12-26T11:00', [squat(8), row(9)])

  it('halves damage while armour holds', () => {
    const s = score(legs, [...history, tue, thu], { now: '2026-12-24T21:00' })
    expect(s.days.map(d => [d.day, d.rest, d.damage])).toEqual([
      ['2026-12-21', true, 0], ['2026-12-22', false, 240], ['2026-12-23', true, 0], ['2026-12-24', false, 220],
    ])
    expect(s).toMatchObject({ fullDamage: 920, damage: 460, health: 1410, healthLeft: 950, won: false, finisherId: null, goal: { need: 13, have: 5, broken: false } })
    expect(s.days[3]!.workouts).toEqual([{ id: thu.id, title: thu.title, damage: 220, crits: [{ title: 'Bench Press', kg: 80, reps: 9, seconds: null }] }])
  })
  it('gives everything back when armour breaks, and names the finishing workout', () => {
    const s = score(legs, [...history, tue, thu, sat])
    expect(s).toMatchObject({ fullDamage: 1440, damage: 1440, healthLeft: 0, won: true, finisherId: sat.id, goal: { need: 13, have: 13, broken: true } })
    expect(s.days.map(d => d.damage)).toEqual([0, 480, 0, 440, 0, 520, 0])
  })
  it('has no armour and half health in a recovery week', () => {
    const s = score(legs, [...history, tue, thu], { recovery: true })
    expect(s).toMatchObject({ goal: null, health: 705, fullDamage: 920, damage: 920, won: true, finisherId: thu.id })
  })
  it('does not depend on the order workouts arrive in', () => {
    expect(score(legs, [sat, history[1]!, thu, history[0]!, tue])).toEqual(score(legs, [...history, tue, thu, sat]))
  })
})

describe('sets', () => {
  const damage = (setup: FightSetup, ...workouts: GameWorkout[]) => score(setup, [sunday(), ...workouts]).fullDamage

  it('stop counting at the set limit', () => {
    expect(damage(open, workout('2026-12-21T18:00', [bench(30)]))).toBe(400)
  })
  it('on the weak spot count first and double', () => {
    expect(damage(legs, workout('2026-12-21T18:00', [bench(18), squat(6)]))).toBe(520)
  })
  it('share one limit per day, however many workouts the day is split into', () => {
    const s = score(open, [sunday(ex('Curl', 'arms', 1), row(1), bench(1)),
      workout('2026-12-21T09:00', [bench(14, 80, 9), row(1, 50, 9)]), workout('2026-12-21T19:00', [ex('Curl', 'arms', 15, { reps: 9 })])])
    expect(s.fullDamage).toBe(400 + 2 * 60)
    expect(s.days[0]!.workouts.flatMap(w => w.crits.map(c => c.title))).toEqual(['Bench Press', 'Row'])
    expect(s.days[0]!.workouts.map(w => w.damage)).toEqual([420, 100])
  })
  it('count an exercise weak spot by exercise, not by muscle', () => {
    const ghost: FightSetup = { ...legs, bossId: 'ghost', weak: { type: 'exercise', templateId: 'squat', title: 'Squat' }, goal: { type: 'sets', need: 3 } }
    const s = score(ghost, [sunday(squat(1), ex('Leg Press', 'legs', 1)), workout('2026-12-21T18:00', [squat(3), ex('Leg Press', 'legs', 4)])])
    expect(s).toMatchObject({ fullDamage: 200, goal: { have: 3, broken: true } })
  })
  it('need half of the recent best strength, or 30% in a recovery week', () => {
    // best is 100 kg x 1; one rep keeps the ratio equal to the weight
    const light = (kg: number) => [sunday(bench(1, 100, 1)), workout('2026-12-21T18:00', [bench(1, kg, 1)])]
    expect(score(open, light(49)).fullDamage).toBe(0)
    expect(score(open, light(50)).fullDamage).toBe(20)
    expect(score(open, light(30), { recovery: true }).fullDamage).toBe(20)
    expect(score(open, light(29), { recovery: true }).fullDamage).toBe(0)
  })
  it('without a weight do nothing once the exercise has a best', () => {
    expect(score(open, [sunday(bench(1)), workout('2026-12-21T18:00', [bench(5, 0), ex('Bench Press', 'chest', 5, { kg: null })])]).fullDamage).toBe(0)
  })
  it('too light for the recent best do not count towards the goal', () => {
    expect(score(legs, [sunday(squat(1, 100)), workout('2026-12-21T18:00', [squat(5, 20), squat(2, 100)])]).goal).toEqual({ need: 13, have: 2, broken: false })
  })
})

describe('critical hits', () => {
  /** Titles of critical hits on Monday, after doing `before` on Sunday. */
  const crits = (before: GameExercise[], now: GameExercise[], when = '2026-12-20T18:00') =>
    score(open, [workout(when, before), workout('2026-12-21T18:00', now)]).days[0]!.workouts[0]!.crits.length

  it('need an earlier best from the last 28 days, and have to beat it', () => {
    expect(crits([row(1)], [bench(1, 100)])).toBe(0)
    expect(crits([bench(1, 80, 8)], [bench(3, 80, 8)])).toBe(0)
    expect(crits([bench(1, 80, 8)], [bench(3, 80, 9)])).toBe(1)
    expect(crits([bench(1, 80, 8)], [bench(1, 80, 9)], '2026-11-23T18:00')).toBe(1)
    expect(crits([bench(1, 80, 8)], [bench(1, 80, 9)], '2026-11-22T18:00')).toBe(0)
  })
  it('look back 28 days from the workout itself, also late in the week', () => {
    const later = (old: string) => score(open, [workout(old, [bench(1)]), workout('2026-12-25T18:00', [bench(1, 80, 9)])]).days[4]!.workouts[0]!.crits.length
    expect(later('2026-11-27T18:00')).toBe(1)
    expect(later('2026-11-26T18:00')).toBe(0)
  })
  it('compare estimated strength for weighted sets, up to 12 reps', () => {
    expect(estimatedMax(90, 10)).toBe(120)
    expect(crits([bench(1, 80, 8)], [bench(1, 90, 5)])).toBe(1)
    expect(crits([bench(1, 80, 8)], [bench(1, 90, 3)])).toBe(0)
    expect(crits([bench(1, 80, 8)], [bench(1, 80, 13)])).toBe(0)
    expect(crits([bench(1, 80, 20)], [bench(1, 80, 9)])).toBe(0)
  })
  it('need more bodyweight reps at the same or more added weight', () => {
    const pull = (reps: number, kg: number | null = null) => ex('Pull Up', 'back', 1, { kg, reps, kind: 'bodyweight' })
    expect(crits([pull(10)], [pull(11)])).toBe(1)
    expect(crits([pull(10)], [pull(11, 5)])).toBe(1)
    expect(crits([pull(10)], [pull(10)])).toBe(0)
    expect(crits([pull(10), pull(4)], [pull(8)])).toBe(0)
    expect(crits([pull(10), pull(3, 20)], [pull(5, 20)])).toBe(1)
    expect(crits([pull(8, 20)], [pull(12)])).toBe(0)
  })
  it('need less help, or more reps with the same help, on assisted exercises', () => {
    const dip = (reps: number, kg: number | null) => ex('Assisted Dip', 'chest', 1, { kg, reps, kind: 'assisted' })
    expect(crits([dip(8, 30)], [dip(8, 25)])).toBe(1)
    expect(crits([dip(8, 30)], [dip(9, 30)])).toBe(1)
    expect(crits([dip(8, 30)], [dip(8, 30)])).toBe(0)
    expect(crits([dip(8, 30)], [dip(12, 40)])).toBe(0)
    expect(crits([dip(8, 30)], [dip(8, null)])).toBe(0)
  })
  it('need a longer hold at the same or more weight on timed exercises', () => {
    const plank = (seconds: number, kg: number | null = null) => ex('Plank', 'core', 1, { kg, reps: null, seconds, kind: 'timed' })
    expect(crits([plank(60)], [plank(61)])).toBe(1)
    expect(crits([plank(60)], [plank(60)])).toBe(0)
    expect(crits([plank(60, 10)], [plank(90)])).toBe(0)
  })
})

describe('goals other than muscle sets', () => {
  it('counts training days, not workout entries', () => {
    const past: FightSetup = { ...open, goal: { type: 'workouts', need: 2 } }
    const mon = [workout('2026-12-21T09:00', [bench(2)]), workout('2026-12-21T19:00', [row(2)])]
    expect(score(past, [sunday(), ...mon]).goal).toEqual({ need: 2, have: 1, broken: false })
    expect(score(past, [sunday(), ...mon, workout('2026-12-22T19:00', [row(2)])]).goal).toEqual({ need: 2, have: 2, broken: true })
  })
  it('counts only lighter sets with enough reps for the Plateaupus', () => {
    const plateau: FightSetup = { ...open, bossId: 'plateaupus', weak: { type: 'exercise', templateId: 'bench-press', title: 'Bench Press' }, goal: { type: 'lighterSets', need: 3, minReps: 11, belowKg: 80 } }
    const s = score(plateau, [sunday(), workout('2026-12-21T18:00', [bench(1, 80, 11), bench(1, 70, 10), bench(2, 70, 11), row(4, 50, 12)])])
    expect(s.goal).toEqual({ need: 3, have: 2, broken: false })
  })
})

describe('odd logs', () => {
  it('ignores a workout that starts in the future', () => {
    const s = score(open, [sunday(), workout('2026-12-24T18:00', [bench(10)])], { now: '2026-12-23T12:00' })
    expect(s).toMatchObject({ fullDamage: 0, won: false })
    expect(s.days.map(d => d.day)).toEqual(['2026-12-21', '2026-12-22', '2026-12-23'])
  })
  it('gives an empty workout no damage and no training day', () => {
    const s = score({ ...open, goal: { type: 'workouts', need: 1 } }, [...history, workout('2026-12-22T18:00', []), workout('2026-12-23T18:00', [ex('Run', 'other', 0, { kind: 'cardio' })])])
    expect(s).toMatchObject({ fullDamage: 0, goal: { have: 0, broken: false } })
  })
  it('gives the rest bonus once, however many workouts follow the rest day', () => {
    const s = score(open, [...history, workout('2026-12-22T09:00', [bench(1)]), workout('2026-12-22T19:00', [row(1)])])
    expect(s.days[1]!.workouts.map(w => w.damage)).toEqual([40, 20])
  })
  it('puts a late Sunday workout in the week of its local start', () => {
    const late = workout('2026-12-27T23:30', [bench(1)])
    expect(rawDamage(WEEK, null, [...history, late], 20, TZ)).toBe(40)
    expect(rawDamage('2026-12-28', null, [...history, late], 20, TZ)).toBe(0)
  })
  it('lists no days before the week begins', () => {
    expect(score(open, history, { now: '2026-12-20T12:00' }).days).toEqual([])
  })
})

describe('a head start', () => {
  /** Next week's boss, who came when `tue` beat this week's. */
  const tue = workout('2026-12-22T18:00', [squat(5)])
  const next: FightSetup = { ...legs, bossId: 'benchula', weekStart: '2026-12-28', weak: { type: 'group', group: 'back' }, goal: { type: 'sets', need: 10 }, health: 1000, arrived: tue.startedAt }
  const fri = workout('2026-12-25T18:00', [row(5)])
  const saturday = workout('2026-12-26T18:00', [row(10)])

  it('comes only from workouts after the winning one, in full, and leaves armour for Monday', () => {
    const s = score(next, [...history, tue, fri], { now: '2026-12-25T21:00' })
    // 5 weak-spot sets and the first workout after a rest day
    expect(s).toMatchObject({ headStart: { damage: 220, byWorkout: { [fri.id]: 220 }, full: false }, damage: 220, fullDamage: 220, healthLeft: 780, days: [], won: false, goal: { have: 0, broken: false } })
  })
  it('stops at a quarter of his health, however much is logged', () => {
    const s = score(next, [...history, tue, fri, saturday], { now: '2026-12-27T21:00' })
    expect(s.headStart).toEqual({ damage: 250, byWorkout: { [fri.id]: 220, [saturday.id]: 30 }, full: true })
    expect(s).toMatchObject({ healthLeft: 750, won: false })
    expect(score(next, [...history, tue, fri, saturday], { now: '2026-12-27T21:00', recovery: true })).toMatchObject({ health: 500, headStart: { damage: 125 }, healthLeft: 375, won: false })
  })
  it('stays off his health during his week, next to damage that armour still halves', () => {
    const mon = workout('2026-12-28T18:00', [bench(10)])
    const s = score(next, [...history, tue, fri, mon], { now: '2026-12-28T21:00' })
    const alone = score({ ...next, arrived: undefined }, [...history, tue, fri, mon], { now: '2026-12-28T21:00' })
    expect(alone.headStart).toBeNull()
    expect(s.damage).toBe(alone.damage + 220)
    expect(s.fullDamage).toBe(alone.fullDamage + 220)
    expect(s.days).toEqual(alone.days)
  })
  it('counts towards the win, which still belongs to a workout of his week', () => {
    const mon = workout('2026-12-28T18:00', [row(10)])
    const wed = workout('2026-12-30T18:00', [row(10)])
    const all = [...history, tue, fri, mon, wed]
    expect(score({ ...next, health: 1040 }, all, { now: '2026-12-30T21:00' })).toMatchObject({ won: true, finisherId: wed.id })
    expect(score({ ...next, health: 1040, arrived: undefined }, all, { now: '2026-12-30T21:00' }).won).toBe(false)
  })
})
