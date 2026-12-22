import type { ExerciseKind, GameSet, GameWorkout, MuscleGroup, TemplateInfo } from './types'

export interface HevySet {
  index: number; type: string; weight_kg: number | null; reps: number | null
  distance_meters: number | null; duration_seconds: number | null; rpe: number | null; custom_metric: number | null
}
export interface HevyExercise { index: number; title: string; notes: string; exercise_template_id: string; superset_id: number | null; sets: HevySet[] }
export interface HevyWorkout {
  id: string; title: string; description: string; routine_id: string | null
  start_time: string; end_time: string; updated_at: string; created_at: string; exercises: HevyExercise[]
}
export interface HevyTemplate { id: string; title: string; type: string; primary_muscle_group: string; secondary_muscle_groups: string[]; is_custom: boolean }

/** The parts of a workout the game needs, and all we store. Notes, descriptions and routines are left out. */
export interface StoredWorkout {
  id: string; title: string; start_time: string; created_at: string; updated_at: string
  exercises: { title: string; exercise_template_id: string; sets: Pick<HevySet, 'type' | 'weight_kg' | 'reps' | 'distance_meters' | 'duration_seconds'>[] }[]
}

const GROUPS: Record<string, MuscleGroup> = {
  quadriceps: 'legs', hamstrings: 'legs', glutes: 'legs', calves: 'legs', abductors: 'legs', adductors: 'legs',
  lats: 'back', upper_back: 'back', lower_back: 'back', traps: 'back',
  biceps: 'arms', triceps: 'arms', forearms: 'arms', abdominals: 'core', chest: 'chest', shoulders: 'shoulders',
}
const KINDS: Record<string, ExerciseKind> = {
  weight_reps: 'weighted', reps_only: 'bodyweight',
  // Hevy's documentation says *_reps; its built-in exercises say the shorter names
  bodyweight_reps: 'bodyweight', bodyweight_weighted: 'bodyweight', bodyweight_assisted_reps: 'assisted', bodyweight_assisted: 'assisted',
  duration: 'timed', weight_duration: 'timed', distance_duration: 'cardio',
}
const CARDIO_SECONDS = 600
const CARDIO_SETS = 3

export const readTemplate = (t: HevyTemplate): TemplateInfo => ({
  id: t.id,
  group: GROUPS[t.primary_muscle_group] ?? 'other',
  kind: t.primary_muscle_group === 'cardio' ? 'cardio' : KINDS[t.type] ?? 'other',
})

/** Keeps working sets, and how many warm-up sets came before them. Cardio becomes one set per 10 minutes, at most 3 per workout. */
export function readWorkout(w: StoredWorkout, templates: Map<string, TemplateInfo>): GameWorkout {
  let seconds = 0
  let cardioSets = 0
  const exercises = w.exercises.map((e) => {
    const { group, kind } = templates.get(e.exercise_template_id) ?? { group: 'other' as const, kind: 'other' as const }
    const isWork = (s: typeof e.sets[number]) => s.type !== 'warmup' && (s.reps || s.duration_seconds || s.distance_meters)
    const working = e.sets.filter(isWork)
    const warmups = kind === 'cardio' ? 0 : e.sets.slice(0, Math.max(0, e.sets.findIndex(isWork))).filter(s => s.type === 'warmup').length
    let sets: GameSet[]
    if (kind === 'cardio') {
      seconds += working.reduce((sum, s) => sum + (s.duration_seconds ?? 0), 0)
      const total = Math.min(CARDIO_SETS, Math.floor(seconds / CARDIO_SECONDS))
      sets = Array.from({ length: total - cardioSets }, () => ({ kg: null, reps: null, seconds: CARDIO_SECONDS }))
      cardioSets = total
    }
    else {
      sets = working.map(s => ({ kg: s.weight_kg, reps: s.reps, seconds: s.duration_seconds }))
    }
    return { templateId: e.exercise_template_id, title: e.title, group, kind, sets, ...(warmups ? { warmups } : {}) }
  })
  return { id: w.id, title: w.title, startedAt: w.start_time, exercises }
}

export const toStored = ({ id, title, start_time, created_at, updated_at, exercises }: HevyWorkout): StoredWorkout => ({
  id, title, start_time, created_at, updated_at,
  exercises: exercises.map(e => ({
    title: e.title, exercise_template_id: e.exercise_template_id,
    sets: e.sets.map(({ type, weight_kg, reps, distance_meters, duration_seconds }) => ({ type, weight_kg, reps, distance_meters, duration_seconds })),
  })),
})
