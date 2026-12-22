import { addDays, localDay } from './calendar'
import { RULES } from './rules'
import type { Crit, DayScore, FightSetup, GameExercise, GameSet, GameWorkout, Goal, HeadStart, WeakSpot, WeekScore } from './types'

const DAY = 86_400_000
const TOLERANCE = 1e-6
const HIGHEST_CRIT_REPS = 12

export interface DatedWorkout { workout: GameWorkout; day: string }
interface Tally { byWorkout: Map<string, number>; crits: Map<string, Crit[]>; trainingDays: Set<string>; sets: Map<string, DayScore['sets']>; have: number; total: number }

export const estimatedMax = (kg: number, reps: number) => kg * (1 + reps / 30)

const isWeak = (e: GameExercise, weak: WeakSpot) =>
  weak !== null && (weak.type === 'group' ? e.group === weak.group : e.templateId === weak.templateId)

/** Workouts from `from` to `to`, inclusive, oldest first. */
export function workoutsBetween(workouts: GameWorkout[], from: string, to: string, timeZone: string): DatedWorkout[] {
  // a day of slack on both sides covers every time zone, and skips costly date formatting for the rest
  const earliest = Date.parse(from) - DAY
  const latest = Date.parse(to) + 2 * DAY
  return workouts
    .map(workout => ({ workout, time: Date.parse(workout.startedAt) }))
    .filter(({ time }) => time >= earliest && time <= latest)
    .sort((a, b) => a.time - b.time || (a.workout.id < b.workout.id ? -1 : 1))
    .map(({ workout }) => ({ workout, day: localDay(workout.startedAt, timeZone) }))
    .filter(({ day }) => day >= from && day <= to)
}

export const bestStrength = (sets: GameSet[]) =>
  Math.max(0, ...sets.filter(s => s.kg && s.reps && s.reps <= HIGHEST_CRIT_REPS).map(s => estimatedMax(s.kg!, s.reps!)))

/**
 * Bodyweight, assisted and timed sets are compared at the closest load the lifter has used
 * that is not heavier. For assisted exercises, less help is more load.
 */
function beatsAtLoad(set: GameSet, earlier: GameSet[], kind: 'bodyweight' | 'assisted' | 'timed') {
  const amount = (s: GameSet) => (kind === 'timed' ? s.seconds : s.reps) ?? 0
  const load = (s: GameSet) => (kind === 'assisted' ? -s.kg! : s.kg ?? 0)
  const known = kind === 'assisted' ? earlier.filter(s => s.kg !== null) : earlier
  if (kind === 'assisted' && set.kg === null) return false
  const notHeavier = known.map(load).filter(l => l <= load(set))
  if (!notHeavier.length) return false
  const closest = Math.max(...notHeavier)
  const toBeat = Math.max(...known.filter(s => load(s) >= closest).map(amount))
  return amount(set) > toBeat || (kind === 'assisted' && amount(set) === toBeat && load(set) > closest)
}

/** The set that beat the lifter's best, or null. */
function findCrit(kind: GameExercise['kind'], sets: GameSet[], earlier: GameSet[]): GameSet | null {
  if (!earlier.length || kind === 'cardio' || kind === 'other') return null
  if (kind === 'weighted') {
    const best = bestStrength(earlier)
    const top = bestStrength(sets)
    if (!best || top <= best + TOLERANCE) return null
    return sets.find(s => s.kg && s.reps && s.reps <= HIGHEST_CRIT_REPS && estimatedMax(s.kg, s.reps) === top) ?? null
  }
  return sets.findLast(s => beatsAtLoad(s, earlier, kind)) ?? null
}

const meetsGoal = (set: GameSet, goal: Goal) =>
  goal?.type !== 'lighterSets' || (set.reps !== null && set.reps >= goal.minReps && set.kg !== null && set.kg < goal.belowKg)

/** Full damage, critical hits and goal progress for one week, before armour. */
function tally(weekStart: string, weak: WeakSpot, goal: Goal, workouts: GameWorkout[], setLimit: number, timeZone: string, floor: number): Tally {
  const recent = workoutsBetween(workouts, addDays(weekStart, -RULES.bestWindowDays), addDays(weekStart, 6), timeZone)
  const week = recent.filter(w => w.day >= weekStart)
  const result: Tally = { byWorkout: new Map(), crits: new Map(), trainingDays: new Set(), sets: new Map(), have: 0, total: 0 }
  const allDays = new Set(recent.filter(w => w.workout.exercises.some(e => e.sets.length)).map(w => w.day))
  const critsLeft = new Map<string, number>()
  const countable = new Map<string, { id: string; weak: boolean; goal: boolean }[]>()

  for (const current of week) {
    const { workout, day } = current
    const oldest = addDays(day, -RULES.bestWindowDays)
    const earlier = recent.slice(0, recent.indexOf(current)).filter(w => w.day >= oldest)
    let damage = 0

    if (allDays.has(day) && !result.trainingDays.has(day) && workout.exercises.some(e => e.sets.length)) {
      result.trainingDays.add(day)
      if (!allDays.has(addDays(day, -1))) damage += RULES.fresh
    }

    const crits: Crit[] = []
    const byExercise = Map.groupBy(workout.exercises, e => e.templateId)
    for (const [templateId, entries] of byExercise) {
      const first = entries[0]!
      const before = earlier.flatMap(w => w.workout.exercises).filter(e => e.templateId === templateId).flatMap(e => e.sets)
      const best = first.kind === 'weighted' ? bestStrength(before) : 0
      const sets = entries.flatMap(e => e.sets)
      const dayList = countable.get(day) ?? []
      for (const set of sets) {
        if (best && estimatedMax(set.kg ?? 0, set.reps ?? 0) < best * floor - TOLERANCE) continue
        dayList.push({ id: workout.id, weak: isWeak(first, weak), goal: isWeak(first, weak) && meetsGoal(set, goal) })
      }
      countable.set(day, dayList)
      const crit = findCrit(first.kind, sets, before)
      const left = critsLeft.get(day) ?? RULES.critsPerDay
      if (crit && left > 0) {
        critsLeft.set(day, left - 1)
        crits.push({ title: first.title, ...crit })
        damage += RULES.crit
      }
    }
    result.byWorkout.set(workout.id, damage)
    result.crits.set(workout.id, crits)
  }

  for (const [day, sets] of countable) {
    const counted = [...sets.filter(s => s.weak), ...sets.filter(s => !s.weak)].slice(0, setLimit)
    for (const s of counted) result.byWorkout.set(s.id, result.byWorkout.get(s.id)! + (s.weak ? RULES.weakSet : RULES.set))
    const weakSets = counted.filter(s => s.weak).length
    result.sets.set(day, { weak: weakSets, other: counted.length - weakSets })
    result.have += counted.filter(s => s.goal).length
  }
  if (goal?.type === 'workouts') result.have = result.trainingDays.size
  result.total = [...result.byWorkout.values()].reduce((a, b) => a + b, 0)
  return result
}

