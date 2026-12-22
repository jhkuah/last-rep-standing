import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { lifters } from '../../server/db/schema'
import { gameView } from '../../server/lib/fights'
import { syncIfOld, syncLifter } from '../../server/lib/sync'
import { runDue } from '../../server/lib/worker'
import { DAY, HOUR, testWorld } from './setup'

const down = () => new Response('busy', { status: 503 })

describe('first sync', () => {
  it('creates four replayed fights and this week’s, which already counts Monday', async () => {
    const w = await testWorld()
    const { id, user } = await w.connectDemo()
    w.save(user, 'push', new Date('2026-12-21T18:00:00Z'))
    expect(await syncLifter(w.deps, id, w.clock.now())).toBe('ok')
    const { fights } = await w.rows()
    expect(fights.map(f => [f.weekStart, f.replayed])).toEqual([['2026-11-23', true], ['2026-11-30', true], ['2026-12-07', true], ['2026-12-14', true], ['2026-12-21', false]])
    const view = await gameView(w.deps, id, w.clock.now())
    expect(view).toMatchObject({ status: 'ready', stale: false, username: 'sam', updatedAt: '2026-12-23T12:00:00.000Z' })
    expect(view.fight).toMatchObject({ setup: { bossId: 'dodger', timeZone: 'Europe/Madrid' }, daysLeft: 5, won: false })
    expect(view.fight!.score.days[0]!.damage).toBeGreaterThan(0)
    expect(view.replay).toHaveLength(4)
  })

  it('never gives two weeks in a row the same boss, except Past You', async () => {
    const w = await testWorld()
    const { id } = await w.connectDemo()
    await syncLifter(w.deps, id, w.clock.now())
    const bosses = (await w.rows()).fights.map(f => f.setup.bossId)
    bosses.slice(1).forEach((boss, i) => expect(boss === 'past' || boss !== bosses[i]).toBe(true))
  })

  it('stores nothing the game does not use', async () => {
    const w = await testWorld()
    const { id } = await w.connectDemo()
    await syncLifter(w.deps, id, w.clock.now())
    expect(JSON.stringify(await w.rows())).not.toContain('private words')
  })

  it('works for someone with no workouts', async () => {
    const w = await testWorld()
    const { id } = await w.connect()
    expect(await syncLifter(w.deps, id, w.clock.now())).toBe('ok')
    expect((await gameView(w.deps, id, w.clock.now())).fight!.setup.bossId).toBe('gymtimidator')
  })

  it('stays loading while Hevy is down, and the worker keeps trying', async () => {
    const w = await testWorld()
    const { id } = await w.connectDemo()
    expect(await gameView(w.deps, id, w.clock.now())).toMatchObject({ status: 'loading', stale: false, fight: null })
    w.fake.intercept = down
    expect(await syncLifter(w.deps, id, w.clock.now())).toBe('unavailable')
    expect(await gameView(w.deps, id, w.clock.now())).toMatchObject({ status: 'loading', stale: true, fight: null, updatedAt: null })
    w.fake.intercept = null
    expect(await runDue(w.deps, w.clock.now())).toBe(0)
    w.clock.advance(HOUR / 60)
    expect(await runDue(w.deps, w.clock.now())).toBe(1)
    expect(await gameView(w.deps, id, w.clock.now())).toMatchObject({ status: 'ready', stale: false })
  })
})

