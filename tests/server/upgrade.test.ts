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
