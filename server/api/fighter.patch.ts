import { DARE } from '../../shared/game/dares'
import { validLook } from '../../shared/game/rewards'
import { setLook, wearLoot } from '../lib/fights'
import { badRequest, jsonBody, respondWithGame } from '../lib/respond'
import { signedIn } from '../lib/session'

/** Changes the look, or puts a won part on or off. */
export default defineEventHandler(async (event) => {
  const { deps, id } = await signedIn(event)
  const { look, weekStart, buddy = 0, worn } = await jsonBody(event)
  if (look !== undefined) {
    const chosen = validLook(look)
    if (!chosen) throw badRequest('Unknown look')
    await setLook(deps, id, chosen)
  }
  else {
    const isWeek = typeof weekStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(weekStart) && Number.isFinite(Date.parse(weekStart))
    const isBuddy = typeof buddy === 'number' && Number.isInteger(buddy) && buddy >= 0 && buddy <= DARE
    if (!isWeek || !isBuddy || typeof worn !== 'boolean') throw badRequest('Unknown part')
    await wearLoot(deps, id, weekStart, worn, buddy)
  }
  return respondWithGame(event, deps, id)
})
