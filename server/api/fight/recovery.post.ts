import { setRecovery } from '../../lib/fights'
import { badRequest, jsonBody, respondWithGame } from '../../lib/respond'
import { signedIn } from '../../lib/session'

export default defineEventHandler(async (event) => {
  const { deps, id } = await signedIn(event)
  const { on } = await jsonBody(event)
  if (typeof on !== 'boolean') throw badRequest('Say whether Recovery week is on')
  await setRecovery(deps, id, on, new Date())
  return respondWithGame(event, deps, id)
})
