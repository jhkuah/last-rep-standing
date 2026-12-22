import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { lifters } from '../../server/db/schema'
import { createHevy, HevyUnavailableError, LifterGoneError, ReconnectError } from '../../server/lib/hevy'
import { hevyWorkout, testConfig, testWorld } from './setup'

const HOUR = 3_600_000
const reply = (status: number, body: unknown = {}) => () => new Response(JSON.stringify(body), { status })
const weeksBack = (n: number) => Array.from({ length: n }, (_, i) => hevyWorkout(new Date(Date.parse('2026-12-23T10:00:00Z') - i * 24 * HOUR).toISOString()))

describe('tokens', () => {
  it('are never stored readable', async () => {
    const { db, connect, tokens } = await testWorld().then(async w => ({ ...w, ...(await w.connect()) }))
    expect(connect).toBeDefined()
    const stored = JSON.stringify(await db.select().from(lifters))
    expect(stored).not.toContain(tokens.access_token)
    expect(stored).not.toContain(tokens.refresh_token)
  })

  it('are refreshed once when ten requests need it together', async () => {
    const { hevy, fake, clock, connect, db } = await testWorld()
    const { id, tokens } = await connect()
    clock.advance(2 * HOUR)
    await Promise.all(Array.from({ length: 10 }, () => hevy.templates(id)))
    expect(fake.refreshes).toBe(1)
    expect(fake.reused).toBe(0)
    clock.advance(2 * HOUR)
    await hevy.templates(id)
    expect(fake.refreshes).toBe(2)
    const stored = JSON.stringify(await db.select().from(lifters))
    expect(stored).not.toMatch(/access-|refresh-/)
    expect(stored).not.toContain(tokens.refresh_token)
  })

  it('are refreshed a minute before they end', async () => {
    const { hevy, fake, clock, connect } = await testWorld()
    const { id } = await connect()
    clock.advance(HOUR - 61_000)
    await hevy.templates(id)
    expect(fake.refreshes).toBe(0)
    clock.advance(2_000)
    await hevy.templates(id)
    expect(fake.refreshes).toBe(1)
  })

  it('are refreshed once when Hevy refuses one that should still work', async () => {
    const { hevy, fake, connect } = await testWorld()
    const { id } = await connect()
    let refused = 0
    fake.intercept = url => (url.pathname.startsWith('/v1') && refused++ < 3 ? reply(401)() : null)
    await Promise.all([hevy.templates(id), hevy.templates(id), hevy.templates(id)])
    expect(fake.refreshes).toBe(1)
    expect(fake.reused).toBe(0)
  })

  it('that keep being refused mean connecting again', async () => {
    const { hevy, fake, connect } = await testWorld()
    const { id } = await connect()
    fake.intercept = url => (url.pathname.startsWith('/v1') ? reply(401)() : null)
    await expect(hevy.templates(id)).rejects.toThrow(ReconnectError)
    expect(fake.refreshes).toBe(1)
  })

  it('lost on the way back lead to connecting again, and delete nothing', async () => {
    const { hevy, fake, clock, connect, db } = await testWorld()
    const { id } = await connect()
    clock.advance(2 * HOUR)
    fake.dropRefreshReply = true
    await expect(hevy.templates(id)).rejects.toThrow(HevyUnavailableError)
    await expect(hevy.templates(id)).rejects.toThrow(ReconnectError)
    expect(await db.select().from(lifters)).toHaveLength(1)
  })
})

describe('errors when refreshing', () => {
  it.each([
    [400, { error: 'invalid_grant' }, ReconnectError], [401, { error: 'invalid_grant' }, ReconnectError], [400, {}, ReconnectError], [401, 'not json', ReconnectError],
    [401, { error: 'invalid_client' }, HevyUnavailableError], [400, { error: 'invalid_client' }, HevyUnavailableError], [400, { error: 'unauthorized_client' }, HevyUnavailableError],
    [403, {}, HevyUnavailableError], [429, {}, HevyUnavailableError], [500, {}, HevyUnavailableError], [503, 'down', HevyUnavailableError], [200, {}, HevyUnavailableError], [200, { access_token: 'a' }, HevyUnavailableError], [200, { refresh_token: 'r' }, HevyUnavailableError], [200, 'not json', HevyUnavailableError],
  ])('%i %j', async (status, body, kind) => {
    const { hevy, fake, clock, connect } = await testWorld()
    const { id } = await connect()
    clock.advance(2 * HOUR)
    fake.intercept = url => (url.pathname === '/api/token' ? new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }) : null)
    await expect(hevy.templates(id)).rejects.toThrow(kind)
  })
})

describe('errors when reading', () => {
  it.each([400, 403, 429, 500, 502])('%i means Hevy cannot be used right now', async (status) => {
    const { hevy, fake, connect } = await testWorld()
    const { id } = await connect()
    fake.intercept = reply(status)
    await expect(hevy.workoutsSince(id, new Date(0))).rejects.toThrow(HevyUnavailableError)
    expect(fake.refreshes).toBe(0)
  })
  it('gives up after 10 seconds', async () => {
    const { db, config, connect } = await testWorld()
    const { id } = await connect()
    let signal: AbortSignal | null | undefined
    const hevy = createHevy({ db, config, now: () => new Date('2026-12-23T12:00:00Z'), fetch: async (_, init) => { signal = init?.signal; throw new DOMException('timed out', 'TimeoutError') } })
    await expect(hevy.templates(id)).rejects.toThrow(HevyUnavailableError)
    expect(signal).toBeInstanceOf(AbortSignal)
  })
  it('never puts tokens, secrets or replies in the message', async () => {
    const { hevy, fake, clock, config, connect } = await testWorld()
    const { id, tokens } = await connect()
    clock.advance(2 * HOUR)
    fake.intercept = reply(500, { leaked: tokens.refresh_token })
    const error = await hevy.templates(id).catch(e => e as Error)
    const text = `${(error as Error).message} ${JSON.stringify(error)} ${String((error as Error).cause ?? '')}`
    for (const secret of [tokens.refresh_token, tokens.access_token, config.hevyClientSecret]) expect(text).not.toContain(secret)
  })
  it('says when the lifter no longer exists', async () => {
    const { hevy, connect, db } = await testWorld()
    const { id } = await connect()
    await db.delete(lifters).where(eq(lifters.id, id))
    await expect(hevy.templates(id)).rejects.toThrow(LifterGoneError)
  })
})

