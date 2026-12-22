import { randomBytes } from 'node:crypto'
import pg from 'pg'
import { type Db, openDb } from '../../server/db/client'
import { fights, lifters, loot, templates, workouts } from '../../server/db/schema'
import { type Config, readConfig } from '../../server/lib/config'
import { createHevy, sealTokens } from '../../server/lib/hevy'
import { demoSession, demoWorkouts } from '../../shared/game/demo'
import type { HevyWorkout } from '../../shared/game/read-hevy'
import { FakeHevy } from '../fake-hevy'
import { demoTemplates, toHevy } from '../hevy-data'

/** A clock tests can move. Waiting moves it too. */
export function fakeClock(start: string) {
  let time = Date.parse(start)
  return { now: () => new Date(time), advance: (ms: number) => { time += ms }, wait: async (ms: number) => { time += ms } }
}

async function create(): Promise<Db> {
  const server = process.env.TEST_DATABASE_URL
  if (!server) return openDb('memory://')
  const name = `test_${randomBytes(6).toString('hex')}`
  const admin = new pg.Client(server)
  await admin.connect()
  await admin.query(`create database ${name}`)
  await admin.end()
  const url = new URL(server)
  url.pathname = `/${name}`
  return openDb(url.href)
}

let shared: Promise<Db> | undefined
/** An empty database, in memory or on the server at TEST_DATABASE_URL. Each test file has one and empties it for every test. */
export async function testDb(): Promise<Db> {
  const db = await (shared ??= create())
  await db.delete(lifters)
  await db.delete(templates)
  return db
}

export const testConfig = (fake: FakeHevy, over: Record<string, string | undefined> = {}): Config => readConfig({
  HEVY_CLIENT_ID: fake.clientId, HEVY_CLIENT_SECRET: fake.clientSecret, SESSION_PASSWORD: 'x'.repeat(32),
  TOKEN_KEY: randomBytes(32).toString('base64'), PUBLIC_URL: 'http://localhost:3000', PUBLIC_CONTACT: 'hello@example.com', ...over,
})

let saved = 0
export async function testWorld(start = '2026-12-23T12:00:00Z') {
  const clock = fakeClock(start)
  const fake = new FakeHevy(clock.now)
  const db = await testDb()
  const config = testConfig(fake)
  const hevy = createHevy({ db, config, fetch: fake.fetch, now: clock.now, wait: clock.wait })
  const connect = async (username = 'sam') => {
    const user = fake.addUser(username)
    const t = fake.issue(user.id)
    const [row] = await db.insert(lifters).values({
      hevyUserId: user.id, username, timeZone: 'Europe/Madrid', connectedAt: clock.now(), syncDueAt: clock.now(),
      ...sealTokens({ accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: new Date(clock.now().getTime() + t.expires_in * 1000) }, config.tokenKey),
    }).returning()
    return { user, id: row!.id, tokens: t }
  }
  const deps = { db, config, hevy }
  /** Connects a lifter with the demo's 16 weeks: no legs for 19 days, one win in the last four weeks. */
  const connectDemo = async (username?: string) => {
    const lifter = await connect(username)
    lifter.user.workouts = demoWorkouts(clock.now()).map(toHevy)
    lifter.user.templates = demoTemplates
    return lifter
  }
  /** Saves a workout in the fake Hevy, now unless told otherwise. */
  const save = (user: { workouts: HevyWorkout[] }, kind: 'legs' | 'push', at = clock.now()) => {
    const workout = toHevy({ ...demoSession(kind, at), id: `${kind}-${at.toISOString()}-${++saved}` })
    workout.created_at = workout.updated_at = clock.now().toISOString()
    user.workouts.push(workout)
    return workout
  }
  const rows = async () => ({
    lifters: await db.select().from(lifters), workouts: await db.select().from(workouts).orderBy(workouts.hevyId),
    fights: await db.select().from(fights).orderBy(fights.weekStart), loot: await db.select().from(loot).orderBy(loot.weekStart, loot.buddy), templates: await db.select().from(templates).orderBy(templates.id),
  })
  return { clock, fake, db, config, hevy, deps, connect, connectDemo, save, rows }
}

export const HOUR = 3_600_000
export const DAY = 24 * HOUR

export { hevyWorkout, toHevy } from '../hevy-data'
