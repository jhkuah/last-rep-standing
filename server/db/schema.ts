import { sql } from 'drizzle-orm'
import { boolean, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import type { Colours } from '../../shared/art/look'
import type { GearSlot } from '../../shared/art/parts'
import type { Dare } from '../../shared/game/dares'
import type { StoredWorkout } from '../../shared/game/read-hevy'
import type { FighterLook } from '../../shared/game/rewards'
import type { BossId, Crit, ExerciseKind, FightSetup, MuscleGroup } from '../../shared/game/types'

const time = () => timestamp({ withTimezone: true })
const lifter = () => uuid().references(() => lifters.id, { onDelete: 'cascade' })

export const lifters = pgTable('lifters', {
  id: uuid().primaryKey().defaultRandom(),
  hevyUserId: text().notNull().unique('lifters_hevy_user_id'),
  username: text().notNull(),
  /** Both tokens are sealed with TOKEN_KEY. */
  accessToken: text().notNull(),
  refreshToken: text().notNull(),
  tokenExpiresAt: time().notNull(),
  timeZone: text().notNull(),
  unit: text().$type<'kg' | 'lb'>().notNull().default('kg'),
  excluded: jsonb().$type<MuscleGroup[]>().notNull().default([]),
  fighter: jsonb().$type<FighterLook>(),
  connectedAt: time().notNull().defaultNow(),
  syncedAt: time(),
  /** Set when there is something new to read from Hevy. */
  syncDueAt: time(),
  /** Set while the last try to read from Hevy failed. */
  syncFailedAt: time(),
  /** Set when Hevy stops accepting our tokens. Everything is deleted 7 days later. */
  reconnectSince: time(),
}, t => [index().on(t.syncDueAt)])

/** `lifterId` is null for the exercises Hevy ships with. */
export const templates = pgTable('templates', {
  id: text().notNull(),
  lifterId: lifter(),
  muscleGroup: text().$type<MuscleGroup>().notNull(),
  kind: text().$type<ExerciseKind>().notNull(),
}, t => [unique('templates_id_lifter').on(t.id, t.lifterId).nullsNotDistinct(), index().on(t.lifterId)])

export const workouts = pgTable('workouts', {
  lifterId: lifter().notNull(),
  hevyId: text().notNull(),
  startedAt: time().notNull(),
  data: jsonb().$type<StoredWorkout>().notNull(),
}, t => [primaryKey({ columns: [t.lifterId, t.hevyId] })])

export const fights = pgTable('fights', {
  lifterId: lifter().notNull(),
  weekStart: date({ mode: 'string' }).notNull(),
  setup: jsonb().$type<FightSetup>().notNull(),
  recovery: boolean().notNull().default(false),
  swapped: boolean().notNull().default(false),
  /** The week ended before the lifter connected. */
  replayed: boolean().notNull().default(false),
  /** Never cleared, so deleting a workout cannot undo a win. */
  wonAt: time(),
  closedAt: time(),
  result: jsonb().$type<{ finisherTitle: string | null; finisher: Crit | null }>(),
  /** Null until its own week begins, and for replayed weeks. */
  dare: jsonb().$type<Dare>(),
  dareSwapped: boolean().notNull().default(false),
  /** Never cleared, like `wonAt`. */
  dareDoneAt: time(),
}, t => [primaryKey({ columns: [t.lifterId, t.weekStart] })])

export const loot = pgTable('loot', {
  lifterId: lifter().notNull(),
  weekStart: date({ mode: 'string' }).notNull(),
  /** The number of the gym buddy who left it, or 0 for the boss himself. Number 8 is the one who dares. */
  buddy: integer().notNull().default(0),
  bossId: text().$type<BossId>().notNull(),
  slot: text().$type<GearSlot>().notNull(),
  part: text().notNull(),
  print: text(),
  colours: jsonb().$type<Colours>().notNull(),
  worn: boolean().notNull().default(false),
}, t => [
  primaryKey({ columns: [t.lifterId, t.weekStart, t.buddy] }),
  // at most one part worn in each place
  uniqueIndex('loot_worn').on(t.lifterId, t.slot).where(sql`worn`),
])
