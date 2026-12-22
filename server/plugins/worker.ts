import { readConfig } from '../lib/config'
import { startDeps } from '../lib/deps'
import { startWorker } from '../lib/worker'

function stop(reason: string): never {
  console.error(reason)
  process.exit(1)
}

export default defineNitroPlugin((nitro) => {
  let config
  try { config = readConfig(process.env) }
  catch (error) { return stop((error as Error).message) }

  startDeps(config).then((deps) => {
    const stopWorker = startWorker(deps)
    nitro.hooks.hook('close', async () => {
      stopWorker()
      await deps.db.close()
    })
  }).catch((error: unknown) => {
    // the message can hold the database address, so show only its kind
    const { code, cause } = error as { code?: string; cause?: { code?: string } }
    stop(`The database could not be opened (${cause?.code ?? code ?? 'unknown error'}).`)
  })
})