describe('later syncs', () => {
  it('leave identical rows when nothing changed', async () => {
    const w = await testWorld()
    const { id } = await w.connectDemo()
    await syncLifter(w.deps, id, w.clock.now())
    const before = await w.rows()
    await syncLifter(w.deps, id, w.clock.now())
    expect(await w.rows()).toEqual(before)
  })

  it('ask only for news, and pick up a new workout even if events do not list it', async () => {
    const w = await testWorld()
    const { id, user } = await w.connectDemo()
    await syncLifter(w.deps, id, w.clock.now())
    w.fake.requests.length = 0
    w.clock.advance(HOUR)
    w.save(user, 'legs')
    await syncLifter(w.deps, id, w.clock.now())
    expect(w.fake.requests.filter(r => r.includes('events'))).toEqual(['GET /v1/workouts/events?page=1&pageSize=10&since=2026-12-23T11%3A55%3A00.000Z'])
    expect(w.fake.requests.length).toBeLessThanOrEqual(4)
    expect((await gameView(w.deps, id, w.clock.now())).fight!.score.goal!.have).toBeGreaterThan(0)
  })

  it('find a workout saved while we could not ask for a week', async () => {
    const w = await testWorld()
    const { id, user } = await w.connectDemo()
    await syncLifter(w.deps, id, w.clock.now())
    const missed = w.save(user, 'legs', new Date(w.clock.now().getTime() + HOUR))
    w.clock.advance(7 * DAY)
    await syncLifter(w.deps, id, w.clock.now())
    expect((await w.rows()).workouts.map(x => x.hevyId)).toContain(missed.id)
  })

  it('apply an edit and a deletion', async () => {
    const w = await testWorld()
    const { id, user } = await w.connectDemo()
    const saved = w.save(user, 'legs')
    await syncLifter(w.deps, id, w.clock.now())
    const damage = async () => (await gameView(w.deps, id, w.clock.now())).fight!.score.fullDamage
    const full = await damage()

    w.clock.advance(HOUR)
    const edited = { ...saved, updated_at: w.clock.now().toISOString(), exercises: saved.exercises.slice(0, 1) }
    user.workouts = user.workouts.map(x => (x.id === saved.id ? edited : x))
    user.events.push({ at: edited.updated_at, event: { type: 'updated', workout: edited } })
    await syncLifter(w.deps, id, w.clock.now())
    const less = await damage()
    expect(less).toBeGreaterThan(0)
    expect(less).toBeLessThan(full)

    w.clock.advance(HOUR)
    user.workouts = user.workouts.filter(x => x.id !== saved.id)
    user.events.push({ at: w.clock.now().toISOString(), event: { type: 'deleted', id: saved.id } })
    await syncLifter(w.deps, id, w.clock.now())
    expect(await damage()).toBe(0)
  })

  it('end correctly when an edit and a deletion arrive for a workout we never saw', async () => {
    const w = await testWorld()
    const { id, user } = await w.connectDemo()
    await syncLifter(w.deps, id, w.clock.now())
    w.clock.advance(HOUR)
    const [gone, kept] = [w.save(user, 'legs'), w.save(user, 'push')]
    const at = w.clock.now().toISOString()
    user.workouts = user.workouts.filter(x => x.id !== gone.id)
    user.events.push({ at, event: { type: 'updated', workout: gone } }, { at, event: { type: 'deleted', id: gone.id } }, { at, event: { type: 'updated', workout: kept } })
    await syncLifter(w.deps, id, w.clock.now(), [gone.id, kept.id])
    const ids = (await w.rows()).workouts.map(x => x.hevyId)
    expect(ids).toContain(kept.id)
    expect(ids).not.toContain(gone.id)
  })

  it('never replace a workout with an older version of it', async () => {
    const w = await testWorld()
    const { id, user } = await w.connectDemo()
    const saved = w.save(user, 'legs')
    saved.updated_at = '2026-12-23T11:00:00Z'
    await syncLifter(w.deps, id, w.clock.now())
    const old = { ...saved, title: 'Old', updated_at: '2026-12-23T10:59:59+00:00' }
    user.workouts = user.workouts.map(x => (x.id === saved.id ? old : x))
    await syncLifter(w.deps, id, w.clock.now())
    expect((await w.rows()).workouts.find(x => x.hevyId === saved.id)!.data.title).toBe('Leg day')
  })

  it('delete workouts older than 16 weeks', async () => {
    const w = await testWorld()
    const { id } = await w.connectDemo()
    await syncLifter(w.deps, id, w.clock.now())
    w.clock.advance(21 * DAY)
    await syncLifter(w.deps, id, w.clock.now())
    const oldest = Math.min(...(await w.rows()).workouts.map(x => x.startedAt.getTime()))
    expect(oldest).toBeGreaterThanOrEqual(w.clock.now().getTime() - 112 * DAY)
  })
})