/** What a week would have dealt with no armour. Used to set a boss's health. */
export const rawDamage = (weekStart: string, weak: WeakSpot, workouts: GameWorkout[], setLimit: number, timeZone: string) =>
  tally(weekStart, weak, null, workouts, setLimit, timeZone, RULES.floor).total

/** Workouts between the last boss's fall and this one's week. Armour is not up yet, but there is a limit. */
function headStartFor({ arrived, weekStart, timeZone, weak, setLimit }: FightSetup, workouts: GameWorkout[], health: number, floor: number): HeadStart | null {
  if (!arrived) return null
  const weekBefore = addDays(weekStart, -7)
  const { byWorkout } = tally(weekBefore, weak, null, workouts, setLimit, timeZone, floor)
  const most = Math.floor(health * RULES.headStart)
  const result: HeadStart = { damage: 0, byWorkout: {}, full: false }
  for (const { workout } of workoutsBetween(workouts, weekBefore, addDays(weekStart, -1), timeZone)) {
    if (Date.parse(workout.startedAt) <= Date.parse(arrived)) continue
    const damage = Math.min(byWorkout.get(workout.id)!, most - result.damage)
    result.byWorkout[workout.id] = damage
    result.damage += damage
  }
  return { ...result, full: result.damage >= most }
}

/** Scores a fight's week. `workouts` must include the 28 days before it, for personal bests, and a week more for a head start. */
export function scoreWeek(setup: FightSetup, workouts: GameWorkout[], { recovery, now }: { recovery: boolean; now: Date }): WeekScore {
  const { weekStart, timeZone, weak, setLimit } = setup
  const lastDay = addDays(weekStart, 6)
  const today = localDay(now.toISOString(), timeZone)
  const goal = recovery ? null : setup.goal
  const health = recovery ? Math.round(setup.health * RULES.recoveryHealth) : setup.health
  const started = workouts.filter(w => Date.parse(w.startedAt) <= now.getTime())
  const week = workoutsBetween(started, weekStart, lastDay, timeZone)
  const floor = recovery ? RULES.recoveryFloor : RULES.floor
  const headStart = headStartFor(setup, started, health, floor)
  const early = headStart?.damage ?? 0

  const resultFor = (list: GameWorkout[]) => {
    const t = tally(weekStart, weak, goal, list, setLimit, timeZone, floor)
    const broken = !goal || t.have >= goal.need
    const shown = (full: number) => (broken ? full : Math.floor(full / 2))
    return { ...t, broken, shown, damage: early + shown(t.total) }
  }
  const { byWorkout, crits, trainingDays, sets, have, total, broken, shown, damage } = resultFor(started)
  const won = damage >= health

  const days: DayScore[] = []
  for (let day = weekStart; day <= lastDay && day <= today; day = addDays(day, 1)) {
    const list = week.filter(w => w.day === day).map(({ workout: w }) => ({ id: w.id, title: w.title, full: byWorkout.get(w.id)!, crits: crits.get(w.id)! }))
    const full = list.reduce((sum, w) => sum + w.full, 0)
    days.push({
      day, rest: !trainingDays.has(day), damage: shown(full), full,
      workouts: list.map(({ full, ...w }) => ({ ...w, damage: shown(full) })), sets: sets.get(day) ?? { weak: 0, other: 0 },
    })
  }

  let finisherId: string | null = null
  if (won) {
    const before = started.filter(w => !week.some(x => x.workout.id === w.id))
    const upTo = (n: number) => [...before, ...week.slice(0, n).map(w => w.workout)]
    finisherId = week.find((_, i) => resultFor(upTo(i + 1)).damage >= health)?.workout.id ?? null
  }
  return {
    days, over: today > lastDay, fullDamage: early + total, damage, health, healthLeft: Math.max(0, health - damage), headStart,
    goal: goal && { need: goal.need, have, broken }, won, finisherId,
  }
}
