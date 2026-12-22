import { and, eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { fights, lifters } from '../../server/db/schema'
import { gameView, setExcluded, setLook, setRecovery, setUnit, swapBoss, swapWeeklyDare, wearLoot } from '../../server/lib/fights'
import { LifterGoneError } from '../../server/lib/hevy'
import { syncLifter } from '../../server/lib/sync'
import { addDays } from '../../shared/game/calendar'
import { CROWDS } from '../../shared/game/buddies'
import { DARE, type Dare } from '../../shared/game/dares'
import { OWNER_LINES } from '../../shared/game/gyms'
import { startingLook } from '../../shared/game/rewards'
import { DAY, HOUR, hevyWorkout, testWorld, toHevy } from './setup'
import { ex, workout } from '../helpers'

const THIS_WEEK = '2026-12-21'
const NEXT_WEEK = '2026-12-28'
/** Sunday 27 December, midnight in Madrid. */
const WEEK_END = Date.parse('2026-12-27T23:00:00Z')

async function world(start?: string) {
  const w = await testWorld(start)
  const lifter = await w.connectDemo()
  const sync = () => syncLifter(w.deps, lifter.id, w.clock.now())
  await sync()
  const view = () => gameView(w.deps, lifter.id, w.clock.now())
  const fight = async (weekStart = THIS_WEEK) => (await w.rows()).fights.find(f => f.weekStart === weekStart)!
  const goTo = (time: number) => w.clock.advance(time - w.clock.now().getTime())
  /** Leg day and two push days: enough to beat the Dodger. */
  const win = async () => {
    const saved = [w.save(lifter.user, 'legs', new Date('2026-12-21T18:00:00Z')), w.save(lifter.user, 'push', new Date('2026-12-22T18:00:00Z')), w.save(lifter.user, 'push', new Date('2026-12-23T11:00:00Z'))]
    await sync()
    return saved
  }
  return { ...w, ...lifter, sync, view, fight, goTo, win }
}

/** What the boss of this week left. The parts his gym buddies leave have a number. */
const bossParts = async (w: Pick<Awaited<ReturnType<typeof testWorld>>, 'rows'>) => (await w.rows()).loot.filter(l => l.weekStart === THIS_WEEK && !l.buddy)

describe('winning', () => {
  it('gives one part, even with ten syncs at the same moment', async () => {
    const w = await world()
    w.save(w.user, 'legs', new Date('2026-12-21T18:00:00Z'))
    w.save(w.user, 'push', new Date('2026-12-22T18:00:00Z'))
    w.save(w.user, 'push', new Date('2026-12-23T11:00:00Z'))
    await Promise.all(Array.from({ length: 10 }, w.sync))
    const won = await bossParts(w)
    expect(won).toHaveLength(1)
    expect(won[0]).toMatchObject({ bossId: 'dodger', slot: 'bottoms', part: 'split', worn: false })
    const view = await w.view()
    expect(view.beaten).toMatchObject({ won: true, canSwap: false, setup: { bossId: 'dodger' } })
    expect(view.fighter).toMatchObject({ wins: 1, title: 'Regular', next: { title: 'Spotter', wins: 3 } })
    expect(view.trophies[0]).toMatchObject({ weekStart: THIS_WEEK, won: true, replayed: false, finisherTitle: 'Push day' })
  })
  it('gives nothing for a loss', async () => {
    const w = await world()
    w.save(w.user, 'push')
    await w.sync()
    expect(await bossParts(w)).toEqual([])
    expect((await w.view()).fighter.wins).toBe(0)
  })
  it('lasts when the winning workout is deleted, and so does the part', async () => {
    const w = await world()
    const saved = await w.win()
    const before = await w.view()
    w.clock.advance(HOUR)
    w.user.workouts = w.user.workouts.filter(x => !saved.some(s => s.id === x.id))
    for (const s of saved) w.user.events.push({ at: w.clock.now().toISOString(), event: { type: 'deleted', id: s.id } })
    await w.sync()
    const after = await w.view()
    expect(after.beaten).toMatchObject({ won: true, score: { won: false, damage: 0 } })
    expect(after.trophies).toEqual(before.trophies)
    expect(after.fighter).toEqual(before.fighter)
  })
  it('works with Recovery week on', async () => {
    const w = await world()
    w.save(w.user, 'push', new Date('2026-12-22T18:00:00Z'))
    w.save(w.user, 'push', new Date('2026-12-23T11:00:00Z'))
    await w.sync()
    expect((await w.fight()).wonAt).toBeNull()
    expect(await setRecovery(w.deps, w.id, true, w.clock.now())).toBe(true)
    expect((await w.fight()).wonAt).toEqual(w.clock.now())
    expect(await bossParts(w)).toHaveLength(1)
  })
})

describe('late workouts', () => {
  const late = async (hours: number) => {
    const w = await world()
    w.save(w.user, 'push', new Date('2026-12-22T18:00:00Z'))
    w.save(w.user, 'push', new Date('2026-12-23T11:00:00Z'))
    await w.sync()
    w.goTo(WEEK_END + HOUR)
    await w.sync()
    expect((await w.view()).lastFight).toMatchObject({ weekStart: THIS_WEEK, won: false, finisherTitle: null })
    w.goTo(WEEK_END + hours * HOUR)
    w.save(w.user, 'legs', new Date('2026-12-27T18:00:00Z'))
    await w.sync()
    return w
  }
  it('turn a loss into a win for 47 hours', async () => {
    const w = await late(47)
    expect((await w.view()).lastFight).toMatchObject({ weekStart: THIS_WEEK, won: true, finisherTitle: 'Leg day' })
    expect((await w.fight()).closedAt).toBeNull()
    expect(await bossParts(w)).toHaveLength(1)
    w.clock.advance(2 * HOUR)
    await w.sync()
    expect((await w.fight()).closedAt).toEqual(w.clock.now())
    expect((await w.view()).lastFight!.won).toBe(true)
  })
  it('come too late after 49 hours', async () => {
    const w = await late(49)
    expect((await w.view()).lastFight!.won).toBe(false)
    expect((await w.fight()).closedAt).toEqual(w.clock.now())
    expect(await bossParts(w)).toEqual([])
  })
  it('that were saved in time still count if we could not ask Hevy until later', async () => {
    const w = await world()
    w.goTo(Date.parse('2026-12-27T20:00:00Z'))
    for (const [kind, day] of [['legs', '24'], ['push', '25'], ['push', '27']] as const) w.save(w.user, kind, new Date(`2026-12-${day}T18:00:00Z`))
    w.goTo(WEEK_END + 60 * HOUR)
    await w.sync()
    expect((await w.view()).lastFight).toMatchObject({ weekStart: THIS_WEEK, won: true })
  })
})

describe('new weeks', () => {
  it('are filled in after a long silence, and only a few', async () => {
    const w = await world()
    w.goTo(WEEK_END + 9 * DAY)
    await w.sync()
    const { fights } = await w.rows()
    expect(fights.map(f => f.weekStart)).toEqual(['2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14', THIS_WEEK, '2026-12-28', '2027-01-04'])
    expect(fights.filter(f => f.replayed)).toHaveLength(4)
    expect((await w.view()).lastFight!.weekStart).toBe('2026-12-28')
    w.goTo(WEEK_END + 80 * DAY)
    await w.sync()
    const all = (await w.rows()).fights
    expect(all.length).toBeLessThanOrEqual(12)
    expect(new Set(all.map(f => f.weekStart)).size).toBe(all.length)
  })
  it('use the lifter’s new time zone, while old fights keep theirs', async () => {
    const w = await world()
    await w.db.update(lifters).set({ timeZone: 'Asia/Tokyo' }).where(eq(lifters.id, w.id))
    w.goTo(Date.parse('2026-12-27T16:00:00Z'))
    await w.sync()
    const [thisWeek, next] = [await w.fight(), await w.fight('2026-12-28')]
    expect(thisWeek.setup.timeZone).toBe('Europe/Madrid')
    expect(next.setup.timeZone).toBe('Asia/Tokyo')
  })
})

describe('connecting', () => {
  it('with several replayed wins gives one part, from the latest, and no win for the title', async () => {
    const w = await testWorld()
    const { id, user } = await w.connect()
    // one more training day every other week, so most weeks beat the usual
    user.workouts = Array.from({ length: 16 }, (_, week) => Array.from({ length: Math.min(7, 1 + Math.floor(week / 2.5)) }, (_, day) =>
      toHevy(workout(new Date(Date.parse('2026-08-31T18:00:00Z') + (week * 7 + day) * DAY).toISOString().slice(0, 16), [ex('Bench Press', 'chest', 4, { kg: 40 + week }), ex('Row', 'back', 4, { kg: 40 + week }), ex('Squat', 'legs', 4, { kg: 40 + week }), ex('Crunch', 'core', 2, { kg: 10 + week })])))).flat()
    user.templates = ['Bench Press:chest', 'Row:lats', 'Squat:quadriceps', 'Crunch:abdominals'].map(x => x.split(':')).map(([title, primary_muscle_group]) =>
      ({ id: ex(title!, 'legs', 1).templateId, title: title!, type: 'weight_reps', primary_muscle_group: primary_muscle_group!, secondary_muscle_groups: [], is_custom: false }))
    await syncLifter(w.deps, id, w.clock.now())
    const { fights, loot } = await w.rows()
    const wins = fights.filter(f => f.wonAt)
    expect(wins.length).toBeGreaterThanOrEqual(3)
    expect(wins.every(f => f.replayed && f.closedAt)).toBe(true)
    // this week's dare can be done already
    expect(loot.filter(l => l.buddy !== DARE).map(l => l.weekStart)).toEqual([wins.at(-1)!.weekStart])
    const view = await gameView(w.deps, id, w.clock.now())
    expect(view.fighter.wins).toBe(0)
    expect(view.trophies).toHaveLength(wins.length)
    expect(view.trophies.map(t => t.weekStart)).toEqual(wins.map(f => f.weekStart).reverse())
  })
})

describe('the next boss', () => {
  it('comes the moment the last one falls, once, even with ten syncs at the same moment', async () => {
    const w = await world()
    expect((await w.view()).beaten).toBeNull()
    w.save(w.user, 'legs', new Date('2026-12-21T18:00:00Z'))
    w.save(w.user, 'push', new Date('2026-12-22T18:00:00Z'))
    w.save(w.user, 'push', new Date('2026-12-23T11:00:00Z'))
    await Promise.all(Array.from({ length: 10 }, w.sync))
    const all = (await w.rows()).fights
    expect(all.map(f => f.weekStart).slice(-2)).toEqual([THIS_WEEK, NEXT_WEEK])
    const next = all.at(-1)!
    expect(next).toMatchObject({ replayed: false, wonAt: null, closedAt: null, swapped: false, recovery: false })
    expect(next.setup.bossId).not.toBe('dodger')
    expect(Date.parse(next.setup.arrived!)).toBe(Date.parse('2026-12-23T11:00:00Z'))
    const { fight, beaten, buddies, fighter } = await w.view()
    expect(fight).toMatchObject({ won: false, startsOn: NEXT_WEEK, setup: { weekStart: NEXT_WEEK }, score: { days: [], damage: 0, headStart: { damage: 0 } } })
    expect(beaten).toMatchObject({ won: true, startsOn: null, setup: { weekStart: THIS_WEEK } })
    // the buddies and the title still belong to this week
    expect(buddies!.beaten.map(b => b.day)).toEqual(['2026-12-21', '2026-12-22', '2026-12-23'])
    expect(fighter.wins).toBe(1)
  })
  it('starts his week hurt, but not beaten, however much was logged before it', async () => {
    const w = await world()
    await w.win()
    const full = (await w.view()).fight!.score.health
    for (const day of ['24', '25', '26', '27']) {
      w.goTo(Date.parse(`2026-12-${day}T19:00:00Z`))
      w.save(w.user, 'legs', new Date(`2026-12-${day}T18:00:00Z`))
      await w.sync()
    }
    const sunday = await w.view()
    expect(sunday.fight).toMatchObject({ won: false, startsOn: NEXT_WEEK, score: { health: full, healthLeft: full - Math.floor(full / 4), headStart: { full: true } } })
    expect(sunday.fighter.wins).toBe(1)
    w.goTo(WEEK_END + 9 * HOUR)
    await w.sync()
    const monday = await w.view()
    expect(monday.beaten).toBeNull()
    expect(monday.fight).toMatchObject({ startsOn: null, daysLeft: 7, setup: { weekStart: NEXT_WEEK }, score: { healthLeft: full - Math.floor(full / 4) } })
    expect(monday.lastFight).toMatchObject({ weekStart: THIS_WEEK, won: true })
    expect((await w.rows()).fights.filter(f => f.weekStart >= NEXT_WEEK)).toHaveLength(1)
  })
  it('is hit by a workout from before the sync that found the win', async () => {
    const w = await world()
    for (const [kind, time] of [['legs', '21T18'], ['push', '22T18'], ['push', '23T11'], ['push', '24T11']] as const) w.save(w.user, kind, new Date(`2026-12-${time}:00:00Z`))
    w.goTo(Date.parse('2026-12-24T12:00:00Z'))
    await w.sync()
    const { fight, beaten } = await w.view()
    const { damage, byWorkout } = fight!.score.headStart!
    const after = beaten!.score.days.flatMap(d => d.workouts).filter(x => x.id in byWorkout)
    expect(damage).toBeGreaterThan(0)
    expect(after.length).toBeGreaterThan(0)
    expect(after.map(x => x.id)).not.toContain(beaten!.score.finisherId)
  })
  it('stays, with his arrival, when the winning workout is deleted', async () => {
    const w = await world()
    const saved = await w.win()
    const before = await w.fight(NEXT_WEEK)
    w.clock.advance(HOUR)
    w.user.workouts = w.user.workouts.filter(x => !saved.some(s => s.id === x.id))
    for (const s of saved) w.user.events.push({ at: w.clock.now().toISOString(), event: { type: 'deleted', id: s.id } })
    await w.sync()
    expect(await w.fight(NEXT_WEEK)).toEqual(before)
    expect((await w.view()).fight!.setup.weekStart).toBe(NEXT_WEEK)
  })
  it('comes for someone who had won before bosses came early', async () => {
    const w = await world()
    await w.win()
    await w.db.delete(fights).where(eq(fights.weekStart, NEXT_WEEK))
    const { fight, beaten } = await w.view()
    expect(fight).toMatchObject({ startsOn: NEXT_WEEK })
    expect(beaten).toMatchObject({ won: true })
  })
  it('is not sent early by a late win over last week’s boss', async () => {
    const w = await world()
    w.save(w.user, 'push', new Date('2026-12-22T18:00:00Z'))
    w.save(w.user, 'push', new Date('2026-12-23T11:00:00Z'))
    w.goTo(WEEK_END + 20 * HOUR)
    await w.sync()
    w.save(w.user, 'legs', new Date('2026-12-27T18:00:00Z'))
    await w.sync()
    expect((await w.fight()).wonAt).not.toBeNull()
    expect((await w.rows()).fights.at(-1)).toMatchObject({ weekStart: NEXT_WEEK, wonAt: null })
    expect((await w.fight(NEXT_WEEK)).setup.arrived).toBeUndefined()
    expect((await w.view()).beaten).toBeNull()
  })
  it('lets the weeks after him be filled in as usual', async () => {
    const w = await world()
    await w.win()
    w.goTo(WEEK_END + 15 * DAY)
    await w.sync()
    expect((await w.rows()).fights.filter(f => f.weekStart >= THIS_WEEK).map(f => f.weekStart)).toEqual([THIS_WEEK, NEXT_WEEK, '2027-01-04', '2027-01-11'])
  })
})

/** Bosses beaten in earlier weeks, long before the ones a new lifter gets replayed. */
async function pastWins(w: Awaited<ReturnType<typeof world>>, wins: number) {
  const { setup } = await w.fight()
  await w.db.insert(fights).values(Array.from({ length: wins }, (_, i) => {
    const weekStart = addDays(THIS_WEEK, -7 * (10 + wins - i))
    const wonAt = new Date(`${addDays(weekStart, 3)}T12:00:00Z`)
    return { lifterId: w.id, weekStart, setup: { ...setup, weekStart }, wonAt, closedAt: wonAt }
  }))
}

describe('the gym tour', () => {
  it('starts in the garage and moves on with the first win', async () => {
    const w = await world()
    expect((await w.view()).fight).toMatchObject({ gym: 0, owner: null, clears: true, name: 'The Leg Day Dodger' })
    await w.win()
    const { beaten, fight, trophies } = await w.view()
    expect(beaten).toMatchObject({ gym: 0, clears: true, won: true })
    expect(fight).toMatchObject({ gym: 1, owner: null, clears: false })
    expect(trophies[0]).toMatchObject({ gym: 0, clears: true })
    for (const old of trophies.slice(1)) expect(old).toMatchObject({ replayed: true, gym: 0, owner: null, clears: false })
  })
  it('puts the owner in the way of the win that clears a gym, and he leaves what only he has', async () => {
    const w = await world()
    const boss = (await w.view()).fight!
    await pastWins(w, 2)
    const { fight } = await w.view()
    expect(fight).toMatchObject({ gym: 1, owner: 1, clears: true, name: 'Damp Dennis', setup: boss.setup, score: boss.score, hint: boss.hint })
    expect(OWNER_LINES[1]!.ready).toContain(fight!.line)
    await w.win()
    const after = await w.view()
    expect(await bossParts(w)).toMatchObject([{ slot: 'shoes', part: 'wellies', bossId: 'dodger' }])
    expect(after.trophies[0]).toMatchObject({ name: 'Damp Dennis', owner: 1, clears: true })
    expect(after.beaten).toMatchObject({ name: 'Damp Dennis', gym: 1 })
    expect(after.fight).toMatchObject({ gym: 2, owner: null })
    expect(after.fighter).toMatchObject({ wins: 3, title: 'Spotter' })
  })
  it('has him wait when he gets away', async () => {
    const w = await world()
    await pastWins(w, 2)
    w.goTo(WEEK_END + HOUR)
    await w.sync()
    const { lastFight, fight, fighter } = await w.view()
    expect(lastFight).toMatchObject({ weekStart: THIS_WEEK, won: false, name: 'Damp Dennis' })
    expect(fight).toMatchObject({ setup: { weekStart: NEXT_WEEK }, name: 'Damp Dennis', owner: 1 })
    expect(fighter.wins).toBe(2)
  })
  const lateLegs = async (wins: number) => {
    const w = await world()
    await pastWins(w, wins)
    w.save(w.user, 'push', new Date('2026-12-22T18:00:00Z'))
    w.save(w.user, 'push', new Date('2026-12-23T11:00:00Z'))
    await w.sync()
    w.goTo(WEEK_END + 5 * HOUR)
    await w.sync()
    return w
  }
  it('makes the boss on stage the owner when a late win leaves only him', async () => {
    const w = await lateLegs(1)
    const before = (await w.view()).fight!
    expect(before).toMatchObject({ gym: 1, owner: null })
    w.save(w.user, 'legs', new Date('2026-12-27T10:00:00Z'))
    w.clock.advance(HOUR)
    await w.sync()
    const { fight, lastFight } = await w.view()
    expect(lastFight).toMatchObject({ won: true, owner: null, name: 'The Leg Day Dodger' })
    expect(fight).toMatchObject({ gym: 1, owner: 1, name: 'Damp Dennis', setup: before.setup })
  })
  it('goes by the order in which bosses fell, so a win that comes late changes no other', async () => {
    const w = await lateLegs(1)
    await w.db.update(fights).set({ wonAt: w.clock.now() }).where(and(eq(fights.lifterId, w.id), eq(fights.weekStart, NEXT_WEEK)))
    const second = (await w.view()).trophies.find(t => t.weekStart === NEXT_WEEK)
    expect(second).toMatchObject({ gym: 1, owner: null })
    w.save(w.user, 'legs', new Date('2026-12-27T10:00:00Z'))
    w.clock.advance(HOUR)
    await w.sync()
    const { trophies } = await w.view()
    expect(trophies.find(t => t.weekStart === NEXT_WEEK)).toEqual(second)
    expect(trophies.find(t => t.weekStart === THIS_WEEK)).toMatchObject({ owner: 1, name: 'Damp Dennis' })
    expect(await bossParts(w)).toMatchObject([{ part: 'wellies' }])
  })
  it('gives the owner another weak spot when the boss is swapped', async () => {
    const w = await world()
    await pastWins(w, 2)
    expect(await swapBoss(w.deps, w.id, w.clock.now())).toBe(true)
    const { fight } = await w.view()
    expect(fight).toMatchObject({ owner: 1, name: 'Damp Dennis' })
    expect(fight!.setup.bossId).not.toBe('dodger')
  })
  it('has the crowd of the gym where the week is fought, also after the win', async () => {
    const w = await world()
    await pastWins(w, 2)
    await w.win()
    const { buddies, fighter } = await w.view()
    const names = [...buddies!.beaten, buddies!.now!].map(b => b.name)
    expect(names.length).toBeGreaterThan(2)
    for (const name of names) expect(CROWDS[1]).toContain(name)
    expect(fighter.loot.filter(l => l.weekStart === THIS_WEEK && l.buddy && l.buddy !== DARE).map(l => l.from)).toEqual(names.slice(0, -1))
  })
})

describe('the weekly dare', () => {
  type World = Awaited<ReturnType<typeof world>>
  const prize = { slot: 'hat', part: 'shades' } as const
  const core = { kind: 'least', group: 'core', gym: 0, prize } as Dare
  const rest = { kind: 'rest', gym: 0, prize } as Dare
  /** Which dare someone gets is up to chance, so tests that need one say which. */
  const set = (w: World, dare: Dare, weekStart = THIS_WEEK) => w.db.update(fights).set({ dare, dareDoneAt: null }).where(and(eq(fights.lifterId, w.id), eq(fights.weekStart, weekStart)))
  const dareParts = async (w: World) => (await w.rows()).loot.filter(l => l.buddy === DARE)
  const later = async (w: World, time: string) => { w.goTo(Date.parse(time)); await w.sync() }

  it('comes with this week’s fight and stays the same, but not for weeks before someone connected', async () => {
    const w = await world()
    const { dare } = await w.view()
    expect(dare).toMatchObject({ gym: 0, done: false, canSwap: true })
    const { fights: all } = await w.rows()
    expect(all.filter(f => f.dare).map(f => f.weekStart)).toEqual([THIS_WEEK])
    w.save(w.user, 'push')
    w.clock.advance(HOUR)
    await w.sync()
    expect((await w.view()).dare).toEqual(dare)
  })
  it('gives its prize once, however often we look', async () => {
    const w = await world()
    await set(w, core)
    w.save(w.user, 'legs')
    await Promise.all(Array.from({ length: 5 }, w.sync))
    await w.sync()
    expect(await dareParts(w)).toMatchObject([{ weekStart: THIS_WEEK, bossId: 'dodger', slot: 'hat', part: 'shades', worn: false }])
    const { dare, fighter } = await w.view()
    expect(dare).toMatchObject({ done: true, canSwap: false, prize })
    expect(fighter).toMatchObject({ wins: 0, title: 'Rookie' })
    expect(fighter.loot.find(l => l.buddy === DARE)!.from).toBe(dare!.name)
  })
  it('stays done when the workout is deleted', async () => {
    const w = await world()
    await set(w, core)
    const legs = w.save(w.user, 'legs')
    await w.sync()
    w.clock.advance(HOUR)
    w.user.workouts = w.user.workouts.filter(x => x.id !== legs.id)
    w.user.events.push({ at: w.clock.now().toISOString(), event: { type: 'deleted', id: legs.id } })
    await w.sync()
    expect((await w.view()).dare!.done).toBe(true)
    expect(await dareParts(w)).toHaveLength(1)
  })
  it('does nothing to the boss and is no part of the win', async () => {
    const w = await world()
    await set(w, rest)
    const { fight } = await w.view()
    await later(w, '2026-12-23T23:30:00Z')
    const after = await w.view()
    expect(after.dare!.done).toBe(true)
    expect(after.fight!.score.healthLeft).toBe(fight!.score.healthLeft)
  })
  it('believes in rest only up to the last time we could read Hevy', async () => {
    const w = await world('2026-12-21T12:00:00Z')
    await set(w, rest)
    // Hevy is down for days
    w.fake.intercept = url => (url.pathname.startsWith('/v1') ? new Response('busy', { status: 503 }) : null)
    await later(w, '2026-12-24T12:00:00Z')
    await swapBoss(w.deps, w.id, w.clock.now())
    expect((await w.view()).dare!.done).toBe(false)
    w.fake.intercept = null
    w.save(w.user, 'push', new Date('2026-12-21T18:00:00Z'))
    w.save(w.user, 'push', new Date('2026-12-23T18:00:00Z'))
    await w.sync()
    expect((await w.view()).dare!.done).toBe(false)
  })
  it('can be swapped once for the same prize, and not when it is done', async () => {
    const w = await world()
    await set(w, core)
    const swap = () => swapWeeklyDare(w.deps, w.id, w.clock.now())
    expect(await swap()).toBe(true)
    const { dare } = await w.view()
    expect(dare).toMatchObject({ prize, canSwap: false })
    expect((await w.fight()).dare!.kind).not.toBe('least')
    expect(await swap()).toBe(false)
    expect((await w.view()).dare).toEqual(dare)
    // the boss keeps his own swap
    expect((await w.view()).fight!.canSwap).toBe(true)

    const other = await world()
    await set(other, core)
    other.save(other.user, 'legs')
    await other.sync()
    expect(await swapWeeklyDare(other.deps, other.id, other.clock.now())).toBe(false)
  })
  it('changes when its muscle is left out, and keeps the swap', async () => {
    const w = await world()
    for (const dare of [core, { kind: 'revisit', templateId: 'Cable Crunch', title: 'Cable Crunch', daysSince: 40, gym: 0, prize } as Dare]) {
      await setExcluded(w.deps, w.id, [], w.clock.now())
      await set(w, dare)
      await setExcluded(w.deps, w.id, ['chest'], w.clock.now())
      expect((await w.fight()).dare).toEqual(dare)
      await setExcluded(w.deps, w.id, ['core'], w.clock.now())
      const fight = await w.fight()
      expect(fight.dare).not.toEqual(dare)
      expect(fight).toMatchObject({ dareSwapped: false, dare: { prize } })
    }
  })
  it('is this week’s until Sunday, also when the next boss is here', async () => {
    const w = await world()
    await set(w, rest)
    await w.win()
    const { fight, dare } = await w.view()
    expect(fight!.setup.weekStart).toBe(NEXT_WEEK)
    expect(dare).toMatchObject({ done: false, prize })
    expect((await w.fight(NEXT_WEEK)).dare).toBeNull()
    await later(w, '2026-12-25T23:30:00Z')
    expect((await w.view()).dare!.done).toBe(true)
    expect(await dareParts(w)).toMatchObject([{ weekStart: THIS_WEEK }])
  })
  it('is a new one on Monday, from the gym where that week is fought', async () => {
    const w = await world()
    await set(w, core)
    await w.win()
    w.goTo(WEEK_END + HOUR)
    // no sync yet: opening the page is enough
    const { dare, fight } = await w.view()
    expect(fight).toMatchObject({ setup: { weekStart: NEXT_WEEK }, gym: 1 })
    expect(dare).toMatchObject({ gym: 1, done: false })
    expect((await w.fight(NEXT_WEEK)).dare!.kind).not.toBe('least')
  })
  it('still counts what was logged on Sunday and synced later', async () => {
    const w = await world()
    await set(w, core)
    w.save(w.user, 'legs', new Date('2026-12-27T19:00:00Z'))
    w.goTo(WEEK_END + 5 * HOUR)
    await w.sync()
    expect(await dareParts(w)).toMatchObject([{ weekStart: THIS_WEEK, part: 'shades' }])
    expect((await w.view()).dare!.done).toBe(false)
  })
  it('comes to a fight that began before there were dares', async () => {
    const w = await world()
    await w.db.update(fights).set({ dare: null })
    expect((await w.view()).dare).toMatchObject({ gym: 0 })
  })
  it('gives a part that can be worn and taken off', async () => {
    const w = await world()
    await set(w, core)
    w.save(w.user, 'legs')
    await w.sync()
    expect(await wearLoot(w.deps, w.id, THIS_WEEK, true, DARE)).toBe(true)
    expect((await w.view()).fighter.figure.parts.hat).toBe('shades')
  })
  it('for someone new is to rest, with nothing to swap it for', async () => {
    const w = await testWorld()
    const { id } = await w.connect('new')
    await syncLifter(w.deps, id, w.clock.now())
    const { dare } = await gameView(w.deps, id, w.clock.now())
    expect(dare!.task).toContain('two days off')
    expect(dare!.canSwap).toBe(false)
    expect(await swapWeeklyDare(w.deps, id, w.clock.now())).toBe(false)
  })
})

describe('swapBoss', () => {
  it('works once a week and keeps the damage', async () => {
    const w = await world()
    w.save(w.user, 'push')
    await w.sync()
    const before = await w.view()
    expect(before.fight!.canSwap).toBe(true)
    expect(await swapBoss(w.deps, w.id, w.clock.now())).toBe(true)
    const after = await w.view()
    expect(after.fight!.setup.bossId).not.toBe('dodger')
    expect(after.fight!.canSwap).toBe(false)
    expect(after.fight!.score.days.flatMap(d => d.workouts).map(x => x.title)).toEqual(['Push day'])
    expect(after.fight!.score.damage).toBeGreaterThan(0)
    expect(await swapBoss(w.deps, w.id, w.clock.now())).toBe(false)
  })
  it('works for only one of two taps at the same moment', async () => {
    const w = await world()
    const results = await Promise.all([swapBoss(w.deps, w.id, w.clock.now()), swapBoss(w.deps, w.id, w.clock.now())])
    expect(results.sort()).toEqual([false, true])
  })
  it('changes the next boss after a win, not the one who was beaten', async () => {
    const w = await world()
    await w.win()
    const setup = { ...(await w.fight(NEXT_WEEK)).setup, bossId: 'benchula' as const }
    await w.db.update(fights).set({ setup }).where(eq(fights.weekStart, NEXT_WEEK))
    expect(await swapBoss(w.deps, w.id, w.clock.now())).toBe(true)
    const swapped = await w.fight(NEXT_WEEK)
    expect(swapped).toMatchObject({ swapped: true, setup: { arrived: setup.arrived } })
    expect([setup.bossId, 'dodger']).not.toContain(swapped.setup.bossId)
    expect(await w.fight()).toMatchObject({ swapped: false, setup: { bossId: 'dodger' } })
    expect(await swapBoss(w.deps, w.id, w.clock.now())).toBe(false)
    w.goTo(WEEK_END + HOUR)
    expect(await swapBoss(w.deps, w.id, w.clock.now())).toBe(false)
  })
  it('can win at once with damage already done', async () => {
    const w = await world()
    await w.db.update(fights).set({ setup: { ...(await w.fight()).setup, health: 99_999 } }).where(eq(fights.weekStart, THIS_WEEK))
    await w.win()
    expect((await w.fight()).wonAt).toBeNull()
    expect(await swapBoss(w.deps, w.id, w.clock.now())).toBe(true)
    const { wonAt } = await w.fight()
    expect(await bossParts(w)).toHaveLength(wonAt ? 1 : 0)
    expect((await w.rows()).fights.some(f => f.weekStart === NEXT_WEEK)).toBe(wonAt !== null)
  })
})

describe('setExcluded', () => {
  it('replaces a boss with that weak spot at once, and leaves the swap', async () => {
    const w = await world()
    await setExcluded(w.deps, w.id, ['legs'], w.clock.now())
    const view = await w.view()
    expect(view.excluded).toEqual(['legs'])
    expect(view.fight!.setup.bossId).not.toBe('dodger')
    expect(view.fight!.canSwap).toBe(view.fight!.setup.bossId !== 'past')
    expect((await w.fight()).swapped).toBe(false)
  })
  it('leaves other bosses alone', async () => {
    const w = await world()
    await setExcluded(w.deps, w.id, ['chest'], w.clock.now())
    expect((await w.fight()).setup.bossId).toBe('dodger')
  })
  it('also replaces a boss whose weak spot is an exercise for that muscle', async () => {
    const w = await world()
    const { setup } = await w.fight()
    const squat = w.user.templates.find(t => t.primary_muscle_group === 'quadriceps')!
    await w.db.update(fights).set({ setup: { ...setup, bossId: 'ghost', weak: { type: 'exercise', templateId: squat.id, title: squat.title } } }).where(eq(fights.weekStart, THIS_WEEK))
    await setExcluded(w.deps, w.id, ['legs'], w.clock.now())
    expect((await w.fight()).setup.weak).not.toMatchObject({ templateId: squat.id })
  })
  it('does not bring back a boss that was swapped away', async () => {
    const w = await world()
    await swapBoss(w.deps, w.id, w.clock.now())
    const second = await w.fight()
    if (second.setup.weak?.type !== 'group') return expect(second.setup.bossId).toBe('past')
    await setExcluded(w.deps, w.id, [second.setup.weak.group], w.clock.now())
    expect((await w.fight()).setup.bossId).not.toBe('dodger')
  })
  it('leaves a beaten boss alone, and replaces the next one', async () => {
    const w = await world()
    await w.win()
    const next = await w.fight(NEXT_WEEK)
    await w.db.update(fights).set({ setup: { ...next.setup, bossId: 'benchula', weak: { type: 'group', group: 'back' } } }).where(eq(fights.weekStart, NEXT_WEEK))
    await setExcluded(w.deps, w.id, ['legs', 'back'], w.clock.now())
    expect((await w.fight()).setup.bossId).toBe('dodger')
    expect((await w.fight(NEXT_WEEK)).setup.weak).not.toMatchObject({ group: 'back' })
    expect((await w.fight(NEXT_WEEK)).setup.arrived).toBe(next.setup.arrived)
    expect((await w.rows()).lifters[0]!.excluded).toEqual(['legs', 'back'])
  })
})

describe('setRecovery', () => {
  const WEEK = 7 * DAY
  it('works once every 4 weeks', async () => {
    const w = await world()
    const now = () => w.clock.now()
    expect((await w.view()).fight!.recoveryFrom).toBeNull()
    expect(await setRecovery(w.deps, w.id, true, now())).toBe(true)
    expect((await w.view()).fight).toMatchObject({ recovery: true, recoveryFrom: null, score: { goal: null } })
    for (let week = 2; week <= 4; week++) {
      w.clock.advance(WEEK)
      await w.sync()
      expect(await setRecovery(w.deps, w.id, true, now()), `week ${week}`).toBe(false)
      expect((await w.view()).fight).toMatchObject({ recovery: false, recoveryFrom: '2027-01-18' })
    }
    w.clock.advance(WEEK)
    await w.sync()
    expect((await w.view()).fight!.recoveryFrom).toBeNull()
    expect(await setRecovery(w.deps, w.id, true, now())).toBe(true)
  })
  it('is given back when switched off before a win', async () => {
    const w = await world()
    for (const on of [true, false, true, false]) expect(await setRecovery(w.deps, w.id, on, w.clock.now())).toBe(true)
    expect((await w.fight()).recovery).toBe(false)
    w.clock.advance(WEEK)
    await w.sync()
    expect(await setRecovery(w.deps, w.id, true, w.clock.now())).toBe(true)
  })
  it('is for the next boss after a win', async () => {
    const w = await world()
    await w.win()
    expect(await setRecovery(w.deps, w.id, true, w.clock.now())).toBe(true)
    expect((await w.fight()).recovery).toBe(false)
    expect((await w.fight(NEXT_WEEK)).recovery).toBe(true)
    expect((await w.view()).fight).toMatchObject({ recovery: true, startsOn: NEXT_WEEK, recoveryFrom: null })
  })
  it('that was used on the beaten boss is not there for the next one', async () => {
    const w = await world()
    await setRecovery(w.deps, w.id, true, w.clock.now())
    await w.win()
    expect((await w.view()).fight).toMatchObject({ startsOn: NEXT_WEEK, recovery: false, recoveryFrom: '2027-01-18' })
    expect(await setRecovery(w.deps, w.id, true, w.clock.now())).toBe(false)
  })
})

describe('the fighter', () => {
  it('wears one part in each place', async () => {
    const w = await world()
    await w.win()
    const bare = (await w.view()).fighter
    const replay = bare.loot[0]
    const mine = bare.loot.find(l => l.weekStart === THIS_WEEK && !l.buddy)
    expect(bare.loot.every(l => !l.worn)).toBe(true)
    expect(await wearLoot(w.deps, w.id, THIS_WEEK, true)).toBe(true)
    const dressed = (await w.view()).fighter
    expect(dressed.figure.parts.bottoms).toBe('split')
    expect(dressed.figure).not.toEqual(bare.figure)
    expect(dressed.loot.filter(l => l.worn)).toEqual([{ ...mine, worn: true }])
    // a second part for the same place replaces the first
    const { loot } = await import('../../server/db/schema')
    await w.db.update(loot).set({ slot: 'bottoms', part: 'joggers' }).where(eq(loot.weekStart, replay!.weekStart))
    expect(await wearLoot(w.deps, w.id, replay!.weekStart, true)).toBe(true)
    expect((await w.view()).fighter.loot.filter(l => l.worn).map(l => l.weekStart)).toEqual([replay!.weekStart])
    expect(await wearLoot(w.deps, w.id, replay!.weekStart, false)).toBe(true)
    expect((await w.view()).fighter.figure).toEqual(bare.figure)
    expect(await wearLoot(w.deps, w.id, '2020-01-06', true)).toBe(false)
  })
  it('keeps the look and unit a lifter chose', async () => {
    const w = await world()
    const look = { ...startingLook(5), hair: 'none' }
    await setLook(w.deps, w.id, look)
    await setUnit(w.deps, w.id, 'lb')
    expect(await w.view()).toMatchObject({ unit: 'lb', fighter: { look } })
  })
  it('looks the same every time before anything is chosen', async () => {
    const w = await world()
    expect((await w.view()).fighter).toEqual((await w.view()).fighter)
  })
})

describe('gym buddies', () => {
  const buddyParts = async (w: Awaited<ReturnType<typeof world>>) => (await w.rows()).loot.filter(l => l.buddy && l.buddy !== DARE)

  it('leave one part each next to the boss’s, even with ten syncs at the same moment', async () => {
    const w = await world()
    w.save(w.user, 'legs', new Date('2026-12-21T18:00:00Z'))
    w.save(w.user, 'push', new Date('2026-12-22T18:00:00Z'))
    w.save(w.user, 'push', new Date('2026-12-23T11:00:00Z'))
    await Promise.all(Array.from({ length: 10 }, w.sync))
    const parts = await buddyParts(w)
    expect(parts.map(l => [l.weekStart, l.buddy, l.worn])).toEqual([1, 2, 3].map(n => [THIS_WEEK, n, false]))
    expect(new Set(parts.map(l => `${l.slot} ${l.part}`)).size).toBe(3)
    const { buddies, fighter } = await w.view()
    expect(buddies!.beaten.map(b => b.day)).toEqual(['2026-12-21', '2026-12-22', '2026-12-23'])
    expect(fighter.loot.filter(l => l.buddy && l.buddy !== DARE).map(l => l.from)).toEqual(buddies!.beaten.map(b => b.name))
    expect(fighter.loot.find(l => l.weekStart === THIS_WEEK && !l.buddy)!.from).toBeNull()
    // only bosses count for the title
    expect(fighter.wins).toBe(1)
  })
  it('fall in weeks the boss does not', async () => {
    const w = await world()
    expect((await w.view()).buddies).toMatchObject({ beaten: [], latest: null, now: { number: 1 } })
    w.save(w.user, 'push')
    await w.sync()
    expect(await buddyParts(w)).toHaveLength(1)
    expect(await w.view()).toMatchObject({ fight: { won: false }, buddies: { latest: { number: 1 }, now: { number: 2 } }, fighter: { wins: 0 } })
  })
  it('never come to weeks from before someone connected', async () => {
    const w = await world()
    expect((await w.rows()).fights.filter(f => f.replayed).length).toBeGreaterThan(0)
    expect(await buddyParts(w)).toEqual([])
  })
  it('keep coming after the boss fell', async () => {
    const w = await world()
    await w.win()
    w.clock.advance(DAY)
    w.save(w.user, 'push')
    await w.sync()
    expect((await buddyParts(w)).map(l => l.buddy)).toEqual([1, 2, 3, 4])
  })
  it('do not take a part back when the workout is deleted', async () => {
    const w = await world()
    const saved = await w.win()
    const before = await buddyParts(w)
    w.clock.advance(HOUR)
    w.user.workouts = w.user.workouts.filter(x => !saved.some(s => s.id === x.id))
    for (const s of saved) w.user.events.push({ at: w.clock.now().toISOString(), event: { type: 'deleted', id: s.id } })
    await w.sync()
    expect((await w.view()).buddies!.beaten).toEqual([])
    expect(await buddyParts(w)).toEqual(before)
  })
  it.each([[47, 1], [49, 0]])('count a workout saved %i hours after the week as %i', async (hours, parts) => {
    const w = await world()
    w.goTo(WEEK_END + hours * HOUR)
    w.save(w.user, 'legs', new Date('2026-12-27T18:00:00Z'))
    await w.sync()
    expect((await buddyParts(w)).filter(l => l.weekStart === THIS_WEEK)).toHaveLength(parts)
  })
  it('are half as strong in a Recovery week', async () => {
    const w = await world()
    const full = (await w.view()).buddies!.now!.health
    await setRecovery(w.deps, w.id, true, w.clock.now())
    expect((await w.view()).buddies!.now!.health).toBe(Math.round(full / 2))
  })
  it('stay the same men when the boss is swapped', async () => {
    const w = await world()
    w.save(w.user, 'push')
    await w.sync()
    const names = async () => { const { beaten, now } = (await w.view()).buddies!; return [...beaten, now!].map(b => b.name) }
    const before = await names()
    expect(await swapBoss(w.deps, w.id, w.clock.now())).toBe(true)
    expect(await names()).toEqual(before)
    expect(await buddyParts(w)).toHaveLength(1)
  })
  it('leave parts that can be worn one by one', async () => {
    const w = await world()
    await w.win()
    const { loot } = await import('../../server/db/schema')
    await w.db.update(loot).set({ slot: 'bottoms', part: 'joggers' }).where(eq(loot.buddy, 2))
    const worn = async () => (await w.view()).fighter.loot.filter(l => l.worn).map(l => l.buddy)
    expect(await wearLoot(w.deps, w.id, THIS_WEEK, true)).toBe(true)
    expect(await worn()).toEqual([0])
    // his joggers go where the boss's shorts were
    expect(await wearLoot(w.deps, w.id, THIS_WEEK, true, 2)).toBe(true)
    expect(await worn()).toEqual([2])
    expect((await w.view()).fighter.figure.parts.bottoms).toBe('joggers')
    expect(await wearLoot(w.deps, w.id, THIS_WEEK, false, 2)).toBe(true)
    expect(await worn()).toEqual([])
    expect(await wearLoot(w.deps, w.id, THIS_WEEK, true, 6)).toBe(false)
  })
})

describe('one lifter’s changes', () => {
  it('never touch another', async () => {
    const w = await world()
    const other = await w.connectDemo('other')
    await syncLifter(w.deps, other.id, w.clock.now())
    const theirs = async () => {
      const r = await w.rows()
      return [r.lifters.filter(l => l.id === other.id), r.fights.filter(f => f.lifterId === other.id), r.loot.filter(l => l.lifterId === other.id), r.workouts.filter(x => x.lifterId === other.id)]
    }
    const before = await theirs()
    await w.win()
    await wearLoot(w.deps, w.id, THIS_WEEK, true)
    await setExcluded(w.deps, w.id, ['back'], w.clock.now())
    await setUnit(w.deps, w.id, 'lb')
    await setLook(w.deps, w.id, startingLook(9))
    await w.db.delete(lifters).where(eq(lifters.id, w.id))
    expect(await theirs()).toEqual(before)
    await expect(gameView(w.deps, w.id, w.clock.now())).rejects.toThrow(LifterGoneError)
    expect(await swapBoss(w.deps, w.id, w.clock.now())).toBe(false)
  })
  it('is safe with workouts that hold nothing', async () => {
    const w = await world()
    w.user.workouts.push(hevyWorkout('2026-12-22T10:00:00Z', { title: '' }))
    await w.sync()
    expect((await w.view()).fight!.score.damage).toBe(0)
  })
})
