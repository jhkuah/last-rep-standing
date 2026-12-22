export type MuscleGroup = 'legs' | 'back' | 'chest' | 'shoulders' | 'arms' | 'core' | 'other'
export type ExerciseKind = 'weighted' | 'bodyweight' | 'assisted' | 'timed' | 'cardio' | 'other'

/** One working set. `kg` is added weight, or help from the machine for assisted exercises. */
export interface GameSet { kg: number | null; reps: number | null; seconds: number | null }
export interface GameExercise { templateId: string; title: string; group: MuscleGroup; kind: ExerciseKind; sets: GameSet[] }
export interface GameWorkout { id: string; title: string; startedAt: string; exercises: GameExercise[] }
export interface TemplateInfo { id: string; group: MuscleGroup; kind: ExerciseKind }

export type BossId = 'gymtimidator' | 'winkle' | 'dodger' | 'benchula' | 'ghost' | 'plateaupus' | 'snowman' | 'past'
export type WeakSpot = { type: 'group'; group: MuscleGroup } | { type: 'exercise'; templateId: string; title: string } | null
export type Goal = { type: 'sets'; need: number } | { type: 'workouts'; need: number }
  | { type: 'lighterSets'; need: number; minReps: number; belowKg: number } | null

/** A fight as it was when it began. Only damage is worked out again later. */
export interface FightSetup {
  bossId: BossId; weekStart: string; timeZone: string; weak: WeakSpot; goal: Goal
  health: number; setLimit: number; seed: number; facts: Record<string, string | number | null>
}

export interface Crit { title: string; kg: number | null; reps: number | null; seconds: number | null }
export interface WorkoutScore { id: string; title: string; damage: number; crits: Crit[] }
/** `rest` means no training was logged that day. Today can still change. `sets` are those that count within the daily limit. */
export interface DayScore { day: string; rest: boolean; damage: number; workouts: WorkoutScore[]; sets: { weak: number; other: number }; /** Damage before armour. */ full: number }
export interface WeekScore {
  /** Every day of the week up to today. */
  days: DayScore[]; /** The week has ended. */ over: boolean; fullDamage: number; damage: number; health: number; healthLeft: number
  goal: { need: number; have: number; broken: boolean } | null; won: boolean; finisherId: string | null
}
