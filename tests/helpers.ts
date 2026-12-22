import type { ExerciseKind, GameExercise, GameWorkout, MuscleGroup } from '../shared/game/types'

/** An exercise with `count` identical working sets. */
export function ex(title: string, group: MuscleGroup, count: number,
  { kg = 50, reps = 8, seconds = null, kind = 'weighted' }: { kg?: number | null; reps?: number | null; seconds?: number | null; kind?: ExerciseKind } = {}): GameExercise {
  return { templateId: title.toLowerCase().replaceAll(' ', '-'), title, group, kind, sets: Array.from({ length: count }, () => ({ kg, reps, seconds })) }
}

/** Turns a local wall-clock time into an instant. */
export function at(local: string, timeZone = 'Europe/Madrid'): string {
  const wall = Date.parse(`${local}:00Z`)
  const shown = new Date(wall).toLocaleString('sv-SE', { timeZone })
  return new Date(2 * wall - Date.parse(`${shown.replace(' ', 'T')}Z`)).toISOString()
}

let next = 1
export function workout(local: string, exercises: GameExercise[], timeZone = 'Europe/Madrid'): GameWorkout {
  const n = next++
  return { id: `w${n}`, title: `Workout ${n}`, startedAt: at(local, timeZone), exercises }
}
