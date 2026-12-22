import type { Figure } from '../art/look'
import { bossName } from './bosses'
import type { BuddiesView } from './buddies'
import { addDays, daysBetween, localDay } from './calendar'
import type { DareView } from './dares'
import { GYMS, ownerLine, type Place, placeAt, PRACTICE } from './gyms'
import { lineFor, type Moment, shortName, showWeight, type Unit } from './lines'
import type { FighterLook, LootPart } from './rewards'
import { RULES } from './rules'
import { scoreWeek } from './score'
import type { BossId, Crit, FightSetup, GameWorkout, MuscleGroup, WeekScore } from './types'

export interface FightView extends Place {
  /** Who he is: a boss, or the owner of a gym. */
  name: string
  setup: FightSetup; score: WeekScore; recovery: boolean; daysLeft: number; line: string; hint: string; canSwap: boolean
  /** True once the fight was won, even if the winning workout is deleted later. Screens use this, not `score.won`. */
  won: boolean
  /** The Monday his week begins, while he is early. Null once it has. */
  startsOn: string | null
  /** The Monday Recovery week can be used again. Null when it can be used now. */
  recoveryFrom: string | null
}
/** He cleared his gym if `won` and `clears`. */
export interface PastFight extends Place {
  weekStart: string; bossId: BossId; name: string; seed: number; won: boolean; replayed: boolean
  finisherTitle: string | null; finisher: Crit | null
}
export interface GameView {
  status: 'loading' | 'ready' | 'reconnect'; username: string; unit: 'kg' | 'lb'; excluded: MuscleGroup[]
  updatedAt: string | null; stale: boolean; fight: FightView | null; replay: PastFight[]; trophies: PastFight[]
  /** This week's boss, from the moment he falls until Monday. `fight` is then with the next one. */
  beaten: FightView | null
  /** The gym buddies of this week's boss. */
  buddies: BuddiesView | null
  /** This week's, also when the next boss is on stage already. */
  dare: DareView | null
  /** The last finished week, won or not. */
  lastFight: PastFight | null
  fighter: {
    figure: Figure; look: FighterLook; wins: number; title: string; next: { title: string; wins: number } | null
    /** `from` is the buddy who left it, or null for a boss. */
    loot: (LootPart & { worn: boolean; from: string | null })[]
  }
}
export interface ViewOptions {
  recovery: boolean; now: Date; unit: Unit; swapped: boolean; wonAt: Date | null; recoveryFrom: string | null
  /** How many bosses had fallen before this fight. */
  wins: number
}
/** Who is fought where. An owner stands in for the boss, whose health and weak spot he has. */
export const foeName = (setup: FightSetup, owner: number | null) => (owner === null ? bossName(setup) : GYMS[owner]!.owner!)

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
/** What the armour bar counts. */
export function goalLabel({ weak, goal }: FightSetup) {
  if (goal?.type === 'workouts' || !weak) return 'workouts'
  if (weak.type === 'group') return `${weak.group === 'legs' ? 'leg' : weak.group} sets`
  return `${goal?.type === 'lighterSets' ? 'lighter sets' : 'sets'} of ${shortName(weak.title)}`
}

/** "Bench Press 80 kg × 9" */
export function critText({ title, kg, reps, seconds }: Crit, unit: Unit) {
  const amount = seconds ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : reps
  const weight = kg ? `${showWeight(kg, unit)} × ` : ''
  return `${shortName(title)} ${weight}${amount}${!kg && !seconds ? (reps === 1 ? ' rep' : ' reps') : ''}`
}

const GETS_AWAY = 'He will probably get away this week. That costs you nothing.'

function weakSets(setup: FightSetup, n: number, unit: Unit) {
  const { weak, goal } = setup
  if (weak?.type === 'group') return count(n, `${weak.group === 'legs' ? 'leg' : weak.group} set`)
  const name = `${count(n, 'set')} of ${shortName(weak?.title ?? '')}`
  return goal?.type === 'lighterSets' ? `${name} under ${showWeight(goal.belowKg, unit)}, ${goal.minReps} reps or more` : name
}

