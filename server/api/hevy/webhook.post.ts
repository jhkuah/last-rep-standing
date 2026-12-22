import { useDeps } from '../../lib/deps'
import { handleWebhook } from '../../lib/webhook'

const LONGEST = 10_000

export default defineEventHandler(async (event) => {
  if (Number(getRequestHeader(event, 'content-length') ?? 0) > LONGEST) throw createError({ statusCode: 413 })
  const body = await readRawBody(event) ?? ''
  const { status, work } = await handleWebhook(await useDeps(), body, getRequestHeader(event, 'hevy-signature'), new Date())
  event.waitUntil(work().catch(() => console.error('Reading a new workout failed. The next round tries again.')))
  setResponseStatus(event, status)
  return ''
})
