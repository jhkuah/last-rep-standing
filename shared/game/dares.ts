import { buildBuddy, DARE_PRIZES, type Figure } from '../art/look'
import type { GearSlot } from '../art/parts'
import { hashSeed } from './bosses'
import { buddyAt } from './buddies'
import { addDays, daysBetween, localDay } from './calendar'
import { type ExerciseLog, habitsBefore, lowerMedian } from './habits'
import { shortName, showWeight, type Unit } from './lines'
import type { LootPart } from './rewards'
import { workoutsBetween } from './score'
import type { FightSetup, GameWorkout, MuscleGroup } from './types'

/** The number of the gym buddy who dares. At most seven fight in a week. */
export const DARE = 8
export const DARE_KINDS = ['rest', 'revisit', 'warmup', 'lighter', 'least'] as const
export type DareKind = (typeof DARE_KINDS)[number]

/** What to do. None of it is heavier, more sets than usual or more days. */
export type DareTask =
  | { kind: 'rest' }
  | { kind: 'revisit'; templateId: string; title: string; daysSince: number }
  | { kind: 'warmup' }
  | { kind: 'lighter'; templateId: string; title: string; belowKg: number; minReps: number }
  | { kind: 'least'; group: MuscleGroup }
/** `gym` is where the one who dares trains. The prize stays the same when the task is swapped. */
export type Dare = DareTask & { gym: number; prize: { slot: GearSlot; part: string } }

const WINDOW = 28
/** Someone with fewer weeks than this is still new to us, so we cannot say what is usual. */
const KNOWN_WEEKS = 3
const TIMES = 3
const HEAVY_REPS = 8
const LONG_REPS = 12
const EXTRA_REPS = 3
const LEAST_SETS = 2
const MUSCLES: MuscleGroup[] = ['legs', 'back', 'chest', 'shoulders', 'arms', 'core']
/** Prizes without a colour of their own. A second one would look the same. */
const ALWAYS_GOLD = ['ring', 'goldbelt', 'cup']

export interface DareContext {
  workouts: GameWorkout[]
  /** This week's fight. Its weak spot is never dared, because the boss already asks for it. */
  setup: FightSetup
  excluded: MuscleGroup[]; seedKey: string
  /** Last week's kind, to have another one now. */
  previous: DareKind | null
}
const seedOf = ({ seedKey, setup }: DareContext) => hashSeed(`${seedKey}${setup.weekStart}dare`)

/** There is a first pair of days without a workout. `days` are in order. */
const restsTwice = (days: string[], trained: Set<string>) => days.some((day, i) => i > 0 && !trained.has(day) && !trained.has(days[i - 1]!))
const daysFrom = (start: string, count = 7) => Array.from({ length: count }, (_, i) => addDays(start, i))

/** Null when nothing heavy was lifted. */
function warmedUp({ exercises }: GameWorkout): boolean | null {
  const heavy = exercises.filter(e => e.kind === 'weighted' && e.sets.some(s => s.kg && s.reps && s.reps <= HEAVY_REPS))
  return heavy.length ? heavy.every(e => e.warmups) : null
}

