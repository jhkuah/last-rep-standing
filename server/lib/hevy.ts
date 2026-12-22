import { eq, sql } from 'drizzle-orm'
import type { HevyTemplate, HevyWorkout } from '../../shared/game/read-hevy'
import type { Db, Queries } from '../db/client'
import { lifters } from '../db/schema'
import type { Config } from './config'
import { open, seal } from './secrets'

export interface TokenSet { accessToken: string; refreshToken: string; expiresAt: Date }
export type HevyEvent = { type: 'updated'; workout: HevyWorkout } | { type: 'deleted'; id: string; deleted_at?: string }
export interface HevyClient {
  exchangeCode(code: string): Promise<{ userId: string; username: string; tokens: TokenSet }>
  workoutsSince(lifterId: string, since: Date): Promise<HevyWorkout[]>
  /** Null when Hevy does not have it. */
  workout(lifterId: string, id: string): Promise<HevyWorkout | null>
  eventsSince(lifterId: string, since: Date): Promise<HevyEvent[]>
  templates(lifterId: string): Promise<HevyTemplate[]>
  /** One exercise, also when the list leaves it out. Null when Hevy does not have it or will not show it. */
  template(lifterId: string, id: string): Promise<HevyTemplate | null>
}

/** Hevy no longer accepts our tokens for this lifter. Connecting again fixes it. */
export class ReconnectError extends Error {}
/** Hevy is down, slow or refusing us as an app. Trying later may work. */
export class HevyUnavailableError extends Error {}
/** The lifter disconnected in the meantime. */
export class LifterGoneError extends Error {}

const TIMEOUT = 10_000
const MARGIN = 60_000
/** Hevy allows 1,000 requests in 5 minutes. */
const BUDGET = 900
const WINDOW = 5 * 60_000
/** These mean our app's own details are wrong, so no lifter should lose anything. */
const OUR_FAULT = ['invalid_client', 'unauthorized_client']

/** The columns that hold a lifter's tokens. */
export const sealTokens = (tokens: TokenSet, key: Buffer) => ({
  accessToken: seal(tokens.accessToken, key), refreshToken: seal(tokens.refreshToken, key), tokenExpiresAt: tokens.expiresAt,
})

interface Options {
  db: Db; config: Config; fetch?: typeof globalThis.fetch; now?: () => Date; wait?: (ms: number) => Promise<void>
}

