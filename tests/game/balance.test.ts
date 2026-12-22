import { describe, expect, it } from 'vitest'
import { createFight } from '../../shared/game/bosses'
import { buddiesFor } from '../../shared/game/buddies'
import { addDays } from '../../shared/game/calendar'
import { RULES } from '../../shared/game/rules'
import { scoreWeek } from '../../shared/game/score'
import type { BossId, FightSetup, GameExercise, GameWorkout, MuscleGroup } from '../../shared/game/types'

// Made-up lifters. They show the rules hold together, not that real weeks look like this.
const GROUPS: MuscleGroup[] = ['legs', 'back', 'chest', 'shoulders', 'arms', 'core']
interface Lifter { sessions: number; sets: number; share: number[]; attend: number; gain: number; noise: number }
const LIFTERS: Record<string, Lifter> = {
  'beginner, 3 full body': { sessions: 3, sets: 12, share: [0.33, 0.27, 0.2, 0.1, 0.1, 0], attend: 0.9, gain: 0.01, noise: 0.03 },
  'casual, 2 a week': { sessions: 2, sets: 14, share: [0.2, 0.25, 0.3, 0.1, 0.15, 0], attend: 0.85, gain: 0.004, noise: 0.03 },
  '4 upper/lower': { sessions: 4, sets: 18, share: [0.38, 0.24, 0.16, 0.1, 0.1, 0.02], attend: 0.92, gain: 0.004, noise: 0.025 },
  '5 light on legs': { sessions: 5, sets: 18, share: [0.05, 0.22, 0.3, 0.15, 0.28, 0], attend: 0.9, gain: 0.003, noise: 0.025 },
  '6 push/pull/legs': { sessions: 6, sets: 20, share: [0.33, 0.25, 0.17, 0.1, 0.13, 0.02], attend: 0.93, gain: 0.003, noise: 0.025 },
}
const DAYS: Record<number, number[]> = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5] }
const START = '2026-10-26'
type Mode = 'usual' | 'aim' | 'junk'

function random(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6D2B79F5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const normal = (rnd: () => number) => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd())

/**
 * One week. `aim` follows the goal shown on the fight screen by moving sets over from other muscles, at most
 * half a workout at a time. `junk` ignores it and adds 10 sets to the most trained muscle per workout.
 */
function trainWeek(l: Lifter, week: number, rnd: () => number, mode: Mode = 'usual', fight: FightSetup | null = null): GameWorkout[] {
  const weak = fight?.weak ?? null
  const goal = fight?.goal ?? null
  let done = 0
  return DAYS[l.sessions]!.flatMap((day, d) => {
    if (rnd() >= l.attend) return []
    const count = Object.fromEntries(GROUPS.map(g => [g, 0])) as Record<MuscleGroup, number>
    for (let i = 0; i < l.sets; i++) {
      let r = rnd()
      count[GROUPS.find((_, g) => (r -= l.share[g]!) < 0) ?? 'legs']++
    }
    const weakGroup = weak?.type === 'group' ? weak.group : null
    const most = () => GROUPS.filter(g => g !== weakGroup).sort((a, b) => count[b] - count[a])[0]!
    // more sets of exercises done anyway, never of the weak spot
    const junk = mode === 'junk' ? most() : null
    const extra: GameExercise[] = []
    if (mode === 'aim' && goal && weakGroup) {
      const onPace = Math.ceil(goal.need * (d + 1) / l.sessions)
      for (let i = 0; i < l.sets / 2 && done + count[weakGroup] < onPace; i++) { count[most()]--; count[weakGroup]++ }
      done += count[weakGroup]
    }
    if (mode === 'aim' && goal && weak?.type === 'exercise' && !done) {
      for (let i = 0; i < goal.need; i++) count[most()]--
      const set = goal.type === 'lighterSets' ? { kg: goal.belowKg * 0.9, reps: goal.minReps } : { kg: 50, reps: 8 }
      const group = weak.templateId.split('-')[0] as MuscleGroup
      extra.push({ ...weak, group, kind: 'weighted', sets: Array.from({ length: goal.need }, () => ({ ...set, seconds: null })) })
      done = goal.need
    }
    const exercises = GROUPS.flatMap((group) => {
      const parts = count[group] ? Math.max(1, Math.round(count[group] / 3.5)) : 0
      const n = count[group] + (group === junk ? 10 : 0)
      return Array.from({ length: parts }, (_, e) => {
        const kg = 50 * (1 + l.gain) ** week * (1 + normal(rnd) * l.noise)
        const size = Math.floor(n / parts) + (e < n % parts ? 1 : 0)
        return { templateId: `${group}-${e}`, title: `${group} ${e}`, group, kind: 'weighted' as const, sets: Array.from({ length: size }, () => ({ kg, reps: 8, seconds: null })) }
      })
    })
    return [{ id: `${week}-${d}`, title: 'Workout', startedAt: `${addDays(START, week * 7 + day)}T17:00:00Z`, exercises: [...exercises, ...extra] }]
  })
}

const HISTORY = 13
const fightFor = (weeks: GameWorkout[][], previousBossId: BossId | null) => createFight({
  workouts: weeks.slice(-HISTORY).flat(), weekStart: addDays(START, weeks.length * 7), timeZone: 'UTC', excluded: [], previousBossId, skip: [], seedKey: 'x',
})
const wins = (setup: FightSetup, workouts: GameWorkout[], recovery = false) =>
  Number(scoreWeek(setup, workouts, { recovery, now: new Date(`${addDays(setup.weekStart, 7)}T00:00:00Z`) }).won)
