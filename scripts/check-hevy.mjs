// Asks the real Hevy four things its documentation leaves open. Run once: node scripts/check-hevy.mjs
// Only reads. Prints order, labels and error codes, never tokens, names or workouts. Nothing is saved.
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { createInterface } from 'node:readline'

if (existsSync('.env')) process.loadEnvFile('.env')
const { HEVY_CLIENT_ID: id, HEVY_CLIENT_SECRET: secret } = process.env
if (!id || !secret) {
  console.error('Fill in HEVY_CLIENT_ID and HEVY_CLIENT_SECRET in .env first.')
  process.exit(1)
}
const base = (name, real) => {
  const value = process.env[name]
  return value && ['localhost', '127.0.0.1'].includes(new URL(value).hostname) ? value : real
}
const API = base('HEVY_API_BASE', 'https://api.hevyapp.com')
const AUTH = base('HEVY_AUTH_BASE', 'https://hevy.com')
const home = new URL(process.env.PUBLIC_URL || 'http://localhost:3000')
const redirect = `${home.origin}/oauth/callback`
if (home.hostname !== 'localhost') {
  console.error('This check runs on this computer, so PUBLIC_URL must be a localhost address.')
  process.exit(1)
}

const input = createInterface({ input: process.stdin })
const lines = input[Symbol.asyncIterator]()
const waitForEnter = async (text) => { console.log(`\n${text}\nThen press Enter here.`); await lines.next() }
const yes = value => (value ? 'yes' : 'no')
/** Codes like invalid_grant are safe to show. Anything else is only described. */
const label = value => (typeof value === 'string' && /^[a-z_]{1,40}$/.test(value) ? value : value === undefined ? 'no code' : 'another message')

async function token(form) {
  const res = await fetch(`${AUTH}/api/token`, { method: 'POST', body: new URLSearchParams({ ...form, client_id: id, client_secret: secret }), signal: AbortSignal.timeout(10_000) })
  const body = await res.json().catch(() => ({}))
  return { ok: res.ok, access: body.access_token, refresh: body.refresh_token, result: `${res.status} ${res.ok ? 'accepted' : label(body.error)}` }
}
async function read(path, access) {
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${access}` }, signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new Error(`Hevy answered ${res.status} for ${path.split('?')[0]}`)
  return res.json()
}

function allowAccess() {
  const state = randomBytes(16).toString('hex')
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url, home)
      if (url.pathname !== '/oauth/callback') return res.writeHead(404).end()
      const code = url.searchParams.get('code')
      const good = code && url.searchParams.get('state') === state
      res.writeHead(200, { 'content-type': 'text/plain', connection: 'close' }).end(good ? 'Connected. Go back to the terminal.' : 'Not connected. Go back to the terminal.')
      server.close()
      if (good) resolve(code)
      else reject(new Error(`Not connected: ${label(url.searchParams.get('error') ?? undefined)}`))
    })
    server.on('error', () => reject(new Error(`Port ${home.port} is in use. Stop what is running there and try again.`)))
    server.listen(Number(home.port) || 80, () => {
      const consent = `${AUTH}/oauth/authorize?${new URLSearchParams({ client_id: id, redirect_uri: redirect, state })}`
      console.log(`Allow access on Hevy's page. If it does not open, go to:\n${consent}`)
      if (!process.argv.includes('--no-open')) spawn('open', [consent], { stdio: 'ignore' }).on('error', () => {})
    })
  })
}

async function main() {
  const first = await token({ grant_type: 'authorization_code', code: await allowAccess() })
  if (!first.ok) throw new Error(`Hevy did not give tokens: ${first.result}`)
  console.log('\nConnected.')

  const { workouts } = await read('/v1/workouts?page=1&pageSize=10', first.access)
  const times = workouts.map(w => Date.parse(w.start_time))
  console.log(times.length < 2 ? 'Workouts come newest first: cannot tell, fewer than 2 workouts' : `Workouts come newest first: ${yes(times.every((t, i) => !i || t <= times[i - 1]))}`)

  const types = new Set()
  const groups = new Set()
  for (let page = 1, last = 1; page <= last; page++) {
    const reply = await read(`/v1/exercise_templates?page=${page}&pageSize=100`, first.access)
    last = reply.page_count
    for (const t of reply.exercise_templates) if (!t.is_custom) { types.add(t.type); groups.add(t.primary_muscle_group) }
  }
  console.log(`Exercise types: ${[...types].sort().join(', ')}`)
  console.log(`Muscle groups: ${[...groups].sort().join(', ')}`)

  const known = new Set(workouts.map(w => w.id))
  const since = new Date(Date.now() - 60_000).toISOString()
  await waitForEnter('Save a workout in Hevy now. One set is enough, and you can delete it afterwards.')
  const added = (await read('/v1/workouts?page=1&pageSize=10', first.access)).workouts.filter(w => !known.has(w.id))
  const events = (await read(`/v1/workouts/events?page=1&pageSize=10&since=${encodeURIComponent(since)}`, first.access).catch(() => ({ events: [] }))).events
  if (!added.length && !events.length) console.log('A new workout appears in events: cannot tell, no new workout found')
  else console.log(`A new workout appears in events: ${yes(events.some(e => e.type === 'updated' && !known.has(e.workout.id)))}`)

  const second = await token({ grant_type: 'refresh_token', refresh_token: first.refresh })
  console.log(`Refresh token used once: ${second.result}`)
  const reused = await token({ grant_type: 'refresh_token', refresh_token: first.refresh })
  console.log(`Refresh token used twice: ${reused.result}`)
  const third = await token({ grant_type: 'refresh_token', refresh_token: second.refresh ?? '' })
  console.log(`The newer token after that: ${third.result}`)
  if (!third.ok) {
    console.log('After access was removed: cannot tell, using a token twice already ended the connection')
    return
  }
  await waitForEnter('Remove access for this app in Hevy, under Settings, Apps and AI plugins.')
  console.log(`After access was removed: ${(await token({ grant_type: 'refresh_token', refresh_token: third.refresh })).result}`)
}

main()
  .then(() => { console.log('\nDone. Paste these lines into the chat, they hold nothing private.') })
  .catch((error) => { console.error(`\nStopped: ${error.message}`); process.exitCode = 1 })
  .finally(() => input.close())
