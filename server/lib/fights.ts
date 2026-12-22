import { and, eq, isNull, or } from 'drizzle-orm'
import { type BossContext, canSwap, createFight, hashSeed } from '../../shared/game/bosses'
import { buddiesFor, buddyAt, buddySeedFor } from '../../shared/game/buddies'
import { addDays, localDay, weekEndsAt, weekStartOf } from '../../shared/game/calendar'
import { createDare, DARE, type Dare, type DareContext, dareDone, dareGroup, dareView, pickDareLoot, swapDare } from '../../shared/game/dares'
import { placeAt, PRACTICE } from '../../shared/game/gyms'
import { readWorkout } from '../../shared/game/read-hevy'
import { dress, fighterFigure, type FighterLook, type LootPart, pickBuddyLoot, pickLoot, startingLook, titleFor } from '../../shared/game/rewards'
import { RULES } from '../../shared/game/rules'
import { scoreWeek } from '../../shared/game/score'
import type { BossId, FightSetup, GameWorkout, MuscleGroup, TemplateInfo, WeekScore } from '../../shared/game/types'
import { foeName, type GameView, type PastFight, toFightView, toPastFight } from '../../shared/game/view'
import type { Db, Queries } from '../db/client'
import { fights, lifters, loot, templates, workouts } from '../db/schema'
import type { Config } from './config'
import { type HevyClient, LifterGoneError } from './hevy'

export interface Deps { db: Db; hevy: HevyClient; config: Config }
type Lifter = typeof lifters.$inferSelect
type Fight = typeof fights.$inferSelect

const REPLAY_WEEKS = 4
const LATE = 48 * 3_600_000

/** Runs `work` while no one else can change this lifter. Null when the lifter is gone. */
export function withLifter<T>(db: Db, lifterId: string, work: (tx: Queries, lifter: Lifter) => Promise<T>): Promise<T | null> {
  return db.transaction(async (tx) => {
    const [lifter] = await tx.select().from(lifters).where(eq(lifters.id, lifterId)).for('update')
    return lifter ? work(tx, lifter) : null
  })
}

/** The exercises known for this lifter: Hevy's own, then theirs. */
export async function knownExercises(q: Queries, lifterId: string) {
  const rows = await q.select().from(templates).where(or(isNull(templates.lifterId), eq(templates.lifterId, lifterId)))
  return new Map<string, TemplateInfo>(rows.sort((a, b) => Number(a.lifterId !== null) - Number(b.lifterId !== null)).map(t => [t.id, { id: t.id, group: t.muscleGroup, kind: t.kind }]))
}

async function load(q: Queries, lifter: Lifter) {
  const known = await knownExercises(q, lifter.id)
  const stored = await q.select({ data: workouts.data }).from(workouts).where(eq(workouts.lifterId, lifter.id))
  const saved = new Map(stored.map(({ data }) => [data.id, Date.parse(data.created_at)]))
  return {
    lifter, known, saved,
    workouts: stored.map(({ data }) => readWorkout(data, known)),
    fights: await q.select().from(fights).where(eq(fights.lifterId, lifter.id)).orderBy(fights.weekStart),
    loot: await q.select().from(loot).where(eq(loot.lifterId, lifter.id)).orderBy(loot.weekStart, loot.buddy),
  }
}
type Game = Awaited<ReturnType<typeof load>>

const currentWeek = (lifter: Lifter, now: Date) => weekStartOf(localDay(now.toISOString(), lifter.timeZone))
const isThisFight = (f: Fight) => and(eq(fights.lifterId, f.lifterId), eq(fights.weekStart, f.weekStart))
const toLoot = ({ weekStart, bossId, buddy, slot, part, print, colours }: typeof loot.$inferSelect): LootPart => ({ weekStart, bossId, buddy, slot, part, print, colours })

type Slot = Pick<FightSetup, 'weekStart' | 'timeZone' | 'arrived'>
function contextFor(game: Game, { weekStart, timeZone, arrived }: Slot, now: Date, skip: BossId[] = [], excluded = game.lifter.excluded): BossContext {
  const previousBossId = game.fights.find(f => f.weekStart === addDays(weekStart, -7))?.setup.bossId ?? null
  return { workouts: game.workouts, weekStart, timeZone, excluded, previousBossId, skip, seedKey: game.lifter.id, today: localDay(now.toISOString(), timeZone), arrived }
}

