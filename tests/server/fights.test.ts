import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { fights, lifters } from '../../server/db/schema'
import { gameView, setExcluded, setLook, setRecovery, setUnit, swapBoss, wearLoot } from '../../server/lib/fights'
import { LifterGoneError } from '../../server/lib/hevy'
import { syncLifter } from '../../server/lib/sync'
import { startingLook } from '../../shared/game/rewards'
import { DAY, HOUR, hevyWorkout, testWorld, toHevy } from './setup'
import { ex, workout } from '../helpers'

const THIS_WEEK = '2026-12-21'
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
    expect(view.fight).toMatchObject({ won: true, canSwap: false })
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
    expect(after.fight).toMatchObject({ won: true, score: { won: false, damage: 0 } })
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
    expect(loot.map(l => l.weekStart)).toEqual([wins.at(-1)!.weekStart])
    const view = await gameView(w.deps, id, w.clock.now())
    expect(view.fighter.wins).toBe(0)
    expect(view.trophies).toHaveLength(wins.length)
    expect(view.trophies.map(t => t.weekStart)).toEqual(wins.map(f => f.weekStart).reverse())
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
  it('is refused after a win', async () => {
    const w = await world()
    await w.win()
    expect(await swapBoss(w.deps, w.id, w.clock.now())).toBe(false)
    expect((await w.fight()).setup.bossId).toBe('dodger')
  })
  it('can win at once with damage already done', async () => {
    const w = await world()
    await w.db.update(fights).set({ setup: { ...(await w.fight()).setup, health: 99_999 } }).where(eq(fights.weekStart, THIS_WEEK))
    await w.win()
    expect((await w.fight()).wonAt).toBeNull()
    expect(await swapBoss(w.deps, w.id, w.clock.now())).toBe(true)
    expect((await w.view()).fight!.won).toBe((await w.view()).fight!.score.won)
    expect(await bossParts(w)).toHaveLength((await w.fight()).wonAt ? 1 : 0)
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
  it('waits for next week after a win', async () => {
    const w = await world()
    await w.win()
    await setExcluded(w.deps, w.id, ['legs'], w.clock.now())
    expect((await w.fight()).setup.bossId).toBe('dodger')
    expect((await w.rows()).lifters[0]!.excluded).toEqual(['legs'])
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
  it('cannot change after a win', async () => {
    const w = await world()
    await w.win()
    expect(await setRecovery(w.deps, w.id, true, w.clock.now())).toBe(false)
    expect((await w.fight()).recovery).toBe(false)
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
  const buddyParts = async (w: Awaited<ReturnType<typeof world>>) => (await w.rows()).loot.filter(l => l.buddy)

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
    expect(fighter.loot.filter(l => l.buddy).map(l => l.from)).toEqual(buddies!.beaten.map(b => b.name))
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