/** Sets still needed, or null if the days left cannot give them. Critical hits and rest bonuses would only make it less. */
function setsNeeded(setup: FightSetup, score: WeekScore, daysLeft: number) {
  const { setLimit: limit, weak } = setup
  const left = score.goal && !score.goal.broken ? score.goal.need - score.goal.have : 0
  const today = score.days.at(-1)?.sets ?? { weak: 0, other: 0 }

  if (daysLeft === 1) {
    const worth = (w: number, other: number) => w * RULES.weakSet + Math.min(limit - w, other) * RULES.set
    const before = score.fullDamage - worth(today.weak, today.other)
    for (let w = left; w <= (weak ? limit - today.weak : 0); w++) for (let other = 0; other <= limit; other++) {
      if (before + worth(today.weak + w, today.other + other) >= score.health) return { weak: w, other, oneWorkout: true }
    }
    return null
  }

  const room = (daysLeft - 1) * limit + Math.max(0, limit - today.weak - today.other)
  let w = left
  let other = Math.max(0, Math.ceil((score.health - score.fullDamage - left * RULES.weakSet) / RULES.set))
  const tooMany = w + other - room
  if (tooMany > 0) {
    // one weak-spot set does the work of two others
    if (!weak || tooMany * 2 > other) return null
    w += tooMany
    other -= tooMany * 2
  }
  return { weak: w, other, oneWorkout: w + other <= limit }
}

/** Never asks for a workout: the days before Monday are for resting too. */
function earlyHint({ headStart }: WeekScore) {
  if (headStart?.full) return 'That’s all he takes before Monday. Enjoy the rest.'
  if (headStart?.damage) return 'That’s a head start. His week begins on Monday.'
  return 'He’s early. A workout before Monday gives you a head start, and rest costs nothing.'
}

function hintFor(setup: FightSetup, score: WeekScore, daysLeft: number, unit: Unit) {
  const trainedToday = score.days.at(-1)?.rest === false
  if (score.goal && !score.goal.broken && setup.goal?.type === 'workouts') {
    const sets = Math.max(0, Math.ceil((score.health - score.fullDamage) / RULES.set))
    const workouts = Math.max(score.goal.need - score.goal.have, Math.ceil(sets / setup.setLimit))
    if (workouts > daysLeft - (trainedToday ? 1 : 0)) return GETS_AWAY
    const amount = sets <= workouts ? '' : workouts === 1 ? ` with ${sets} sets` : ` with ${sets} sets between them`
    return `To win: ${count(workouts, 'more workout')}${amount}.`
  }
  const need = setsNeeded(setup, score, daysLeft)
  if (!need) return GETS_AWAY
  const parts = need.weak
    ? [weakSets(setup, need.weak, unit), ...(need.other ? [count(need.other, 'other set')] : [])]
    : [count(need.other, 'more set')]
  return `To win: ${parts.join(' and ')}.${need.oneWorkout ? ' One workout can do it.' : ''}`
}

/** Everything the fight screen shows. `workouts` must include the 28 days before the fight. */
export function toFightView(setup: FightSetup, workouts: GameWorkout[], { recovery, now, unit, swapped, wonAt, recoveryFrom, wins }: ViewOptions): FightView {
  const score = scoreWeek(setup, workouts, { recovery, now })
  const today = localDay(now.toISOString(), setup.timeZone)
  const daysLeft = Math.min(7, Math.max(0, daysBetween(today, addDays(setup.weekStart, 7))))
  const won = wonAt !== null || score.won
  const startsOn = today < setup.weekStart ? setup.weekStart : null
  const logged = score.days.reduce((n, d) => n + d.workouts.length, 0)
  const moment: Moment = won ? 'defeated' : !daysLeft ? 'escaped' : score.goal?.broken ? 'armourBroken' : score.damage ? 'hit' : 'ready'
  const salt = moment === 'ready' ? score.days.length : logged
  const place = placeAt(wins)
  return {
    setup, score, recovery, daysLeft, won, startsOn, recoveryFrom, ...place, name: foeName(setup, place.owner),
    line: place.owner === null ? lineFor(setup, moment, salt, unit) : ownerLine(place.owner, moment, setup.seed + salt),
    hint: won ? 'Beaten. The next boss is on his way.' : startsOn ? earlyHint(score) : daysLeft ? hintFor(setup, score, daysLeft, unit) : 'He got away. That costs you nothing.',
    canSwap: !swapped && !won && daysLeft > 0 && setup.bossId !== 'past' && setup.bossId !== 'gymtimidator',
  }
}

export function toPastFight(setup: FightSetup, score: WeekScore, { won, replayed, wins }: { won: boolean; replayed: boolean; wins: number }): PastFight {
  const place = replayed ? PRACTICE : placeAt(wins)
  const last = won ? score.days.flatMap(d => d.workouts).find(w => w.id === score.finisherId) : undefined
  return {
    weekStart: setup.weekStart, bossId: setup.bossId, name: foeName(setup, place.owner), seed: setup.seed, won, replayed, ...place,
    finisherTitle: last?.title ?? null, finisher: last?.crits[0] ?? null,
  }
}
