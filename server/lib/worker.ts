import { and, isNotNull, isNull, lte, or } from 'drizzle-orm'
import { lifters } from '../db/schema'
import type { Deps } from './fights'
import { syncLifter } from './sync'

const DAY = 24 * 3_600_000
const FORGET_AFTER = 7 * DAY
const AT_ONCE = 4
const EVERY = 60_000

/** Deletes lifters whose access ended 7 days ago, then syncs everyone who is due. Returns how many it tried. */
export async function runDue(deps: Deps, now: Date): Promise<number> {
  const { db } = deps
  const ago = (ms: number) => new Date(now.getTime() - ms)
  await db.delete(lifters).where(and(isNotNull(lifters.reconnectSince), lte(lifters.reconnectSince, ago(FORGET_AFTER))))
  const due = await db.select({ id: lifters.id }).from(lifters)
    .where(or(lte(lifters.syncDueAt, now), and(isNull(lifters.syncDueAt), lte(lifters.syncedAt, ago(DAY)))))
    .orderBy(lifters.syncDueAt)
  const line = due.values()
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (const { id } of line) await syncLifter(deps, id, now).catch(e => console.error('A sync failed:', e instanceof Error ? e.name : 'unknown error'))
  }))
  return due.length
}

/** Runs `runDue` every minute, never two at a time. Returns a function that stops it. */
export function startWorker(deps: Deps): () => void {
  let busy = false
  const timer = setInterval(async () => {
    if (busy) return
    busy = true
    try { await runDue(deps, new Date()) }
    catch (e) { console.error('The worker failed:', e instanceof Error ? e.name : 'unknown error') }
    finally { busy = false }
  }, EVERY)
  timer.unref()
  return () => clearInterval(timer)
}
