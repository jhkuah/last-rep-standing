import { eq } from 'drizzle-orm'
import { lifters } from '../db/schema'
import { forget, signedIn } from '../lib/session'

/** Removes the lifter and, with them, every workout, fight and part. */
export default defineEventHandler(async (event) => {
  const { deps, id } = await signedIn(event)
  await deps.db.delete(lifters).where(eq(lifters.id, id))
  forget(event, 'lifter')
  return sendNoContent(event)
})
