export type MuscleGroup = 'legs' | 'back' | 'chest' | 'shoulders' | 'arms' | 'core' | 'other'
export type ExerciseKind = 'weighted' | 'bodyweight' | 'assisted' | 'timed' | 'cardio' | 'other'

/** One working set. `kg` is added weight, or help from the machine for assisted exercises. */
export interface GameSet { kg: number | null; reps: number | null; seconds: number | null }
export interface GameExercise { templateId: string; title: string; group: MuscleGroup; kind: ExerciseKind; sets: GameSet[] }
export interface GameWorkout { id: string; title: string; startedAt: string; exercises: GameExercise[] }
export interface TemplateInfo { id: string; group: MuscleGroup; kind: ExerciseKind }