const inWeek = (game: Game, weekStart: string) => game.fights.find(f => f.weekStart === weekStart)
/** The boss on stage: this week's, or the next one once he has fallen. */
function onStage(game: Game, now: Date) {
  const thisWeek = currentWeek(game.lifter, now)
  const fight = inWeek(game, thisWeek)
  return (fight?.wonAt && inWeek(game, addDays(thisWeek, 7))) || fight
}

/** How many bosses had fallen before this one. It follows the order in which they fell, so a late win changes no fight that was won before it. */
function winsBefore(game: Game, fight: Fight): number {
  const { wonAt, weekStart } = fight
  return game.fights.filter((f) => {
    if (!f.wonAt || f.replayed || f === fight) return false
    const later = wonAt ? f.wonAt.getTime() - wonAt.getTime() : 0
    return later < 0 || (later === 0 && f.weekStart < weekStart)
  }).length
}
/** Where a fight is and who stands there. */
const placeOf = (game: Game, fight: Fight) => (fight.replayed ? PRACTICE : placeAt(winsBefore(game, fight)))

const giveLoot = (tx: Queries, game: Game, fight: Fight) => keep(tx, game, pickLoot(fight.setup, game.loot.map(toLoot), placeOf(game, fight).owner))

const buddySeed = (game: Game, weekStart: string) => buddySeedFor(game.lifter.id, weekStart)
const buddiesOf = (game: Game, fight: Fight, score: WeekScore, bossWon: boolean) =>
  buddiesFor(fight.setup, score, { recovery: fight.recovery, bossWon, seed: buddySeed(game, fight.weekStart), gym: placeOf(game, fight).gym })

/** One part for each buddy who fell, once. */
async function giveBuddyLoot(tx: Queries, game: Game, fight: Fight, score: WeekScore) {
  for (const buddy of buddiesOf(game, fight, score, score.won).beaten) {
    if (game.loot.some(l => l.weekStart === fight.weekStart && l.buddy === buddy.number)) continue
    await keep(tx, game, pickBuddyLoot(fight.setup, buddy, game.loot.map(toLoot)))
  }
}

async function keep(tx: Queries, game: Game, part: LootPart) {
  const added = await tx.insert(loot).values({ lifterId: game.lifter.id, ...part }).onConflictDoNothing().returning()
  game.loot.push(...added)
}

const endOf = ({ setup }: Fight) => weekEndsAt(setup.weekStart, setup.timeZone).getTime()
/** Workouts saved in time. A replayed week happened before we were here, so there is no deadline for its workouts. */
const countedFor = (game: Game, fight: Fight): GameWorkout[] =>
  fight.replayed ? game.workouts : game.workouts.filter(w => !(game.saved.get(w.id)! > endOf(fight) + LATE))

const dareContext = (game: Game, { setup, weekStart }: Fight, excluded = game.lifter.excluded): DareContext => ({
  workouts: game.workouts, setup, excluded, seedKey: game.lifter.id, previous: inWeek(game, addDays(weekStart, -7))?.dare?.kind ?? null,
})
/** One gym buddy dares the lifter to something each week, from the day it begins. */
async function bringDare(tx: Queries, game: Game, now: Date) {
  const fight = inWeek(game, currentWeek(game.lifter, now))
  if (!fight || fight.replayed || fight.dare) return
  const dare = createDare(dareContext(game, fight), placeOf(game, fight).gym, game.loot.map(toLoot))
  await tx.update(fights).set({ dare }).where(isThisFight(fight))
  fight.dare = dare
}
/** Whether the dare of an open fight is done now. A day without workouts only counts once Hevy has told us about it. */
async function settleDare(tx: Queries, game: Game, fight: Fight, counted: GameWorkout[], now: Date): Promise<Partial<Fight>> {
  const { dare, setup } = fight
  const until = new Date(Math.min(now.getTime(), game.lifter.syncedAt!.getTime()))
  if (!dare || fight.dareDoneAt || !dareDone(dare, counted, { setup, until })) return {}
  await keep(tx, game, pickDareLoot(setup, dare, buddySeed(game, fight.weekStart)))
  return { dareDoneAt: now }
}

