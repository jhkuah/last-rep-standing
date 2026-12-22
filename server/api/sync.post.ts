import { respondWithGame } from '../lib/respond'
import { signedIn } from '../lib/session'
import { syncIfOld } from '../lib/sync'

export default defineEventHandler(async (event) => {
  const { deps, id } = await signedIn(event)
  await syncIfOld(deps, id, new Date())
  return respondWithGame(event, deps, id)
})
