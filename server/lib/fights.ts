import { and, eq, isNull, or } from 'drizzle-orm'
import { type BossContext, bossName, canSwap, createFight, hashSeed } from '../../shared/game/bosses'
import { buddiesFor, buddyAt, buddySeedFor } from '../../shared/game/buddies'
import { addDays, localDay, weekEndsAt, weekStartOf } from '../../shared/game/calendar'
import { readWorkout } from '../../shared/game/read-hevy'
import { dress, fighterFigure, type FighterLook, type LootPart, pickBuddyLoot, pickLoot, startingLook, titleFor } from '../../shared/game/rewards'
import { RULES } from '../../shared/game/rules'
import { scoreWeek } from '../../shared/game/score'
import type { BossId, GameWorkout, MuscleGroup, TemplateInfo, WeekScore } from '../../shared/game/types'
import { type GameView, type PastFight, toFightView, toPastFight } from '../../shared/game/view'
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

function contextFor(game: Game, weekStart: string, timeZone: string, skip: BossId[] = [], excluded = game.lifter.excluded): BossContext {
  const previousBossId = game.fights.find(f => f.weekStart === addDays(weekStart, -7))?.setup.bossId ?? null
  return { workouts: game.workouts, weekStart, timeZone, excluded, previousBossId, skip, seedKey: game.lifter.id }
}

const giveLoot = (tx: Queries, game: Game, fight: Fight) => keep(tx, game, pickLoot(fight.setup, game.loot.map(toLoot)))

const buddiesOf = (lifter: Lifter, { setup, recovery }: Fight, score: WeekScore, bossWon: boolean) =>
  buddiesFor(setup, score, { recovery, bossWon, seed: buddySeedFor(lifter.id, setup.weekStart) })

/** One part for each buddy who fell, once. */
async function giveBuddyLoot(tx: Queries, game: Game, fight: Fight, score: WeekScore) {
  for (const buddy of buddiesOf(game.lifter, fight, score, score.won).beaten) {
    if (game.loot.some(l => l.weekStart === fight.weekStart && l.buddy === buddy.number)) continue
    await keep(tx, game, pickBuddyLoot(fight.setup, buddy, game.loot.map(toLoot)))
  }
}

async function keep(tx: Queries, game: Game, part: LootPart) {
  const added = await tx.insert(loot).values({ lifterId: game.lifter.id, ...part }).onConflictDoNothing().returning()
  game.loot.push(...added)
}

/** Works out one open fight again. Returns whether this is the moment it was won. */
async function settle(tx: Queries, game: Game, fight: Fight, now: Date): Promise<boolean> {
  const { setup } = fight
  const over = weekEndsAt(setup.weekStart, setup.timeZone).getTime()
  const deadline = over + LATE
  // A replayed week happened before we were here, so there is no deadline for its workouts.
  const counted: GameWorkout[] = fight.replayed ? game.workouts : game.workouts.filter(w => !(game.saved.get(w.id)! > deadline))
  const score = scoreWeek(setup, counted, { recovery: fight.recovery, now })
  if (!fight.replayed) await giveBuddyLoot(tx, game, fight, score)
  const justWon = score.won && !fight.wonAt
  const change: Partial<Fight> = {}
  if (justWon) change.wonAt = fight.replayed ? new Date(over) : now
  if (score.won) {
    const { finisherTitle, finisher } = toPastFight(setup, score, { won: true, replayed: fight.replayed })
    change.result = { finisherTitle, finisher }
  }
  if (fight.replayed || now.getTime() >= deadline) change.closedAt = now
  if (Object.keys(change).length) await tx.update(fights).set(change).where(isThisFight(fight))
  Object.assign(fight, change)
  return justWon
}

/** Creates the weeks that are missing and works out every fight that is still open. */
async function bringUpToDate(tx: Queries, game: Game, now: Date) {
  const { lifter } = game
  const thisWeek = currentWeek(lifter, now)
  const last = game.fights.at(-1)?.weekStart
  const earliest = addDays(thisWeek, -7 * REPLAY_WEEKS)
  for (let week = last && last >= earliest ? addDays(last, 7) : earliest; week <= thisWeek; week = addDays(week, 7)) {
    const [fight] = await tx.insert(fights).values({
      lifterId: lifter.id, weekStart: week, setup: createFight(contextFor(game, week, lifter.timeZone)),
      replayed: weekEndsAt(week, lifter.timeZone) <= lifter.connectedAt,
    }).returning()
    game.fights.push(fight!)
  }

  const open = game.fights.filter(f => !f.closedAt)
  const replayedWins: Fight[] = []
  for (const fight of open.filter(f => f.replayed)) if (await settle(tx, game, fight, now)) replayedWins.push(fight)
  const latest = replayedWins.at(-1)
  if (latest) await giveLoot(tx, game, latest)
  for (const fight of open.filter(f => !f.replayed)) if (await settle(tx, game, fight, now)) await giveLoot(tx, game, fight)
}

