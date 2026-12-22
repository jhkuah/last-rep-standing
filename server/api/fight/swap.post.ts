import { swapBoss } from '../../lib/fights'
import { respondWithGame } from '../../lib/respond'
import { signedIn } from '../../lib/session'

export default defineEventHandler(async (event) => {
  const { deps, id } = await signedIn(event)
  await swapBoss(deps, id, new Date())
  return respondWithGame(event, deps, id)
})