describe('workoutsSince', () => {
  it('asks for ten at a time and stops after a page that is entirely older', async () => {
    const { hevy, fake, connect } = await testWorld()
    const { id, user } = await connect()
    user.workouts = weeksBack(60)
    const found = await hevy.workoutsSince(id, new Date('2026-12-08T00:00:00Z'))
    expect(found).toHaveLength(16)
    expect(fake.requests).toEqual([1, 2, 3].map(p => `GET /v1/workouts?page=${p}&pageSize=10`))
  })
  it('reads everything if Hevy lists the oldest first', async () => {
    const { hevy, fake, connect } = await testWorld()
    const { id } = await connect()
    const oldestFirst = weeksBack(60).toReversed()
    fake.intercept = (url) => {
      const page = Number(url.searchParams.get('page'))
      return new Response(JSON.stringify({ page, page_count: 6, workouts: oldestFirst.slice((page - 1) * 10, page * 10) }))
    }
    expect(await hevy.workoutsSince(id, new Date('2026-12-08T00:00:00Z'))).toHaveLength(16)
  })
  it('stops at the last page, also when there is nothing or the page is missing', async () => {
    const { hevy, fake, connect } = await testWorld()
    const { id, user } = await connect()
    expect(await hevy.workoutsSince(id, new Date(0))).toEqual([])
    user.workouts = weeksBack(20)
    expect(await hevy.workoutsSince(id, new Date(0))).toHaveLength(20)
    fake.intercept = reply(404)
    expect(await hevy.workoutsSince(id, new Date(0))).toEqual([])
  })
})

describe('other reads', () => {
  it('finds one workout, or null', async () => {
    const { hevy, fake, connect } = await testWorld()
    const { id, user } = await connect()
    user.workouts = weeksBack(3)
    expect(await hevy.workout(id, user.workouts[1]!.id)).toEqual(user.workouts[1])
    expect(await hevy.workout(id, 'missing')).toBeNull()
    await hevy.workout(id, '../user/info?x=1')
    expect(fake.requests.at(-1)).toBe('GET /v1/workouts/..%2Fuser%2Finfo%3Fx%3D1')
  })
  it('reads every page of events and exercises', async () => {
    const { hevy, fake, connect } = await testWorld()
    const { id, user } = await connect()
    user.events = weeksBack(23).map(workout => ({ at: workout.updated_at, event: { type: 'updated' as const, workout } }))
    user.events.push({ at: '2026-12-23T11:00:00.000Z', event: { type: 'deleted', id: 'gone' } })
    expect(await hevy.eventsSince(id, new Date('2026-12-10T00:00:00Z'))).toHaveLength(15)
    expect(fake.requests).toEqual([1, 2].map(p => `GET /v1/workouts/events?page=${p}&pageSize=10&since=2026-12-10T00%3A00%3A00.000Z`))
    user.templates = Array.from({ length: 250 }, (_, i) => ({ id: `t${i}`, title: 'x', type: 'weight_reps', primary_muscle_group: 'chest', secondary_muscle_groups: [], is_custom: false }))
    expect(await hevy.templates(id)).toHaveLength(250)
    expect(fake.requests.at(-1)).toBe('GET /v1/exercise_templates?page=3&pageSize=100')
  })
  it('swaps a code for tokens once', async () => {
    const { hevy, fake, clock } = await testWorld()
    const user = fake.addUser('jo')
    const code = fake.code(user.id)
    const result = await hevy.exchangeCode(code)
    expect(result).toMatchObject({ userId: user.id, username: 'jo' })
    expect(result.tokens.expiresAt).toEqual(new Date(clock.now().getTime() + HOUR))
    await expect(hevy.exchangeCode(code)).rejects.toThrow(ReconnectError)
  })
  it('sends the client secret only to the sign-in address, never in a URL', async () => {
    const { db, fake } = await testWorld()
    const seen: { url: string; body: unknown }[] = []
    const config = testConfig(fake)
    const hevy = createHevy({ db, config, fetch: async (input, init) => { seen.push({ url: String(input), body: init?.body }); return fake.fetch(input, init) } })
    await hevy.exchangeCode(fake.code(fake.addUser('jo').id))
    expect(seen).toHaveLength(1)
    expect(seen[0]!.url).toBe('https://hevy.com/api/token')
    expect(String(seen[0]!.body)).toContain(config.hevyClientSecret)
  })
})

describe('request budget', () => {
  it('lets 900 through in 5 minutes, and makes the next one wait', async () => {
    const { hevy, clock, connect } = await testWorld()
    const { id } = await connect()
    const start = clock.now().getTime()
    for (let i = 0; i < 900; i++) await hevy.workout(id, 'x')
    expect(clock.now().getTime()).toBe(start)
    await hevy.workout(id, 'x')
    expect(clock.now().getTime()).toBe(start + 5 * 60_000)
  })
})
