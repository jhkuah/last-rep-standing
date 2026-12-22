export type MuscleGroup = 'legs' | 'back' | 'chest' | 'shoulders' | 'arms' | 'core' | 'other'
export type ExerciseKind = 'weighted' | 'bodyweight' | 'assisted' | 'timed' | 'cardio' | 'other'

/** One working set. `kg` is added weight, or help from the machine for assisted exercises. */
export interface GameSet { kg: number | null; reps: number | null; seconds: number | null }
/** `sets` are working sets. `warmups` counts the warm-up sets before the first of them, if there were any. */
export interface GameExercise { templateId: string; title: string; group: MuscleGroup; kind: ExerciseKind; sets: GameSet[]; warmups?: number }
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
  /** Set when he came early: the start of the workout that beat the boss before him. Later ones give a head start. */
  arrived?: string
}

export interface Crit { title: string; kg: number | null; reps: number | null; seconds: number | null }
export interface WorkoutScore { id: string; title: string; damage: number; crits: Crit[] }
/** `rest` means no training was logged that day. Today can still change. `sets` are those that count within the daily limit. */
export interface DayScore { day: string; rest: boolean; damage: number; workouts: WorkoutScore[]; sets: { weak: number; other: number }; /** Damage before armour. */ full: number }
/** What workouts from before his week took off a boss who came early. `full` means more would not count. */
export interface HeadStart { damage: number; byWorkout: Record<string, number>; full: boolean }
export interface WeekScore {
  /** Every day of the week up to today. */
  days: DayScore[]; /** The week has ended. */ over: boolean; /** Before armour. Both include the head start. */ fullDamage: number; damage: number; health: number; healthLeft: number
  headStart: HeadStart | null
  goal: { need: number; have: number; broken: boolean } | null; won: boolean; finisherId: string | null
}