export function createHevy({ db, config, fetch = globalThis.fetch, now = () => new Date(), wait = ms => new Promise(r => setTimeout(r, ms)) }: Options): HevyClient {
  const sent: number[] = []
  let line: Promise<void> = Promise.resolve()

  /** Waits until another request fits in the budget. First come, first served. */
  const turn = () => line = line.then(async () => {
    for (;;) {
      const time = now().getTime()
      while (sent.length && sent[0]! <= time - WINDOW) sent.shift()
      if (sent.length < BUDGET) break
      await wait(sent[0]! + WINDOW - time)
    }
    sent.push(now().getTime())
  })

  /** Errors say what happened, never what was sent or received. */
  async function send(url: string, init: RequestInit): Promise<{ status: number; body: unknown }> {
    let response: Response
    let text: string
    try {
      response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT) })
      text = await response.text()
    }
    catch {
      throw new HevyUnavailableError('Hevy could not be reached')
    }
    try { return { status: response.status, body: JSON.parse(text) } }
    catch { return { status: response.status, body: null } }
  }

  async function requestTokens(form: Record<string, string>) {
    const { status, body } = await send(`${config.hevyAuthBase}/api/token`, {
      method: 'POST', body: new URLSearchParams({ ...form, client_id: config.hevyClientId, client_secret: config.hevyClientSecret }),
    })
    const reply = (body ?? {}) as Record<string, unknown>
    if (OUR_FAULT.includes(String(reply.error))) {
      console.error('Hevy refused our app. Check HEVY_CLIENT_ID and HEVY_CLIENT_SECRET.')
      throw new HevyUnavailableError('Hevy refused our app')
    }
    if (status === 400 || status === 401) throw new ReconnectError('Hevy no longer accepts this connection')
    if (status !== 200 || typeof reply.access_token !== 'string' || typeof reply.refresh_token !== 'string') throw new HevyUnavailableError(`Hevy answered ${status} for tokens`)
    const seconds = Number(reply.expires_in) || 3600
    const tokens: TokenSet = { accessToken: reply.access_token, refreshToken: reply.refresh_token, expiresAt: new Date(now().getTime() + seconds * 1000) }
    return { reply, tokens }
  }

  async function storedTokens(queries: Queries, lifterId: string): Promise<TokenSet> {
    const [row] = await queries.select({ accessToken: lifters.accessToken, refreshToken: lifters.refreshToken, expiresAt: lifters.tokenExpiresAt }).from(lifters).where(eq(lifters.id, lifterId))
    if (!row) throw new LifterGoneError('This lifter has disconnected')
    return { accessToken: open(row.accessToken, config.tokenKey), refreshToken: open(row.refreshToken, config.tokenKey), expiresAt: row.expiresAt }
  }

  /** A token that works now. Pass one Hevy just refused as `refused` to get another. */
  async function accessToken(lifterId: string, refused?: string): Promise<string> {
    const usable = (t: TokenSet) => t.accessToken !== refused && t.expiresAt.getTime() - now().getTime() > MARGIN
    const stored = await storedTokens(db, lifterId)
    if (usable(stored)) return stored.accessToken
    // A refresh token works once, so only one request may use it. The others wait here and find the new tokens.
    return db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${lifterId}))`)
      const current = await storedTokens(tx, lifterId)
      if (usable(current)) return current.accessToken
      const { tokens } = await requestTokens({ grant_type: 'refresh_token', refresh_token: current.refreshToken })
      await tx.update(lifters).set(sealTokens(tokens, config.tokenKey)).where(eq(lifters.id, lifterId))
      return tokens.accessToken
    })
  }

  /** Null when Hevy answers with one of the `absent` statuses. */
  async function get<T>(lifterId: string, path: string, absent = [404]): Promise<T | null> {
    let token = await accessToken(lifterId)
    for (let tries = 1; ; tries++) {
      await turn()
      const { status, body } = await send(`${config.hevyApiBase}${path}`, { headers: { Authorization: `Bearer ${token}` } })
      if (status === 200 && body) return body as T
      if (absent.includes(status)) return null
      if (status !== 401) throw new HevyUnavailableError(`Hevy answered ${status}`)
      if (tries === 2) throw new ReconnectError('Hevy no longer accepts this connection')
      token = await accessToken(lifterId, token)
    }
  }

  async function* pages<T>(lifterId: string, path: string, key: string, params: Record<string, string>): AsyncGenerator<T[]> {
    for (let page = 1; ; page++) {
      const reply = await get<{ page_count: number } & Record<string, T[]>>(lifterId, `${path}?${new URLSearchParams({ page: String(page), ...params })}`)
      if (!reply?.[key]?.length) return
      yield reply[key]
      if (page >= reply.page_count) return
    }
  }
  async function all<T>(...args: Parameters<typeof pages>) {
    const found: T[] = []
    for await (const page of pages<T>(...args)) found.push(...page)
    return found
  }

  return {
    async exchangeCode(code) {
      const { reply, tokens } = await requestTokens({ grant_type: 'authorization_code', code })
      if (typeof reply.user_id !== 'string') throw new HevyUnavailableError('Hevy did not say who connected')
      return { userId: reply.user_id, username: String(reply.username ?? 'lifter'), tokens }
    },
    async workoutsSince(lifterId, since) {
      const found: HevyWorkout[] = []
      const time = (w: HevyWorkout) => Date.parse(w.start_time)
      for await (const page of pages<HevyWorkout>(lifterId, '/v1/workouts', 'workouts', { pageSize: '10' })) {
        const wanted = page.filter(w => time(w) >= since.getTime())
        found.push(...wanted)
        // Hevy does not promise an order, so stop early only when this page runs from new to old
        if (!wanted.length && time(page[0]!) >= time(page.at(-1)!)) break
      }
      return found
    },
    workout: (lifterId, id) => get(lifterId, `/v1/workouts/${encodeURIComponent(id)}`),
    eventsSince: (lifterId, since) => all(lifterId, '/v1/workouts/events', 'events', { pageSize: '10', since: since.toISOString() }),
    templates: lifterId => all(lifterId, '/v1/exercise_templates', 'exercise_templates', { pageSize: '100' }),
    template: (lifterId, id) => get(lifterId, `/v1/exercise_templates/${encodeURIComponent(id)}`, [400, 403, 404, 410]),
  }
}