describe('exercises', () => {
  const custom = (id: string) => ({ id, title: 'Sissy squat', type: 'weight_reps', primary_muscle_group: 'quadriceps', secondary_muscle_groups: [], is_custom: true })
  it('count a newly made leg exercise as legs, and read the list only when needed', async () => {
    const w = await testWorld()
    const { id, user } = await w.connectDemo()
    await syncLifter(w.deps, id, w.clock.now())
    const lists = () => w.fake.requests.filter(r => r.includes('exercise_templates')).length
    expect(lists()).toBe(1)
    w.clock.advance(HOUR)
    const workout = w.save(user, 'legs')
    for (const e of workout.exercises) e.exercise_template_id = 'mine'
    user.templates = [...user.templates, custom('mine')]
    await syncLifter(w.deps, id, w.clock.now())
    expect(lists()).toBe(2)
    expect((await gameView(w.deps, id, w.clock.now())).fight!.score.goal!.have).toBeGreaterThan(5)
    await syncLifter(w.deps, id, w.clock.now())
    expect(lists()).toBe(2)
    const rows = await w.rows()
    expect(rows.templates.find(t => t.id === 'mine')!.lifterId).toBe(id)
    expect(rows.templates.filter(t => t.lifterId === null)).toHaveLength(user.templates.length - 1)
  })
  it('are asked for by name when Hevy leaves them out of its list', async () => {
    const w = await testWorld()
    const { id, user } = await w.connectDemo()
    for (const e of w.save(user, 'legs').exercises) e.exercise_template_id = 'hidden'
    user.unlisted = [custom('hidden')]
    expect(await syncLifter(w.deps, id, w.clock.now())).toBe('ok')
    expect((await gameView(w.deps, id, w.clock.now())).fight!.score.goal!.have).toBeGreaterThan(5)
    expect((await w.rows()).templates.find(t => t.id === 'hidden')).toMatchObject({ lifterId: id, muscleGroup: 'legs', kind: 'weighted' })
  })
  it('do not stop a sync when Hevy refuses to show one', async () => {
    const w = await testWorld()
    const { id, user } = await w.connectDemo()
    for (const e of w.save(user, 'legs').exercises) e.exercise_template_id = 'secret'
    w.fake.intercept = url => (url.pathname.endsWith('/secret') ? new Response('{"error":"Forbidden"}', { status: 403 }) : null)
    expect(await syncLifter(w.deps, id, w.clock.now())).toBe('ok')
    expect((await gameView(w.deps, id, w.clock.now())).fight!.score.goal!.have).toBe(0)
  })
  it('are tried again later when Hevy is down for one', async () => {
    const w = await testWorld()
    const { id, user } = await w.connectDemo()
    for (const e of w.save(user, 'legs').exercises) e.exercise_template_id = 'hidden'
    user.unlisted = [custom('hidden')]
    w.fake.intercept = url => (url.pathname.endsWith('/hidden') ? down() : null)
    expect(await syncLifter(w.deps, id, w.clock.now())).toBe('unavailable')
    w.fake.intercept = null
    expect(await syncLifter(w.deps, id, w.clock.now())).toBe('ok')
    expect((await gameView(w.deps, id, w.clock.now())).fight!.score.goal!.have).toBeGreaterThan(5)
  })
  it('ask once, not at every sync, for an exercise Hevy does not know', async () => {
    const w = await testWorld()
    const { id, user } = await w.connectDemo()
    for (const e of w.save(user, 'legs').exercises) e.exercise_template_id = 'deleted'
    for (let i = 0; i < 3; i++) await syncLifter(w.deps, id, w.clock.now())
    expect(w.fake.requests.filter(r => r.includes('exercise_templates'))).toEqual(['GET /v1/exercise_templates?page=1&pageSize=100', 'GET /v1/exercise_templates/deleted'])
  })
  it('keep each lifter’s own exercises apart', async () => {
    const w = await testWorld()
    const a = await w.connectDemo('a')
    const b = await w.connectDemo('b')
    for (const { user } of [a, b]) {
      for (const e of w.save(user, 'legs').exercises) e.exercise_template_id = 'same'
      user.templates = [...user.templates, custom('same')]
    }
    b.user.templates = b.user.templates.map(t => (t.id === 'same' ? { ...t, primary_muscle_group: 'chest' } : t))
    await syncLifter(w.deps, a.id, w.clock.now())
    await syncLifter(w.deps, b.id, w.clock.now())
    expect((await w.rows()).templates.filter(t => t.id === 'same').map(t => t.muscleGroup).sort()).toEqual(['chest', 'legs'])
    expect((await gameView(w.deps, a.id, w.clock.now())).fight!.score.goal!.have).toBeGreaterThan(5)
    expect((await gameView(w.deps, b.id, w.clock.now())).fight!.score.goal!.have).toBe(0)
  })
})

