import { and, eq, inArray, lt, sql } from 'drizzle-orm'
import { type HevyWorkout, readTemplate, toStored } from '../../shared/game/read-hevy'
import { lifters, templates, workouts } from '../db/schema'
import { type Deps, knownExercises, updateFights, withLifter } from './fights'
import { type HevyClient, HevyUnavailableError, LifterGoneError, ReconnectError } from './hevy'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
/** How much of a lifter's history we keep. */
const KEEP = 112 * DAY
const OVERLAP = 5 * MINUTE
const RECENT = 3 * DAY

/** What changed in Hevy. Deletions are final, because Hevy never uses an id again. */
async function readNews(hevy: HevyClient, lifterId: string, syncedAt: Date | null, now: Date, ids: string[]) {
  if (!syncedAt) return { changed: await hevy.workoutsSince(lifterId, new Date(now.getTime() - KEEP)), deleted: [] }
  const events = await hevy.eventsSince(lifterId, new Date(syncedAt.getTime() - OVERLAP))
  // New workouts did appear in events when checked in December 2026, but Hevy does not promise it, so look at the latest ones too
  const recent = await hevy.workoutsSince(lifterId, new Date(Math.min(now.getTime() - RECENT, syncedAt.getTime() - DAY)))
  const named = await Promise.all(ids.map(id => hevy.workout(lifterId, id)))
  return {
    changed: [...events.flatMap(e => (e.type === 'updated' ? [e.workout] : [])), ...recent, ...named.filter(w => w !== null)],
    deleted: events.flatMap(e => (e.type === 'deleted' ? [e.id] : [])),
  }
}

/** The newest version of each workout. */
function newest(all: HevyWorkout[]) {
  const found = new Map<string, HevyWorkout>()
  for (const w of all) {
    const other = found.get(w.id)
    if (!other || Date.parse(w.updated_at) >= Date.parse(other.updated_at)) found.set(w.id, w)
  }
  return found
}

/**
 * Reads what is new from Hevy and brings the fights up to date. `ids` are workouts Hevy just told us about.
 * Running it again, or twice at once, changes nothing.
 */
export async function syncLifter(deps: Deps, lifterId: string, now: Date, ids: string[] = []): Promise<'ok' | 'unavailable' | 'reconnect' | 'gone'> {
  const { db, hevy } = deps
  const setLifter = (values: Partial<typeof lifters.$inferInsert>) => db.update(lifters).set(values).where(eq(lifters.id, lifterId))
  try {
    const [lifter] = await db.select({ syncedAt: lifters.syncedAt, due: lifters.syncDueAt }).from(lifters).where(eq(lifters.id, lifterId))
    if (!lifter) return 'gone'
    const { changed, deleted } = await readNews(hevy, lifterId, lifter.syncedAt, now, ids)
    const news = newest(changed)
    for (const id of deleted) news.delete(id)

    const had = news.size ? await db.select({ id: workouts.hevyId, updated: sql<string>`${workouts.data}->>'updated_at'` }).from(workouts)
      .where(and(eq(workouts.lifterId, lifterId), inArray(workouts.hevyId, [...news.keys()]))) : []
    for (const { id, updated } of had) if (Date.parse(updated) >= Date.parse(news.get(id)!.updated_at)) news.delete(id)

    const known = await knownExercises(db, lifterId)
    const unknown = new Set([...news.values()].flatMap(w => w.exercises.map(e => e.exercise_template_id)).filter(id => !known.has(id)))
    const list = unknown.size ? await hevy.templates(lifterId) : []
    // Hevy leaves some of a lifter's own exercises out of its list
    for (const { id } of list) unknown.delete(id)
    list.push(...(await Promise.all([...unknown].map(id => hevy.template(lifterId, id)))).filter(t => t !== null))

    const written = await withLifter(db, lifterId, async (tx) => {
      if (list.length) {
        await tx.insert(templates).values(list.map((t) => {
          const { id, group, kind } = readTemplate(t)
          return { id, lifterId: t.is_custom ? lifterId : null, muscleGroup: group, kind }
        })).onConflictDoUpdate({ target: [templates.id, templates.lifterId], set: { muscleGroup: sql`excluded.muscle_group`, kind: sql`excluded.kind` } })
      }
      if (news.size) {
        await tx.insert(workouts).values([...news.values()].map(w => ({ lifterId, hevyId: w.id, startedAt: new Date(w.start_time), data: toStored(w) })))
          .onConflictDoUpdate({
            target: [workouts.lifterId, workouts.hevyId], set: { startedAt: sql`excluded.started_at`, data: sql`excluded.data` },
            setWhere: sql`(${workouts.data}->>'updated_at')::timestamptz <= (excluded.data->>'updated_at')::timestamptz`,
          })
      }
      if (deleted.length) await tx.delete(workouts).where(and(eq(workouts.lifterId, lifterId), inArray(workouts.hevyId, deleted)))
      await tx.delete(workouts).where(and(eq(workouts.lifterId, lifterId), lt(workouts.startedAt, new Date(now.getTime() - KEEP))))
      await tx.update(lifters).set({
        syncedAt: now, syncFailedAt: null, reconnectSince: null,
        // a mark made while we were reading stays, so the next round looks again
        syncDueAt: sql`case when ${lifters.syncDueAt} is distinct from ${lifter.due?.toISOString() ?? null}::timestamptz then ${lifters.syncDueAt} end`,
      }).where(eq(lifters.id, lifterId))
      return true
    })
    if (!written) return 'gone'
    await updateFights(deps, lifterId, now)
    return 'ok'
  }
  catch (error) {
    if (error instanceof LifterGoneError) return 'gone'
    if (error instanceof ReconnectError) {
      await setLifter({ reconnectSince: sql`coalesce(${lifters.reconnectSince}, ${now.toISOString()}::timestamptz)` as never, syncDueAt: new Date(now.getTime() + DAY) })
      return 'reconnect'
    }
    // Wait a little before the next try. Someone looking at an empty page waits less.
    await setLifter({ syncFailedAt: now, syncDueAt: sql`${now.toISOString()}::timestamptz + case when ${lifters.syncedAt} is null then interval '10 seconds' else interval '5 minutes' end` as never })
    if (error instanceof HevyUnavailableError) return 'unavailable'
    throw error
  }
}

const running = new Map<string, Promise<unknown>>()
const ENOUGH = 2 * MINUTE

/** For someone opening the game: syncs unless that just happened, is happening, or is waiting for a retry. */
export async function syncIfOld(deps: Deps, lifterId: string, now: Date): Promise<void> {
  const [lifter] = await deps.db.select().from(lifters).where(eq(lifters.id, lifterId))
  if (!lifter || lifter.reconnectSince) return
  const { syncedAt, syncDueAt } = lifter
  const fresh = syncedAt && now.getTime() - syncedAt.getTime() < ENOUGH
  if (syncDueAt ? syncDueAt > now : fresh) return
  let sync = running.get(lifterId)
  if (!sync) {
    sync = syncLifter(deps, lifterId, now).finally(() => running.delete(lifterId))
    running.set(lifterId, sync)
  }
  await sync
}