export async function updateFights({ db }: Deps, lifterId: string, now: Date): Promise<void> {
  await withLifter(db, lifterId, async (tx, lifter) => {
    if (lifter.syncedAt) await bringUpToDate(tx, await load(tx, lifter), now)
  })
}

/** Runs `change` on this week's fight if it can still change, then works it out again. */
async function changeFight({ db }: Deps, lifterId: string, now: Date, change: (tx: Queries, game: Game, fight: Fight) => Promise<Partial<Fight> | null>): Promise<boolean> {
  const done = await withLifter(db, lifterId, async (tx, lifter) => {
    if (!lifter.syncedAt) return false
    const game = await load(tx, lifter)
    await bringUpToDate(tx, game, now)
    const fight = game.fights.find(f => f.weekStart === currentWeek(lifter, now))
    if (!fight || fight.wonAt) return false
    const changed = await change(tx, game, fight)
    if (!changed) return false
    await tx.update(fights).set(changed).where(isThisFight(fight))
    Object.assign(fight, changed)
    if (await settle(tx, game, fight, now)) await giveLoot(tx, game, fight)
    return true
  })
  return done ?? false
}

/** Another boss for this week, once. */
export const swapBoss = (deps: Deps, lifterId: string, now: Date): Promise<boolean> => changeFight(deps, lifterId, now, async (_, game, fight) => {
  const { bossId, weekStart, timeZone } = fight.setup
  if (fight.swapped || !canSwap(contextFor(game, weekStart, timeZone), bossId)) return null
  return { swapped: true, setup: createFight(contextFor(game, weekStart, timeZone, [bossId])) }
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

/** Leaves muscles out of the game. A boss with that weak spot is replaced at once, without using the swap. */
export async function setExcluded(deps: Deps, lifterId: string, groups: MuscleGroup[], now: Date): Promise<void> {
  await deps.db.update(lifters).set({ excluded: groups }).where(eq(lifters.id, lifterId))
  await changeFight(deps, lifterId, now, async (_, game, fight) => {
    const { weak, weekStart, timeZone } = fight.setup
    const group = weak?.type === 'group' ? weak.group : weak ? game.known.get(weak.templateId)?.group : undefined
    if (!group || !groups.includes(group)) return null
    // the boss that was swapped away this week stays away
    const skip = fight.swapped ? [createFight(contextFor(game, weekStart, timeZone, [], [])).bossId] : []
    return { setup: createFight(contextFor(game, weekStart, timeZone, skip)) }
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

const toPast = ({ setup, wonAt, replayed, result }: Fight): PastFight => ({
  weekStart: setup.weekStart, bossId: setup.bossId, name: bossName(setup), seed: setup.seed, won: wonAt !== null, replayed,
  finisherTitle: result?.finisherTitle ?? null, finisher: result?.finisher ?? null,
})

export async function gameView(deps: Deps, lifterId: string, now: Date): Promise<GameView> {
  const read = async () => {
    const [lifter] = await deps.db.select().from(lifters).where(eq(lifters.id, lifterId))
    if (!lifter) throw new LifterGoneError('This lifter has disconnected')
    return load(deps.db, lifter)
  }
  let game = await read()
  const thisWeek = currentWeek(game.lifter, now)
  const status = game.lifter.reconnectSince ? 'reconnect' : game.lifter.syncedAt ? 'ready' : 'loading'
  if (status === 'ready' && !game.fights.some(f => f.weekStart === thisWeek)) {
    // a new week began since the last sync
    await updateFights(deps, lifterId, now)
    game = await read()
  }

  const { lifter } = game
  const current = game.fights.find(f => f.weekStart === thisWeek)
  const newestFirst = game.fights.toReversed()
  const finished = newestFirst.find(f => f.weekStart < thisWeek)
  const look = lifter.fighter ?? startingLook(hashSeed(lifter.id))
  const wins = game.fights.filter(f => f.wonAt && !f.replayed).length
  const fight = current ? toFightView(current.setup, game.workouts, {
    recovery: current.recovery, now, unit: lifter.unit, swapped: current.swapped, wonAt: current.wonAt, recoveryFrom: recoveryFrom(game.fights, current.weekStart),
  }) : null
  return {
    status, username: lifter.username, unit: lifter.unit, excluded: lifter.excluded,
    updatedAt: lifter.syncedAt?.toISOString() ?? null, stale: lifter.syncFailedAt !== null,
    fight, buddies: current && fight ? buddiesOf(lifter, current, fight.score, fight.won) : null,
    replay: newestFirst.filter(f => f.replayed).map(toPast),
    trophies: newestFirst.filter(f => f.wonAt).map(toPast),
    lastFight: finished ? toPast(finished) : null,
    fighter: {
      figure: dress(fighterFigure(look), game.loot.filter(l => l.worn).map(toLoot)), look, wins, ...titleFor(wins),
      loot: game.loot.map(l => ({ ...toLoot(l), worn: l.worn, from: l.buddy ? buddyAt(buddySeedFor(lifter.id, l.weekStart), l.buddy).name : null })),
    },
  }
}
