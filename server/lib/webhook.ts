import { createHmac, timingSafeEqual } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { lifters } from '../db/schema'
import type { Deps } from './fights'
import { syncLifter } from './sync'

const nothing = async () => {}

function isFromHevy(rawBody: string, signature: string | undefined, secret: string) {
  const expected = Buffer.from(`sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`)
  const received = Buffer.from(signature ?? '')
  return received.length === expected.length && timingSafeEqual(received, expected)
}

function readMessage(rawBody: string): { userId: string; workoutId: string } | null {
  try {
    const { type, userId, workoutId } = JSON.parse(rawBody) ?? {}
    return type === 'workout.created' && typeof userId === 'string' && typeof workoutId === 'string' ? { userId, workoutId } : null
  }
  catch { return null }
}

/** Marks the lifter as due before replying, so nothing is lost. Run `work` after the reply: Hevy waits only 5 seconds. */
export async function handleWebhook(deps: Deps, rawBody: string, signature: string | undefined, now: Date): Promise<{ status: 200 | 401; work: () => Promise<unknown> }> {
  if (!isFromHevy(rawBody, signature, deps.config.hevyClientSecret)) return { status: 401, work: nothing }
  const message = readMessage(rawBody)
  if (!message) return { status: 200, work: nothing }
  const [lifter] = await deps.db.update(lifters).set({ syncDueAt: now }).where(eq(lifters.hevyUserId, message.userId)).returning({ id: lifters.id })
  return { status: 200, work: lifter ? () => syncLifter(deps, lifter.id, now, [message.workoutId]) : nothing }
}
