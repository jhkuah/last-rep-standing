import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import * as schema from './schema'

export type Db = PgDatabase<PgQueryResultHKT, typeof schema> & { close: () => Promise<void> }
/** The database, or a transaction on it. */
export type Queries = Pick<Db, 'select' | 'insert' | 'update' | 'delete' | 'execute'>

const migrationsFolder = 'drizzle'
const casing = 'snake_case'

/** Postgres at `url`, a database in memory for `memory://`, or one in `.data/pg`. Brings its tables up to date. */
export async function openDb(url?: string | null): Promise<Db> {
  if (url && url !== 'memory://') {
    const [{ default: pg }, { drizzle }, { migrate }] = await Promise.all([import('pg'), import('drizzle-orm/node-postgres'), import('drizzle-orm/node-postgres/migrator')])
    const pool = new pg.Pool({ connectionString: url, connectionTimeoutMillis: 10_000 })
    // a dropped idle connection must not stop the server
    pool.on('error', () => console.error('Database connection lost. A new one opens with the next request.'))
    const db = drizzle(pool, { schema, casing })
    await migrate(db, { migrationsFolder })
    return Object.assign(db, { close: () => pool.end() }) as unknown as Db
  }
  const [{ PGlite }, { drizzle }, { migrate }, { mkdir }] = await Promise.all([import('@electric-sql/pglite'), import('drizzle-orm/pglite'), import('drizzle-orm/pglite/migrator'), import('node:fs/promises')])
  if (!url) await mkdir('.data', { recursive: true })
  const client = new PGlite(url ?? '.data/pg')
  const db = drizzle(client, { schema, casing })
  await migrate(db, { migrationsFolder })
  return Object.assign(db, { close: () => client.close() }) as unknown as Db
}