/** Works out one open fight again. Returns whether this is the moment it was won. */
async function settle(tx: Queries, game: Game, fight: Fight, now: Date): Promise<boolean> {
  const { setup } = fight
  const over = endOf(fight)
  const counted = countedFor(game, fight)
  const score = scoreWeek(setup, counted, { recovery: fight.recovery, now })
  if (!fight.replayed) await giveBuddyLoot(tx, game, fight, score)
  const justWon = score.won && !fight.wonAt
  const change = await settleDare(tx, game, fight, counted, now)
  if (justWon) change.wonAt = fight.replayed ? new Date(over) : now
  if (score.won) {
    const { finisherTitle, finisher } = toPastFight(setup, score, { won: true, replayed: fight.replayed, wins: 0 })
    change.result = { finisherTitle, finisher }
  }
  if (fight.replayed || now.getTime() >= over + LATE) change.closedAt = now
  if (Object.keys(change).length) await tx.update(fights).set(change).where(isThisFight(fight))
  Object.assign(fight, change)
  return justWon
}

async function addFight(tx: Queries, game: Game, slot: Slot, now: Date) {
  const { id, connectedAt } = game.lifter
  const [fight] = await tx.insert(fights).values({
    lifterId: id, weekStart: slot.weekStart, setup: createFight(contextFor(game, slot, now)),
    replayed: weekEndsAt(slot.weekStart, slot.timeZone) <= connectedAt,
  }).returning()
  game.fights.push(fight!)
}

/** Once this week's boss has fallen, next week's comes at once. */
async function bringNextBoss(tx: Queries, game: Game, now: Date) {
  const { timeZone } = game.lifter
  const thisWeek = currentWeek(game.lifter, now)
  const weekStart = addDays(thisWeek, 7)
  const fallen = inWeek(game, thisWeek)
  if (!fallen?.wonAt || inWeek(game, weekStart)) return
  const { finisherId } = scoreWeek(fallen.setup, countedFor(game, fallen), { recovery: fallen.recovery, now })
  // the winning workout may be deleted by now
  const arrived = game.workouts.find(w => w.id === finisherId)?.startedAt ?? fallen.wonAt.toISOString()
  await addFight(tx, game, { weekStart, timeZone, arrived }, now)
}

/** Creates the weeks that are missing and works out every fight that is still open. */
async function bringUpToDate(tx: Queries, game: Game, now: Date) {
  const { lifter } = game
  const thisWeek = currentWeek(lifter, now)
  const last = game.fights.at(-1)?.weekStart
  const earliest = addDays(thisWeek, -7 * REPLAY_WEEKS)
  for (let week = last && last >= earliest ? addDays(last, 7) : earliest; week <= thisWeek; week = addDays(week, 7)) {
    await addFight(tx, game, { weekStart: week, timeZone: lifter.timeZone }, now)
  }

  await bringDare(tx, game, now)
  const open = game.fights.filter(f => !f.closedAt)
  const replayedWins: Fight[] = []
  for (const fight of open.filter(f => f.replayed)) if (await settle(tx, game, fight, now)) replayedWins.push(fight)
  const latest = replayedWins.at(-1)
  if (latest) await giveLoot(tx, game, latest)
  for (const fight of open.filter(f => !f.replayed)) if (await settle(tx, game, fight, now)) await giveLoot(tx, game, fight)
  await bringNextBoss(tx, game, now)
}

export async function updateFights({ db }: Deps, lifterId: string, now: Date): Promise<void> {
  await withLifter(db, lifterId, async (tx, lifter) => {
    if (lifter.syncedAt) await bringUpToDate(tx, await load(tx, lifter), now)
  })
}

/** Runs `change` on the fight with the boss on stage if it can still change, then works it out again. */
async function changeFight({ db }: Deps, lifterId: string, now: Date, change: (tx: Queries, game: Game, fight: Fight) => Promise<Partial<Fight> | null>): Promise<boolean> {
  const done = await withLifter(db, lifterId, async (tx, lifter) => {
    if (!lifter.syncedAt) return false
    const game = await load(tx, lifter)
    await bringUpToDate(tx, game, now)
    const fight = onStage(game, now)
    if (!fight || fight.wonAt) return false
    const changed = await change(tx, game, fight)
    if (!changed) return false
    await tx.update(fights).set(changed).where(isThisFight(fight))
    Object.assign(fight, changed)
    if (await settle(tx, game, fight, now)) {
      await giveLoot(tx, game, fight)
      await bringNextBoss(tx, game, now)
    }
    return true
  })
  return done ?? false
}

