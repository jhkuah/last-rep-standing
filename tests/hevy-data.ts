import { demoWorkouts } from '../shared/game/demo'
import type { HevyTemplate, HevyWorkout } from '../shared/game/read-hevy'
import type { GameWorkout } from '../shared/game/types'

let made = 0
export const hevyWorkout = (start_time: string, over: Partial<HevyWorkout> = {}): HevyWorkout => ({
  id: `w${++made}`, title: 'Workout', description: '', routine_id: null, start_time, end_time: start_time, created_at: start_time, updated_at: start_time, exercises: [], ...over,
})

const GROUP_NAMES: Record<string, string> = { legs: 'quadriceps', back: 'lats', chest: 'chest', shoulders: 'shoulders', arms: 'biceps', core: 'abdominals' }
/** A game workout as Hevy would send it. */
export const toHevy = (w: GameWorkout): HevyWorkout => hevyWorkout(w.startedAt, {
  id: w.id, title: w.title, description: 'private words', exercises: w.exercises.map((e, index) => ({
    index, title: e.title, notes: 'private words', exercise_template_id: e.templateId, superset_id: null,
    sets: e.sets.map((s, i) => ({ index: i, type: 'normal', weight_kg: s.kg, reps: s.reps, duration_seconds: s.seconds, distance_meters: null, rpe: null, custom_metric: null })),
  })),
})
export const demoTemplates: HevyTemplate[] = [...new Map(demoWorkouts(new Date('2026-12-23T12:00:00Z')).flatMap(w => w.exercises).map(e => [e.templateId, e])).values()]
  .map(e => ({ id: e.templateId, title: e.title, type: 'weight_reps', primary_muscle_group: GROUP_NAMES[e.group]!, secondary_muscle_groups: [], is_custom: false }))
