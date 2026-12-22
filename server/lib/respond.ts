import type { H3Event } from 'h3'
import type { GameView } from '../../shared/game/view'
import { type Deps, gameView } from './fights'
import { LifterGoneError } from './hevy'
import { forget } from './session'

/** The game after a change. Signs out someone whose data no longer exists. */
export async function respondWithGame(event: H3Event, deps: Deps, id: string): Promise<GameView> {
  setResponseHeader(event, 'cache-control', 'no-store')
  try { return await gameView(deps, id, new Date()) }
  catch (error) {
    if (!(error instanceof LifterGoneError)) throw error
    forget(event, 'lifter')
    throw createError({ statusCode: 401, message: 'Connect with Hevy first' })
  }
}

export const badRequest = (message: string) => createError({ statusCode: 400, message })
/** The request's JSON object, or an empty one. */
export async function jsonBody(event: H3Event): Promise<Record<string, unknown>> {
  const body = await readBody(event).catch(() => null)
  return typeof body === 'object' && body !== null ? body : {}
}