/** Another boss for the week, once. */
export const swapBoss = (deps: Deps, lifterId: string, now: Date): Promise<boolean> => changeFight(deps, lifterId, now, async (_, game, fight) => {
  const { setup } = fight
  if (fight.swapped || !canSwap(contextFor(game, setup, now), setup.bossId)) return null
  return { swapped: true, setup: createFight(contextFor(game, setup, now, [setup.bossId])) }
})

/** Runs `change` on this week's dare if it is not done yet. */
async function changeDare({ db }: Deps, lifterId: string, now: Date, change: (game: Game, fight: Fight, dare: Dare) => Partial<Fight> | null): Promise<boolean> {
  const done = await withLifter(db, lifterId, async (tx, lifter) => {
    if (!lifter.syncedAt) return false
    const game = await load(tx, lifter)
    await bringUpToDate(tx, game, now)
    const fight = inWeek(game, currentWeek(lifter, now))
    const changed = fight?.dare && !fight.dareDoneAt ? change(game, fight, fight.dare) : null
    if (!changed) return false
    await tx.update(fights).set(changed).where(isThisFight(fight!))
    Object.assign(fight!, changed)
    // it may be done already
    await settle(tx, game, fight!, now)
    return true
  })
  return done ?? false
}

/** Another dare for the week, once. */
export const swapWeeklyDare = (deps: Deps, lifterId: string, now: Date): Promise<boolean> => changeDare(deps, lifterId, now, (game, fight, old) => {
  const dare = fight.dareSwapped ? null : swapDare(old, dareContext(game, fight))
  return dare && { dare, dareSwapped: true }
})

/** The Monday Recovery week can be used again, or null when it is free this week. */
function recoveryFrom(all: Fight[], weekStart: string): string | null {
  const used = all.findLast(f => f.recovery && f.weekStart < weekStart)
  const free = used && addDays(used.weekStart, 7 * RULES.recoveryEvery)
  return free && free > weekStart ? free : null
}

/** Switching it off before the boss falls gives it back. */
export const setRecovery = (deps: Deps, lifterId: string, on: boolean, now: Date): Promise<boolean> =>
  changeFight(deps, lifterId, now, async (_, game, fight) => (on && recoveryFrom(game.fights, fight.weekStart) ? null : { recovery: on }))

/** Leaves muscles out of the game. A boss with that weak spot is replaced at once, and so is a dare about it, without using the swap. */
export async function setExcluded(deps: Deps, lifterId: string, groups: MuscleGroup[], now: Date): Promise<void> {
  await deps.db.update(lifters).set({ excluded: groups }).where(eq(lifters.id, lifterId))
  await changeFight(deps, lifterId, now, async (_, game, fight) => {
    const { setup } = fight
    const { weak } = setup
    const group = weak?.type === 'group' ? weak.group : weak ? game.known.get(weak.templateId)?.group : undefined
    if (!group || !groups.includes(group)) return null
    // the boss that was swapped away this week stays away
    const skip = fight.swapped ? [createFight(contextFor(game, setup, now, [], [])).bossId] : []
    return { setup: createFight(contextFor(game, setup, now, skip)) }
  })
  await changeDare(deps, lifterId, now, (game, fight, old) => {
    const group = dareGroup(old, id => game.known.get(id)?.group)
    const dare = group && groups.includes(group) ? swapDare(old, dareContext(game, fight)) : null
    return dare && { dare }
  })
}

/** Wearing a part takes off any other in the same place. `buddy` is 0 for the part the boss left. */
export async function wearLoot({ db }: Deps, lifterId: string, weekStart: string, on: boolean, buddy = 0): Promise<boolean> {
  const done = await withLifter(db, lifterId, async (tx) => {
    const mine = and(eq(loot.lifterId, lifterId), eq(loot.weekStart, weekStart), eq(loot.buddy, buddy))
    const [part] = await tx.select({ slot: loot.slot }).from(loot).where(mine)
    if (!part) return false
    if (on) await tx.update(loot).set({ worn: false }).where(and(eq(loot.lifterId, lifterId), eq(loot.slot, part.slot)))
    await tx.update(loot).set({ worn: on }).where(mine)
    return true
  })
  return done ?? false
}