/** The share of training days on which a gym buddy falls. */
function buddyRate(setup: FightSetup, workouts: GameWorkout[]) {
  const score = scoreWeek(setup, workouts, { recovery: false, now: new Date(`${addDays(setup.weekStart, 7)}T00:00:00Z`) })
  const days = score.days.filter(d => !d.rest).length
  return days ? [buddiesFor(setup, score, { recovery: false, seed: 1, bossWon: false }).beaten.length / days] : []
}
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
const usualWeeks = (l: Lifter, rnd: () => number) => Array.from({ length: HISTORY }, (_, w) => trainWeek(l, w, rnd))

/** Plays the real game: every week gets the boss it would really get, then is trained in each way. */
function play(l: Lifter, lifters = 25, weeksEach = 12) {
  const results: { asks: boolean; bossId: BossId; usual: number; aim: number; junk: number; recovery: number; buddies: number[] }[] = []
  for (let i = 0; i < lifters; i++) {
    const weeks = usualWeeks(l, random(i * 104729 + l.sessions))
    let previous: BossId | null = null
    for (let n = 0; n < weeksEach; n++) {
      const setup = fightFor(weeks, previous)
      previous = setup.bossId
      const trained = (mode: Mode) => trainWeek(l, weeks.length, random(i * 7919 + n * 31 + 1), mode, setup)
      const recent = weeks.slice(-5).flat()
      const usual = trained('usual')
      results.push({
        asks: setup.weak !== null, bossId: setup.bossId, usual: wins(setup, [...recent, ...usual]), recovery: wins(setup, [...recent, ...usual], true),
        aim: wins(setup, [...recent, ...trained('aim')]), junk: wins(setup, [...recent, ...trained('junk')]),
        buddies: [...buddyRate(setup, [...recent, ...usual]), ...buddyRate(setup, [...recent, ...trained('aim')])],
      })
      weeks.push(usual)
    }
  }
  return results
}

describe.each(Object.entries(LIFTERS))('%s', (name, l) => {
  const results = play(l)
  const asking = results.filter(r => r.asks)
  const rate = (mode: Mode | 'recovery', of = asking) => mean(of.map(r => r[mode]))
  if (process.env.SHOW_BALANCE) {
    for (const [boss, rs] of [['ALL WITH A WEAK SPOT', asking] as const, ...Map.groupBy(results, r => r.bossId)])
      console.log(name.padEnd(22), boss.padEnd(21), `${rs.length} weeks`.padEnd(10), (['usual', 'aim', 'junk', 'recovery'] as const).map(m => `${m} ${Math.round(100 * rate(m, rs))}%`).join('  '))
  }

  it('meets enough bosses with a weak spot to judge', () => expect(asking.length).toBeGreaterThan(60))
  it('rarely beats a weak spot by ignoring it', () => expect(rate('usual')).toBeLessThanOrEqual(0.35))
  it('usually wins by aiming for it', () => expect(rate('aim')).toBeGreaterThanOrEqual(0.7))
  it('beats a gym buddy in most workouts', () => expect(mean(results.flatMap(r => r.buddies))).toBeGreaterThanOrEqual(0.8))
  it('gains almost nothing from junk sets', () => expect(rate('junk') - rate('usual')).toBeLessThanOrEqual(0.1))
  it('cannot lean on Recovery week', () =>
    expect((rate('recovery') + (RULES.recoveryEvery - 1) * rate('usual')) / RULES.recoveryEvery).toBeLessThanOrEqual(0.6))
  it('can keep winning for 26 weeks without adding a single set', () => {
    // goals follow habits, so aiming every week must not raise them out of reach
    const late: number[] = []
    for (let i = 0; i < 6; i++) {
      const rnd = random(i * 15485863 + l.sessions)
      const weeks = usualWeeks(l, rnd)
      let previous: BossId | null = null
      for (let n = 0; n < 26; n++) {
        const setup = fightFor(weeks, previous)
        previous = setup.bossId
        weeks.push(trainWeek(l, weeks.length, rnd, 'aim', setup))
        if (n >= 13) late.push(wins(setup, weeks.slice(-6).flat()))
      }
    }
    expect(mean(late)).toBeGreaterThanOrEqual(0.65)
  })
})

it('a head start does not beat the next boss for someone who ignores his weak spot', () => {
  const after: { usual: number; aim: number }[] = []
  for (const l of Object.values(LIFTERS)) for (let i = 0; i < 16; i++) {
    const weeks = usualWeeks(l, random(i * 104729 + l.sessions))
    let previous: BossId | null = null
    let arrived: string | undefined
    for (let n = 0; n < 12; n++) {
      const setup: FightSetup = { ...fightFor(weeks, previous), arrived }
      previous = setup.bossId
      const recent = weeks.slice(-5).flat()
      const week = (mode?: Mode) => trainWeek(l, weeks.length, random(i * 7919 + n * 31 + 1), mode, setup)
      const aimed = week('aim')
      if (setup.weak && arrived) after.push({ usual: wins(setup, [...recent, ...week()]), aim: wins(setup, [...recent, ...aimed]) })
      const { finisherId } = scoreWeek(setup, [...recent, ...aimed], { recovery: false, now: new Date(`${addDays(setup.weekStart, 7)}T00:00:00Z`) })
      const finisher = aimed.find(w => w.id === finisherId)
      arrived = finisher && finisher !== aimed.at(-1) ? finisher.startedAt : undefined
      weeks.push(aimed)
    }
  }
  const usual = mean(after.map(a => a.usual))
  const aim = mean(after.map(a => a.aim))
  if (process.env.SHOW_BALANCE) console.log(`After a head start, ${after.length} weeks: usual ${Math.round(100 * usual)}%, aim ${Math.round(100 * aim)}%`)
  expect(after.length).toBeGreaterThan(80)
  expect(usual).toBeLessThanOrEqual(0.35)
  expect(aim).toBeGreaterThanOrEqual(0.8)
})
