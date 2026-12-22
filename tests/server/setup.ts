import { randomBytes } from 'node:crypto'
import pg from 'pg'
import { type Db, openDb } from '../../server/db/client'
import { lifters, templates } from '../../server/db/schema'
import { type Config, readConfig } from '../../server/lib/config'
import { createHevy, sealTokens } from '../../server/lib/hevy'
import type { HevyWorkout } from '../../shared/game/read-hevy'
import { FakeHevy } from '../fake-hevy'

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
      hevyUserId: user.id, username, timeZone: 'Europe/Madrid', connectedAt: clock.now(),
      ...sealTokens({ accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: new Date(clock.now().getTime() + t.expires_in * 1000) }, config.tokenKey),
    }).returning()
    return { user, id: row!.id, tokens: t }
  }
  return { clock, fake, db, config, hevy, connect }
}

let made = 0
export const hevyWorkout = (start_time: string, over: Partial<HevyWorkout> = {}): HevyWorkout => ({
  id: `w${++made}`, title: 'Workout', description: '', routine_id: null, start_time, end_time: start_time, created_at: start_time, updated_at: start_time, exercises: [], ...over,
})