export async function setLook({ db }: Deps, lifterId: string, look: FighterLook): Promise<void> {
  await db.update(lifters).set({ fighter: look }).where(eq(lifters.id, lifterId))
}
export async function setUnit({ db }: Deps, lifterId: string, unit: 'kg' | 'lb'): Promise<void> {
  await db.update(lifters).set({ unit }).where(eq(lifters.id, lifterId))
}

function toPast(game: Game, fight: Fight): PastFight {
  const { setup, wonAt, replayed, result } = fight
  const place = placeOf(game, fight)
  return {
    weekStart: setup.weekStart, bossId: setup.bossId, name: foeName(setup, place.owner), seed: setup.seed, won: wonAt !== null, replayed, ...place,
    finisherTitle: result?.finisherTitle ?? null, finisher: result?.finisher ?? null,
  }
}

export async function gameView(deps: Deps, lifterId: string, now: Date): Promise<GameView> {
  const read = async () => {
    const [lifter] = await deps.db.select().from(lifters).where(eq(lifters.id, lifterId))
    if (!lifter) throw new LifterGoneError('This lifter has disconnected')
    return load(deps.db, lifter)
  }
  let game = await read()
  const thisWeek = currentWeek(game.lifter, now)
  const status = game.lifter.reconnectSince ? 'reconnect' : game.lifter.syncedAt ? 'ready' : 'loading'
  const stage = onStage(game, now)
  if (status === 'ready' && (!stage || stage.wonAt || !inWeek(game, thisWeek)?.dare)) {
    // a new week began since the last sync, or he fell when no one came early yet
    await updateFights(deps, lifterId, now)
    game = await read()
  }

  const { lifter } = game
  const thisWeeks = inWeek(game, thisWeek)
  const current = onStage(game, now)
  const newestFirst = game.fights.toReversed()
  const finished = newestFirst.find(f => f.weekStart < thisWeek)
  const look = lifter.fighter ?? startingLook(hashSeed(lifter.id))
  const wins = game.fights.filter(f => f.wonAt && !f.replayed).length
  const show = (f: Fight) => toFightView(f.setup, game.workouts, {
    recovery: f.recovery, now, unit: lifter.unit, swapped: f.swapped, wonAt: f.wonAt, recoveryFrom: recoveryFrom(game.fights, f.weekStart),
    wins: winsBefore(game, f),
  })
  const past = (f: Fight) => toPast(game, f)
  /** The gym buddy who left a part. */
  const from = ({ weekStart, buddy }: { weekStart: string; buddy: number }) => {
    const week = inWeek(game, weekStart)
    const gym = buddy === DARE ? week?.dare?.gym : week && placeOf(game, week).gym
    return buddy ? buddyAt(buddySeed(game, weekStart), buddy, gym).name : null
  }
  const fight = current ? show(current) : null
  const beaten = thisWeeks && thisWeeks !== current ? show(thisWeeks) : null
  const week = beaten ?? fight
  const dare = thisWeeks?.dare && dareView(thisWeeks.dare, {
    seed: buddySeed(game, thisWeek), unit: lifter.unit, done: thisWeeks.dareDoneAt !== null,
    canSwap: !thisWeeks.dareSwapped && swapDare(thisWeeks.dare, dareContext(game, thisWeeks)) !== null,
  })
  return {
    status, username: lifter.username, unit: lifter.unit, excluded: lifter.excluded,
    updatedAt: lifter.syncedAt?.toISOString() ?? null, stale: lifter.syncFailedAt !== null,
    fight, beaten, buddies: thisWeeks && week ? buddiesOf(game, thisWeeks, week.score, week.won) : null, dare: dare ?? null,
    replay: newestFirst.filter(f => f.replayed).map(past),
    trophies: newestFirst.filter(f => f.wonAt).map(past),
    lastFight: finished ? past(finished) : null,
    fighter: {
      figure: dress(fighterFigure(look), game.loot.filter(l => l.worn).map(toLoot)), look, wins, ...titleFor(wins),
      loot: game.loot.map(l => ({ ...toLoot(l), worn: l.worn, from: from(l) })),
    },
  }
}