describe('trouble', () => {
  it('keeps the last fight while Hevy is down', async () => {
    const w = await testWorld()
    const { id, user } = await w.connectDemo()
    w.save(user, 'push')
    await syncLifter(w.deps, id, w.clock.now())
    const before = await gameView(w.deps, id, w.clock.now())
    w.clock.advance(2 * HOUR)
    w.fake.intercept = down
    expect(await syncLifter(w.deps, id, w.clock.now())).toBe('unavailable')
    const after = await gameView(w.deps, id, w.clock.now())
    expect(after).toMatchObject({ status: 'ready', stale: true, updatedAt: before.updatedAt })
    expect(after.fight!.score).toEqual(before.fight!.score)
    w.fake.intercept = null
    await syncLifter(w.deps, id, w.clock.now())
    expect((await gameView(w.deps, id, w.clock.now())).stale).toBe(false)
    expect((await w.rows()).lifters[0]!.syncDueAt, 'no extra try is left waiting').toBeNull()
  })

  it('meets a new boss on Monday even if Hevy is down', async () => {
    const w = await testWorld()
    const { id } = await w.connectDemo()
    await syncLifter(w.deps, id, w.clock.now())
    w.fake.intercept = down
    w.clock.advance(5 * DAY)
    const view = await gameView(w.deps, id, w.clock.now())
    expect(view.fight!.setup.weekStart).toBe('2026-12-28')
    expect(view.lastFight!.weekStart).toBe('2026-12-21')
  })

  it('asks to connect again, keeps everything for 7 days, then deletes it', async () => {
    const w = await testWorld()
    const { id, user } = await w.connectDemo()
    await syncLifter(w.deps, id, w.clock.now())
    const before = await w.rows()
    expect(before.loot).toHaveLength(1)
    user.revoked = true
    expect(await syncLifter(w.deps, id, w.clock.now())).toBe('reconnect')
    expect((await gameView(w.deps, id, w.clock.now())).status).toBe('reconnect')
    w.clock.advance(6 * DAY + 23 * HOUR)
    await runDue(w.deps, w.clock.now())
    // no new boss is chosen from workouts that may be missing days
    expect((await gameView(w.deps, id, w.clock.now())).fight).toBeNull()
    const kept = await w.rows()
    expect([kept.fights, kept.loot, kept.workouts]).toEqual([before.fights, before.loot, before.workouts])
    w.clock.advance(2 * HOUR)
    await runDue(w.deps, w.clock.now())
    const { templates, ...left } = await w.rows()
    expect(left).toEqual({ lifters: [], workouts: [], fights: [], loot: [] })
    expect(templates.every(t => t.lifterId === null)).toBe(true)
  })

  it('recovers by itself if Hevy accepts us again', async () => {
    const w = await testWorld()
    const { id, user } = await w.connectDemo()
    await syncLifter(w.deps, id, w.clock.now())
    user.revoked = true
    await syncLifter(w.deps, id, w.clock.now())
    user.revoked = false
    w.clock.advance(25 * HOUR)
    expect(await runDue(w.deps, w.clock.now())).toBe(1)
    expect(await gameView(w.deps, id, w.clock.now())).toMatchObject({ status: 'ready', stale: false })
    expect((await w.rows()).lifters[0]!.reconnectSince).toBeNull()
  })

  it('leaves nothing behind when the lifter disconnects during a sync', async () => {
    for (const moment of ['/v1/workouts', '/v1/exercise_templates']) {
      const w = await testWorld()
      const { id } = await w.connectDemo()
      w.fake.intercept = async (url) => {
        if (url.pathname === moment) await w.db.delete(lifters).where(eq(lifters.id, id))
        return null
      }
      expect(await syncLifter(w.deps, id, w.clock.now())).toBe('gone')
      const { lifters: l, workouts, fights, loot, templates } = await w.rows()
      expect([l, workouts, fights, loot, templates.filter(t => t.lifterId)]).toEqual([[], [], [], [], []])
    }
    const w = await testWorld()
    expect(await syncLifter(w.deps, '00000000-0000-4000-8000-000000000000', w.clock.now())).toBe('gone')
  })
})

