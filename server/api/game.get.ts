import { respondWithGame } from '../lib/respond'
import { signedIn } from '../lib/session'

export default defineEventHandler(async (event) => {
  const { deps, id } = await signedIn(event)
  return respondWithGame(event, deps, id)
})
