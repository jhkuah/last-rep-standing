import type { IncomingMessage } from 'node:http'
import { useDeps } from '../../lib/deps'
import { handleWebhook } from '../../lib/webhook'

const LONGEST = 10_000

/** Null when it is too long. Counts what arrives, because anyone can send here and the stated length can be missing. */
async function readShort(request: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = []
  let length = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length
    if (length > LONGEST) return null
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString()
}

export default defineEventHandler(async (event) => {
  const body = await readShort(event.node.req)
  if (body === null) throw createError({ statusCode: 413 })
  const { status, work } = await handleWebhook(await useDeps(), body, getRequestHeader(event, 'hevy-signature'), new Date())
  event.waitUntil(work().catch(() => console.error('Reading a new workout failed. The next round tries again.')))
  setResponseStatus(event, status)
  return ''
})
