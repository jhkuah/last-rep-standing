import { useSettings } from '../lib/deps'

const SAFE = ['GET', 'HEAD', 'OPTIONS']
/** Hevy signs these instead. */
const SIGNED = '/api/hevy/webhook'

/** Other websites must not be able to change anything for a lifter who is signed in here. */
export default defineEventHandler((event) => {
  if (SAFE.includes(event.method) || event.path === SIGNED) return
  if (getRequestHeader(event, 'origin') !== useSettings().publicUrl) throw createError({ statusCode: 403, message: 'This request came from another website' })
})
