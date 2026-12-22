import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { expect, it } from 'vitest'

const run = async (db: PGlite, name: string) => {
  for (const step of readFileSync(`drizzle/${name}.sql`, 'utf8').split('--> statement-breakpoint')) await db.exec(step)
}

it('keeps parts won before gym buddies came, and makes room for theirs', async () => {
  const db = new PGlite()
  await run(db, '0000_start')
  await db.exec(`insert into lifters (id, hevy_user_id, username, access_token, refresh_token, token_expires_at, time_zone)
    values ('00000000-0000-4000-8000-000000000001', 'h', 'sam', 'a', 'r', now(), 'UTC')`)
  const add = (columns: string, values: string) => db.exec(`insert into loot (lifter_id, week_start, boss_id, slot, part, colours${columns})
    values ('00000000-0000-4000-8000-000000000001', '2026-12-21', 'dodger', 'bottoms', 'split', '{}'${values})`)
  await add(', worn', ', true')
  await run(db, '0001_buddies')
  expect((await db.query('select part, worn, buddy from loot')).rows).toEqual([{ part: 'split', worn: true, buddy: 0 }])
  await add(', buddy', ', 1')
  await expect(add(', buddy', ', 1')).rejects.toThrow(/duplicate key/)
  await db.close()
})

it('keeps fights from before the dares came, without one', async () => {
  const db = new PGlite()
  for (const name of ['0000_start', '0001_buddies']) await run(db, name)
  await db.exec(`insert into lifters (id, hevy_user_id, username, access_token, refresh_token, token_expires_at, time_zone)
    values ('00000000-0000-4000-8000-000000000001', 'h', 'sam', 'a', 'r', now(), 'UTC')`)
  await db.exec(`insert into fights (lifter_id, week_start, setup, swapped) values ('00000000-0000-4000-8000-000000000001', '2026-12-21', '{}', true)`)
  await run(db, '0002_dares')
  expect((await db.query('select swapped, dare, dare_swapped, dare_done_at from fights')).rows).toEqual([{ swapped: true, dare: null, dare_swapped: false, dare_done_at: null }])
  await db.close()
})