/** Every dare that suits this lifter's last weeks, at most one of each kind. Uses only workouts before the week. */
export function fittingDares({ workouts, setup, excluded, ...c }: DareContext): DareTask[] {
  const { weekStart, timeZone, weak, goal } = setup
  const h = habitsBefore(workouts, weekStart, timeZone)
  if (h.activeWeeks < KNOWN_WEEKS) return [{ kind: 'rest' }]

  const from = addDays(weekStart, -WINDOW)
  const recent = workoutsBetween(workouts, from, addDays(weekStart, -1), timeZone)
  const open = (group: MuscleGroup) => !excluded.includes(group) && !(weak?.type === 'group' && weak.group === group)
  const usable = h.exercises.filter(e => e.kind !== 'cardio' && open(e.group) && !(weak?.type === 'exercise' && weak.templateId === e.templateId))
  /** One of the three done most often. */
  const oneOf = <T>(all: (T & { times: number; templateId: string })[]) => {
    const most = all.sort((a, b) => b.times - a.times || (a.templateId < b.templateId ? -1 : 1)).slice(0, 3)
    return most[(seedOf({ workouts, setup, excluded, ...c }) >>> 8) % most.length]
  }
  const fits: DareTask[] = []

  const trained = new Set(recent.map(w => w.day))
  const restless = [0, 1, 2, 3].filter(week => !restsTwice(daysFrom(addDays(from, week * 7)), trained))
  if (restless.length >= 2) fits.push({ kind: 'rest' })

  const old = oneOf(usable.map(e => ({ ...e, times: e.sessions.length, daysSince: daysBetween(e.sessions.at(-1)!.day, weekStart) })).filter(e => e.times >= TIMES && e.daysSince > WINDOW))
  if (old) fits.push({ kind: 'revisit', templateId: old.templateId, title: old.title, daysSince: old.daysSince })

  const warm = recent.map(w => warmedUp(w.workout))
  if (warm.includes(false) && !warm.includes(true)) fits.push({ kind: 'warmup' })

  const steady = goal?.type === 'lighterSets' ? undefined : oneOf(usable.flatMap(e => usual(e, from)))
  if (steady) fits.push({ kind: 'lighter', templateId: steady.templateId, title: steady.title, belowKg: steady.kg, minReps: steady.reps + EXTRA_REPS })

  const sets = MUSCLES.filter(g => !excluded.includes(g)).map(group => ({ group, count: h.setCount(WINDOW, group) }))
  const average = sets.reduce((sum, s) => sum + s.count, 0) / sets.length
  const [quiet] = sets.filter(s => open(s.group) && s.count < average / 2).sort((a, b) => a.count - b.count)
  if (quiet) fits.push({ kind: 'least', group: quiet.group })
  return fits
}

/** The weight and reps an exercise usually gets, unless lighter and longer sets are among them already. */
function usual({ templateId, title, kind, sessions }: ExerciseLog, from: string) {
  const recent = sessions.filter(s => s.day >= from)
  const sets = recent.flatMap(s => s.sets).filter(s => s.kg && s.reps)
  if (kind !== 'weighted' || recent.length < TIMES || !sets.length) return []
  const kg = lowerMedian(sets.map(s => s.kg!))
  const reps = lowerMedian(sets.map(s => s.reps!))
  if (reps > LONG_REPS || sets.some(s => s.kg! < kg && s.reps! >= reps + EXTRA_REPS)) return []
  return [{ templateId, title, times: recent.length, kg, reps }]
}

/** Two days off suit everyone, so rest is always there when nothing else fits. */
function choose(c: DareContext, not: DareKind | null): DareTask {
  const fits = fittingDares(c)
  const others = fits.filter(d => d.kind !== not)
  return others.length ? others[seedOf(c) % others.length]! : { kind: 'rest' }
}

/** The dare for one week. The same week and lifter always give the same one. */
export function createDare(c: DareContext, gym: number, owned: LootPart[]): Dare {
  const has = ([slot, part]: readonly [GearSlot, string]) => owned.some(o => o.slot === slot && o.part === part)
  const earlier = DARE_PRIZES.slice(0, gym).flat()
  const choices = [DARE_PRIZES[gym]!.filter(p => !has(p)), earlier.filter(p => !has(p)), [...earlier, ...DARE_PRIZES[gym]!].filter(([, part]) => !ALWAYS_GOLD.includes(part))].find(list => list.length)!
  const [slot, part] = choices[(seedOf(c) >>> 4) % choices.length]!
  return { ...choose(c, c.previous), gym, prize: { slot, part } }
}

/** Another kind of dare for the same prize, or null when there is none. */
export function swapDare({ kind, gym, prize }: Dare, c: DareContext): Dare | null {
  const other = choose(c, kind)
  return other.kind === kind ? null : { ...other, gym, prize }
}

