import { addDays, daysBetween, weekStartOf } from './calendar'
import { RULES } from './rules'
import { bestStrength, estimatedMax, rawDamage, workoutsBetween } from './score'
import type { GameSet, GameWorkout, MuscleGroup, WeakSpot } from './types'

const HABIT_WEEKS = 8
const HEALTH_WEEKS = 6
const EVER = '1970-01-01'

const byNumber = (a: number, b: number) => a - b
export function median(values: number[]) {
  const v = [...values].sort(byNumber)
  const half = v.length >> 1
  return v.length ? (v.length % 2 ? v[half]! : (v[half - 1]! + v[half]!) / 2) : 0
}
/** Like the median, but always one of the values. */
export const lowerMedian = (values: number[]) => [...values].sort(byNumber)[(values.length - 1) >> 1]!

interface Session { day: string; sets: GameSet[] }
export interface ExerciseLog { templateId: string; title: string; group: MuscleGroup; kind: string; sessions: Session[] }

/**
 * What a lifter usually does, seen from the Monday a fight starts. Uses only workouts before it.
 * For a boss who comes early, `today` is the day he comes: it counts too, but his half week says nothing about a usual week.
 */
export function habitsBefore(workouts: GameWorkout[], weekStart: string, timeZone: string, today = weekStart) {
  const early = today < weekStart
  const asOf = early ? today : weekStart
  const lastDay = early ? today : addDays(weekStart, -1)
  /** Weeks from here on are not over. */
  const monday = weekStartOf(asOf)
  const dated = workoutsBetween(workouts, EVER, lastDay, timeZone).filter(w => w.workout.exercises.some(e => e.sets.length))
  const since = (days: number) => dated.filter(w => w.day > addDays(lastDay, -days))
  const recent = dated.filter(w => w.day >= addDays(monday, -7 * HABIT_WEEKS))
  const setsPerDay = new Map<string, number>()
  for (const { day, workout } of recent) setsPerDay.set(day, (setsPerDay.get(day) ?? 0) + workout.exercises.reduce((n, e) => n + e.sets.length, 0))
  const daysPerWeek = Map.groupBy([...setsPerDay.keys()].filter(day => day < monday), weekStartOf)

  /** Working sets of one muscle in the last `days`, or of all muscles. Cardio is left out. */
  const setCount = (days: number, group?: MuscleGroup) => since(days).flatMap(w => w.workout.exercises)
    .filter(e => e.kind !== 'cardio' && (!group || e.group === group)).reduce((n, e) => n + e.sets.length, 0)

  const exercises = new Map<string, ExerciseLog>()
  for (const { day, workout } of dated) for (const e of workout.exercises) {
    if (!e.sets.length) continue
    const log = exercises.get(e.templateId) ?? { templateId: e.templateId, title: '', group: e.group, kind: e.kind, sessions: [] }
    exercises.set(e.templateId, log)
    log.title = e.title
    const last = log.sessions.at(-1)
    if (last?.day === day) last.sets.push(...e.sets)
    else log.sessions.push({ day, sets: [...e.sets] })
  }

  return {
    /** The day this is seen from. */
    asOf,
    activeWeeks: daysPerWeek.size,
    /** Training days in a usual week, and working sets on a usual training day. */
    usualDays: median([...daysPerWeek.values()].map(d => d.length)),
    usualSets: median([...setsPerDay.values()]),
    trainingDays: (days: number) => new Set(since(days).map(w => w.day)).size,
    workoutCount: recent.length,
    setCount,
    daysSince(group: MuscleGroup) {
      const last = dated.findLast(w => w.workout.exercises.some(e => e.group === group && e.sets.length))
      return last ? daysBetween(last.day, asOf) : null
    },
    exercises: [...exercises.values()],
    /** Median over recent weeks that had any training. */
    usualWeeklySets(group: MuscleGroup) {
      const weeks = weeksWithTraining()
      return median(weeks.map(start => dated.filter(w => weekStartOf(w.day) === start).flatMap(w => w.workout.exercises)
        .filter(e => e.group === group).reduce((n, e) => n + e.sets.length, 0)))
    },
    usualDamage: (weak: WeakSpot, setLimit: number) => median(weeksWithTraining().map(start => rawDamage(start, weak, workouts, setLimit, timeZone))),
  }

  function weeksWithTraining() {
    return Array.from({ length: HEALTH_WEEKS }, (_, i) => addDays(monday, -7 * (i + 1))).filter(start => daysPerWeek.has(start))
  }
}
export type Habits = ReturnType<typeof habitsBefore>

/** Exercises done often before, and then not at all for a while. The most practised one comes first. */
export function abandoned(h: Habits, excluded: MuscleGroup[]) {
  const from = addDays(h.asOf, -(RULES.ghostQuietDays + RULES.ghostLookbackDays))
  const quietFrom = addDays(h.asOf, -RULES.ghostQuietDays)
  return h.exercises
    .filter(e => e.kind !== 'cardio' && !excluded.includes(e.group) && e.sessions.at(-1)!.day < quietFrom)
    .map(e => ({ ...e, times: e.sessions.filter(s => s.day >= from).length, daysSince: daysBetween(e.sessions.at(-1)!.day, h.asOf) }))
    .filter(e => e.times >= RULES.ghostTimes)
    .sort((a, b) => b.times - a.times || a.daysSince - b.daysSince || (a.templateId < b.templateId ? -1 : 1))
}

/** Weighted exercises whose first recent session is still the best one. */
export function stuck(h: Habits, excluded: MuscleGroup[]) {
  const from = addDays(h.asOf, -RULES.plateauDays)
  return h.exercises.filter(e => e.kind === 'weighted' && !excluded.includes(e.group)).flatMap((e) => {
    const tops = e.sessions.filter(s => s.day >= from).map(s => ({ strength: bestStrength(s.sets), sets: s.sets })).filter(s => s.strength > 0)
      .map(({ strength, sets }) => ({ strength, set: sets.find(s => s.kg && s.reps && estimatedMax(s.kg, s.reps) === strength)! }))
    if (tops.length < RULES.plateauTimes || tops.some(t => t.strength > tops[0]!.strength + 1e-6)) return []
    return [{
      ...e, times: tops.length, bestKg: tops[0]!.set.kg!, bestReps: tops[0]!.set.reps!,
      usualKg: lowerMedian(tops.map(t => t.set.kg!)), usualReps: lowerMedian(tops.map(t => t.set.reps!)),
    }]
  }).sort((a, b) => b.times - a.times || (a.templateId < b.templateId ? -1 : 1))
}
