import { describe, expect, it } from 'vitest'
import { type HevySet, type HevyTemplate, type HevyWorkout, readTemplate, readWorkout } from '../../shared/game/read-hevy'

const template = (id: string, type: string, muscle: string): HevyTemplate =>
  ({ id, title: id, type, primary_muscle_group: muscle, secondary_muscle_groups: [], is_custom: false })
const set = (over: Partial<HevySet> = {}): HevySet =>
  ({ index: 0, type: 'normal', weight_kg: 60, reps: 8, distance_meters: null, duration_seconds: null, rpe: null, custom_metric: null, ...over })
const hevy = (...exercises: [string, HevySet[]][]): HevyWorkout => ({
  id: 'w1', title: 'Push day', description: '', routine_id: null, start_time: '2026-12-22T17:00:00+00:00', end_time: '2026-12-22T18:00:00+00:00',
  updated_at: '2026-12-22T18:00:00Z', created_at: '2026-12-22T18:00:00Z',
  exercises: exercises.map(([id, sets], index) => ({ index, title: id, notes: '', exercise_template_id: id, superset_id: null, sets })),
})
const templates = new Map([template('Squat', 'weight_reps', 'quadriceps'), template('Run', 'distance_duration', 'cardio'), template('Row machine', 'duration', 'cardio')]
  .map(t => [t.id, readTemplate(t)]))
const run = (seconds: number | null) => set({ weight_kg: null, reps: null, duration_seconds: seconds, distance_meters: 3000 })

describe('readTemplate', () => {
  it.each([
    ['quadriceps', 'legs'], ['hamstrings', 'legs'], ['glutes', 'legs'], ['calves', 'legs'], ['abductors', 'legs'], ['adductors', 'legs'],
    ['lats', 'back'], ['upper_back', 'back'], ['lower_back', 'back'], ['traps', 'back'], ['biceps', 'arms'], ['triceps', 'arms'], ['forearms', 'arms'],
    ['abdominals', 'core'], ['chest', 'chest'], ['shoulders', 'shoulders'], ['neck', 'other'], ['full_body', 'other'], ['something_new', 'other'],
  ])('puts %s in %s', (muscle, group) => expect(readTemplate(template('x', 'weight_reps', muscle)).group).toBe(group))

  it.each([
    ['weight_reps', 'chest', 'weighted'], ['reps_only', 'chest', 'bodyweight'], ['bodyweight_reps', 'lats', 'bodyweight'],
    // names the built-in exercises really use, which differ from Hevy's documentation
    ['bodyweight_weighted', 'lats', 'bodyweight'], ['bodyweight_assisted', 'lats', 'assisted'], ['short_distance_weight', 'full_body', 'other'], ['steps_duration', 'cardio', 'cardio'],
    ['bodyweight_assisted_reps', 'lats', 'assisted'], ['duration', 'abdominals', 'timed'], ['weight_duration', 'abdominals', 'timed'],
    ['distance_duration', 'other', 'cardio'], ['duration', 'cardio', 'cardio'], ['short_distance_weight', 'forearms', 'other'],
  ])('reads type %s for %s as %s', (type, muscle, kind) => expect(readTemplate(template('x', type, muscle)).kind).toBe(kind))
})

describe('readWorkout', () => {
  it('counts the warm-up sets that came before the work, for the dares', () => {
    const warm = set({ type: 'warmup' })
    const [squat, late, none, cardio] = readWorkout(hevy(['Squat', [warm, warm, set(), warm]], ['Squat', [set(), warm]], ['Squat', [set()]], ['Run', [{ ...run(600), type: 'warmup' }, run(600)]]), templates).exercises
    expect(squat!.warmups).toBe(2)
    for (const e of [late!, none!, cardio!]) expect(e).not.toHaveProperty('warmups')
  })
  it('drops warm-ups and keeps normal, failure and drop sets', () => {
    const w = readWorkout(hevy(['Squat', [set({ type: 'warmup', reps: 20 }), set({ reps: 8 }), set({ type: 'failure', reps: 7 }), set({ type: 'dropset', reps: 6 })]]), templates)
    expect(w.exercises[0]!.sets.map(s => s.reps)).toEqual([8, 7, 6])
    expect(w).toMatchObject({ id: 'w1', title: 'Push day', startedAt: '2026-12-22T17:00:00+00:00' })
    expect(w.exercises[0]).toMatchObject({ templateId: 'Squat', title: 'Squat', group: 'legs', kind: 'weighted' })
  })
  it('drops a set with no reps, time or distance', () => {
    const w = readWorkout(hevy(['Squat', [set({ reps: null }), set({ reps: 0 }), set({ reps: 5 })]]), templates)
    expect(w.exercises[0]!.sets).toEqual([{ kg: 60, reps: 5, seconds: null }])
  })
  it('keeps a weighted set whose weight is missing', () => {
    expect(readWorkout(hevy(['Squat', [set({ weight_kg: null })]]), templates).exercises[0]!.sets).toEqual([{ kg: null, reps: 8, seconds: null }])
  })
  it.each([[1900, 3], [18_000, 3], [600, 1], [599, 0], [null, 0]])('turns %s seconds of cardio into %i sets', (seconds, count) => {
    expect(readWorkout(hevy(['Run', [run(seconds)]]), templates).exercises[0]!.sets).toHaveLength(count)
  })
  it('caps cardio at 3 sets for the whole workout and adds short efforts together', () => {
    const count = (w: HevyWorkout) => readWorkout(w, templates).exercises.map(e => e.sets.length)
    expect(count(hevy(['Run', [run(1500)]], ['Row machine', [run(1500)]]))).toEqual([2, 1])
    expect(count(hevy(['Run', [run(300), run(300)]]))).toEqual([1])
  })
  it('treats an unknown exercise as other instead of failing', () => {
    expect(readWorkout(hevy(['Mystery', [set()]]), templates).exercises[0]).toMatchObject({ title: 'Mystery', group: 'other', kind: 'other', sets: [{ kg: 60, reps: 8, seconds: null }] })
  })
})