describe('runDue', () => {
  it('syncs lifters who are due or were last synced over 24 hours ago', async () => {
    const w = await testWorld()
    const { id } = await w.connectDemo()
    expect(await runDue(w.deps, w.clock.now())).toBe(1)
    w.clock.advance(23 * HOUR)
    expect(await runDue(w.deps, w.clock.now())).toBe(0)
    w.clock.advance(2 * HOUR)
    expect(await runDue(w.deps, w.clock.now())).toBe(1)
    expect(await runDue(w.deps, w.clock.now())).toBe(0)
    await w.db.update(lifters).set({ syncDueAt: w.clock.now() }).where(eq(lifters.id, id))
    expect(await runDue(w.deps, w.clock.now())).toBe(1)
  })
  it('carries on when one lifter fails in an unexpected way', async () => {
    const w = await testWorld()
    const broken = await w.connectDemo('broken')
    const fine = await w.connectDemo('fine')
    await w.db.update(lifters).set({ accessToken: 'not sealed' }).where(eq(lifters.id, broken.id))
    expect(await runDue(w.deps, w.clock.now())).toBe(2)
    expect((await gameView(w.deps, fine.id, w.clock.now())).status).toBe('ready')
    expect(await runDue(w.deps, w.clock.now()), 'the broken one waits before the next try').toBe(0)
  })
  it('keeps a mark that arrives while a sync is running', async () => {
    const w = await testWorld()
    const { id } = await w.connectDemo()
    // also when the try before this one failed
    w.fake.intercept = down
    await syncLifter(w.deps, id, w.clock.now())
    const start = w.clock.now()
    let marked = false
    w.fake.intercept = async () => {
      if (!marked) { marked = true; w.clock.advance(1000); await w.db.update(lifters).set({ syncDueAt: w.clock.now() }).where(eq(lifters.id, id)) }
      return null
    }
    await syncLifter(w.deps, id, start)
    expect((await w.rows()).lifters[0]!.syncDueAt).toEqual(w.clock.now())
    expect(await runDue(w.deps, w.clock.now())).toBe(1)
  })
})

describe('syncIfOld', () => {
  it('reads from Hevy at most every 2 minutes, unless something is due', async () => {
    const w = await testWorld()
    const { id, user } = await w.connectDemo()
    const reads = async (what: () => Promise<unknown>) => { w.fake.requests.length = 0; await what(); return w.fake.requests.length }
    const open = () => syncIfOld(w.deps, id, w.clock.now())
    const both = await reads(() => Promise.all([open(), open()]))
    expect(both).toBeGreaterThan(0)
    expect(w.fake.requests.filter(r => r.includes('page=1&') && r.includes('/v1/workouts'))).toHaveLength(1)
    w.clock.advance(119_000)
    expect(await reads(open)).toBe(0)
    await w.db.update(lifters).set({ syncDueAt: w.clock.now() }).where(eq(lifters.id, id))
    expect(await reads(open)).toBeGreaterThan(0)
    w.clock.advance(121_000)
    expect(await reads(open)).toBeGreaterThan(0)
    w.clock.advance(121_000)
    w.fake.intercept = down
    await open()
    expect(await reads(open), 'waits after a failure').toBe(0)
    w.fake.intercept = null
    user.revoked = true
    w.clock.advance(HOUR)
    await open()
    expect(await reads(open), 'access ended').toBe(0)
  })
})
