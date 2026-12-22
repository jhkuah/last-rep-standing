import { createFight } from './bosses'
import { addDays, localDay, weekEndsAt, weekStartOf } from './calendar'
import { scoreWeek } from './score'
import type { BossId, GameExercise, GameWorkout, MuscleGroup } from './types'
import { type PastFight, toPastFight } from './view'

// A made-up lifter who stopped training legs 19 days before this Monday.
export const DEMO_ZONE = 'UTC'
export const DEMO_SEED = 'demo'
const WEEKS = 16
const REPLAYS = 4
const LAST_LEG_DAY = 19

type Entry = [title: string, group: MuscleGroup, sets: number, kg: number, weekly: number, reps: number]
const PUSH: Entry[] = [['Bench Press (Barbell)', 'chest', 5, 60, 1.25, 8], ['Incline Press (Dumbbell)', 'chest', 3, 22, 0.5, 10], ['Overhead Press (Barbell)', 'shoulders', 3, 35, 0.5, 8], ['Triceps Pushdown', 'arms', 3, 25, 0.5, 12]]
const PULL: Entry[] = [['Bent Over Row (Barbell)', 'back', 5, 55, 1.25, 8], ['Lat Pulldown (Cable)', 'back', 4, 50, 1, 10], ['Bicep Curl (Dumbbell)', 'arms', 5, 12, 0.25, 10]]
const LEGS: Entry[] = [['Squat (Barbell)', 'legs', 3, 80, 1.25, 6], ['Romanian Deadlift (Barbell)', 'legs', 3, 70, 1.25, 8], ['Cable Crunch', 'core', 4, 30, 0.5, 12]]

const exercises = (entries: Entry[], week: number): GameExercise[] => entries.map(([title, group, sets, kg, weekly, reps]) => ({
  templateId: title, title, group, kind: 'weighted', sets: Array.from({ length: sets }, () => ({ kg: kg + weekly * week, reps, seconds: null })),
}))
const more = (entries: Entry[], extra: number[]) => entries.map((e, i): Entry => [e[0], e[1], e[2] + (extra[i] ?? 0), e[3], e[4], e[5]])

/** History up to this week's Monday. */
export function demoWorkouts(now: Date): GameWorkout[] {
  const monday = weekStartOf(localDay(now.toISOString(), DEMO_ZONE))
  const days: [weekday: number, title: string, entries: Entry[]][] = [[0, 'Push day', PUSH], [1, 'Pull day', PULL], [2, 'Leg day', LEGS], [3, 'Push day', PUSH], [4, 'Pull day', PULL]]
  return Array.from({ length: WEEKS }, (_, week) => days.flatMap(([weekday, title, entries]) => {
    const daysAgo = (WEEKS - week) * 7 - weekday
    if (entries === LEGS && daysAgo < LAST_LEG_DAY) return []
    return [{ id: `demo-${week}-${weekday}`, title, startedAt: `${addDays(monday, -daysAgo)}T18:00:00Z`, exercises: exercises(entries, week) }]
  })).flat()
}

/** A workout to log in the demo fight. */
export const demoSession = (kind: 'legs' | 'push', now: Date): GameWorkout => ({
  id: `demo-${now.toISOString()}`, title: kind === 'legs' ? 'Leg day' : 'Push day', startedAt: now.toISOString(),
  exercises: exercises(kind === 'legs' ? more(LEGS, [2, 2, 2]) : more(PUSH, [1, 1]), WEEKS),
})

/** The four weeks before this one, newest first. */
export function demoReplays(now: Date): PastFight[] {
  const workouts = demoWorkouts(now)
  const monday = weekStartOf(localDay(now.toISOString(), DEMO_ZONE))
  const fights: PastFight[] = []
  let previousBossId: BossId | null = null
  for (let back = REPLAYS; back >= 1; back--) {
    const weekStart = addDays(monday, -7 * back)
    const setup = createFight({ workouts, weekStart, timeZone: DEMO_ZONE, excluded: [], previousBossId, skip: [], seedKey: DEMO_SEED })
    const score = scoreWeek(setup, workouts, { recovery: false, now: weekEndsAt(weekStart, DEMO_ZONE) })
    fights.unshift(toPastFight(setup, score, { won: score.won, replayed: true, wins: 0 }))
    previousBossId = setup.bossId
  }
  return fights
}
