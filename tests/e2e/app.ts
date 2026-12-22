import { type ChildProcess, spawn } from 'node:child_process'
import { createHmac, randomBytes } from 'node:crypto'
import { createServer } from 'node:net'
import { test as base, expect, type Page } from '@playwright/test'
import { demoSession, demoWorkouts } from '../../shared/game/demo'
import { FakeHevy } from '../fake-hevy'
import { demoTemplates, fullBody, fullBodyTemplates, toHevy } from '../hevy-data'

const freePort = () => new Promise<number>((resolve) => {
  const probe = createServer().listen(0, () => {
    const { port } = probe.address() as { port: number }
    probe.close(() => resolve(port))
  })
})

/** The built app with its own database in memory and its own fake Hevy. */
export async function startApp(env: Record<string, string> = {}) {
  const fake = new FakeHevy()
  const hevy = await fake.listen()
  const port = await freePort()
  const url = `http://localhost:${port}`
  let log = ''
  const server: ChildProcess = spawn(process.execPath, [`${process.env.APP_BUILD ?? '.output'}/server/index.mjs`], {
    env: {
      PORT: String(port), PUBLIC_URL: url, HEVY_CLIENT_ID: fake.clientId, HEVY_CLIENT_SECRET: fake.clientSecret, HEVY_API_BASE: hevy.url, HEVY_AUTH_BASE: hevy.url,
      SESSION_PASSWORD: 'x'.repeat(32), TOKEN_KEY: randomBytes(32).toString('base64'), PUBLIC_CONTACT: 'hello@example.com', DATABASE_URL: 'memory://', ...env,
    },
  })
  server.stdout!.on('data', d => log += d)
  server.stderr!.on('data', d => log += d)
  for (let i = 0; ; i++) {
    if (await fetch(`${url}/api/health`).then(r => r.ok, () => false)) break
    if (i > 100) throw new Error(`The app did not start: ${log}`)
    await new Promise(r => setTimeout(r, 100))
  }
  /** A Hevy account with the demo's 16 weeks, or without workouts. It is the one signed in on Hevy's consent page. */
  const lifter = (username: string, { empty = false } = {}) => {
    const now = new Date()
    const user = fake.addUser(username, empty ? { templates: fullBodyTemplates } : { workouts: demoWorkouts(now).map(toHevy), templates: demoTemplates })
    fake.signedIn = user.id
    return user
  }
  /** Saves a workout in Hevy and lets Hevy tell the app. */
  const save = async (user: ReturnType<typeof lifter>, kind: 'legs' | 'push' | 'full') => {
    const at = new Date(Date.now() - 1000)
    const workout = kind === 'full' ? fullBody(at) : toHevy({ ...demoSession(kind, at), id: `${kind}-${randomBytes(4).toString('hex')}` })
    user.workouts.push(workout)
    const body = JSON.stringify({ type: 'workout.created', workoutId: workout.id, userId: user.id })
    const reply = await fetch(`${url}/api/hevy/webhook`, {
      method: 'POST', body, headers: { 'content-type': 'application/json', 'hevy-signature': `sha256=${createHmac('sha256', fake.clientSecret).update(body).digest('hex')}` },
    })
    expect(reply.status).toBe(200)
    return workout
  }
  const stop = async () => {
    const gone = new Promise(r => server.once('exit', r))
    server.kill()
    await gone
    hevy.close()
  }
  return { url, fake, lifter, save, stop, log: () => log }
}
export type App = Awaited<ReturnType<typeof startApp>>

export const test = base.extend<object, { app: App }>({
  // eslint-disable-next-line no-empty-pattern
  app: [async ({}, use) => {
    const app = await startApp()
    await use(app)
    await app.stop()
  }, { scope: 'worker' }],
  baseURL: async ({ app }, use) => use(app.url),
})
export { expect }

/** Goes through /connect and Hevy's page, the way a lifter does. */
export async function connect(page: Page, { invite, decline = false }: { invite?: string; decline?: boolean } = {}) {
  await page.goto('/connect', { waitUntil: 'networkidle' })
  await page.getByLabel('Use my Hevy workouts to run my boss fights').check()
  if (invite) await page.getByLabel('Invite code').fill(invite)
  await page.getByRole('button', { name: 'Continue to Hevy' }).click()
  await page.getByRole('link', { name: decline ? 'Decline' : 'Allow' }).click()
}
