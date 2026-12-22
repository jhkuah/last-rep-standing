import { sql } from 'drizzle-orm'
import { lifters } from '../../db/schema'
import { useDeps } from '../../lib/deps'
import { HevyUnavailableError, sealTokens } from '../../lib/hevy'
import { connectingSession, forget, lifterId, lifterSession, sameText } from '../../lib/session'
import { syncIfOld } from '../../lib/sync'

/** Hevy sends people back here, whatever they chose. */
export default defineEventHandler(async (event) => {
  const { code, state, error } = getQuery(event)
  const back = (problem: string) => sendRedirect(event, `/connect?problem=${problem}`)
  const waiting = getCookie(event, 'connecting') ? await connectingSession(event) : null
  const { state: expected, timeZone } = waiting?.data ?? {}
  if (!expected || !timeZone || typeof state !== 'string' || !sameText(state, expected)) {
    // someone refreshed this page after connecting
    return await lifterId(event) ? sendRedirect(event, '/welcome') : back('again')
  }
  forget(event, 'connecting')
  if (error) return back(error === 'access_denied' ? 'declined' : 'again')
  if (typeof code !== 'string') return back('again')

  const deps = await useDeps()
  const { db, hevy, config } = deps
  let connected
  try { connected = await hevy.exchangeCode(code) }
  catch (problem) { return back(problem instanceof HevyUnavailableError ? 'busy' : 'again') }

  const now = new Date()
  const fresh = { username: connected.username, timeZone, ...sealTokens(connected.tokens, config.tokenKey), syncDueAt: now, syncFailedAt: null, reconnectSince: null }
  const [lifter] = await db.insert(lifters).values({ hevyUserId: connected.userId, connectedAt: now, ...fresh })
    .onConflictDoUpdate({ target: lifters.hevyUserId, set: { ...fresh, tokenExpiresAt: sql`excluded.token_expires_at` } }).returning({ id: lifters.id })
  await (await lifterSession(event)).update({ id: lifter!.id })
  event.waitUntil(syncIfOld(deps, lifter!.id, now).catch(() => console.error('A first sync failed. The next round tries again.')))
  return sendRedirect(event, '/welcome')
})
