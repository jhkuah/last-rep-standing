import { openDb } from '../db/client'
import type { Config } from './config'
import type { Deps } from './fights'
import { createHevy } from './hevy'

let ready: Promise<Deps> | undefined
let settings: Config | undefined

export function startDeps(config: Config): Promise<Deps> {
  settings = config
  return ready ??= openDb(config.databaseUrl).then(db => ({ db, config, hevy: createHevy({ db, config }) }))
}

/** What every route works with, once the database is ready. */
export function useDeps(): Promise<Deps> {
  if (!ready) throw new Error('The server has not started')
  return ready
}

export function useSettings(): Config {
  if (!settings) throw new Error('The server has not started')
  return settings
}