/** Whether this week's workouts do it. `until` is the last moment we know everything about: a day after it may not have been free. */
export function dareDone(dare: Dare, workouts: GameWorkout[], { setup, until }: { setup: FightSetup; until: Date }): boolean {
  const { weekStart, timeZone } = setup
  const week = workoutsBetween(workouts, weekStart, addDays(weekStart, 6), timeZone)
  const exercises = week.flatMap(w => w.workout.exercises)
  switch (dare.kind) {
    case 'rest': {
      const today = localDay(until.toISOString(), timeZone)
      return restsTwice(daysFrom(weekStart).filter(day => day < today), new Set(week.map(w => w.day)))
    }
    case 'revisit': return exercises.some(e => e.templateId === dare.templateId && e.sets.length)
    case 'warmup': return week.some(w => warmedUp(w.workout))
    case 'lighter': return exercises.some(e => e.templateId === dare.templateId && e.sets.some(s => s.kg !== null && s.kg < dare.belowKg && (s.reps ?? 0) >= dare.minReps))
    case 'least': return exercises.filter(e => e.group === dare.group).reduce((n, e) => n + e.sets.length, 0) >= LEAST_SETS
  }
}

/** The muscle a dare trains, if it is about one. */
export const dareGroup = (dare: Dare, groupOf: (templateId: string) => MuscleGroup | undefined) =>
  (dare.kind === 'least' ? dare.group : 'templateId' in dare ? groupOf(dare.templateId) : undefined)

/** `seed` is the one for all of the week's gym buddies. */
export const pickDareLoot = ({ weekStart, bossId }: FightSetup, { gym, prize }: Dare, seed: number): LootPart =>
  ({ weekStart, bossId, buddy: DARE, ...prize, print: null, colours: buildBuddy(buddyAt(seed, DARE, gym).seed, gym).colours })

export const DARE_LINES: Record<DareKind | 'done', string[]> = {
  rest: ['I dare you to do nothing. Twice. In a row.', 'The sofa is equipment too. Show me your form.', 'Muscles grow lying down. Let’s see you grow.'],
  revisit: ['Somebody’s been asking after you. It has handles.', 'An old friend of yours is gathering dust over there.', 'Remember this one? It remembers you.'],
  warmup: ['Cold bar, cold lifter. Let’s fix one of those.', 'I bet you can’t wait two minutes for the main event.', 'Even my van needs a warm-up. Do as the van does.'],
  lighter: ['Leave some plates on the rack. I dare you.', 'Light bar, long set. Tell me about it after rep ten.', 'Nobody will look. I’ll make sure of it.'],
  least: ['One of your muscles just waved at me. It looked lonely.', 'There’s a quiet corner of you I’d like to hear from.', 'I asked your muscles for a group photo. One was new to me.'],
  done: ['Fair’s fair. It’s yours.', 'I really thought I’d get to keep that.', 'Take it. It looks better on you. Don’t tell anyone.'],
}

export interface DareView {
  gym: number; name: string; figure: Figure; prize: Dare['prize']
  line: string; /** What to do, in plain words. */ task: string
  done: boolean; canSwap: boolean
}
const PLURAL: MuscleGroup[] = ['legs', 'shoulders', 'arms']

function taskText(dare: Dare, unit: Unit): string {
  switch (dare.kind) {
    case 'rest': return 'Take two days off in a row this week. They count once both are over.'
    case 'revisit': return `Do one set of ${shortName(dare.title)}. The last one was ${Math.floor(dare.daysSince / 7)} weeks ago.`
    case 'warmup': return `In one workout, log a warm-up set before every lift of ${HEAVY_REPS} reps or fewer.`
    case 'lighter': return `Do one set of ${shortName(dare.title)} lighter than your usual ${showWeight(dare.belowKg, unit)}, for ${dare.minReps} reps or more.`
    case 'least': return `Do ${LEAST_SETS} sets for your ${dare.group}. ${PLURAL.includes(dare.group) ? 'They' : 'It'} had little work in the last 4 weeks.`
  }
}

export function dareView(dare: Dare, { seed, unit, done, canSwap }: { seed: number; unit: Unit; done: boolean; canSwap: boolean }): DareView {
  const { gym, prize } = dare
  const buddy = buddyAt(seed, DARE, gym)
  const figure = buildBuddy(buddy.seed, gym)
  const lines = DARE_LINES[done ? 'done' : dare.kind]
  return {
    gym, name: buddy.name, figure: { ...figure, parts: { ...figure.parts, [prize.slot]: prize.part } }, prize,
    line: lines[buddy.seed % lines.length]!, task: taskText(dare, unit), done, canSwap: canSwap && !done,
  }
}
