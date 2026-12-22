import { sql } from 'drizzle-orm'
import { useDeps } from '../lib/deps'

export default defineEventHandler(async () => {
  try { await (await useDeps()).db.execute(sql`select 1`) }
  catch { throw createError({ statusCode: 503, message: 'The database does not answer' }) }
  return { ok: true }
})
