import { swapWeeklyDare } from '../../lib/fights'
import { respondWithGame } from '../../lib/respond'
import { signedIn } from '../../lib/session'

/** Swaps this week's dare for another. */
export default defineEventHandler(async (event) => {
  const { deps, id } = await signedIn(event)
  await swapWeeklyDare(deps, id, new Date())
  return respondWithGame(event, deps, id)
})
