import { spawn } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { FakeHevy } from '../fake-hevy'
import { hevyWorkout } from './setup'

/** Runs the script like a person would: allows access, logs a workout, then removes access. */
async function run(over: { newWorkoutInEvents: boolean; oldestFirst?: boolean }) {
  const fake = new FakeHevy()
  fake.autoAllow = true
  const user = fake.addUser('private-name', {
    workouts: Array.from({ length: 12 }, (_, i) => hevyWorkout(new Date(Date.now() - (i + 1) * 86_400_000).toISOString(), { title: 'Private title' })),
    templates: [
      { id: 'a', title: 'Pull Up', type: 'reps_only', primary_muscle_group: 'lats', secondary_muscle_groups: [], is_custom: false },
      { id: 'b', title: 'My secret move', type: 'secret_type', primary_muscle_group: 'neck', secondary_muscle_groups: [], is_custom: true },
    ],
  })
  fake.signedIn = user.id
  if (over.oldestFirst) fake.intercept = url => (url.pathname === '/v1/workouts' ? Response.json({ page: 1, page_count: 1, workouts: user.workouts.toReversed() }) : null)
  const { url, close } = await fake.listen()
  const child = spawn(process.execPath, ['scripts/check-hevy.mjs', '--no-open'], {
    env: { HEVY_CLIENT_ID: fake.clientId, HEVY_CLIENT_SECRET: fake.clientSecret, HEVY_API_BASE: url, HEVY_AUTH_BASE: url, PUBLIC_URL: 'http://localhost:3199' },
  })
  let out = ''
  let step = 0
  const issued: string[] = []
  const issue = fake.issue.bind(fake)
  fake.issue = (id) => { const t = issue(id); issued.push(t.access_token, t.refresh_token); return t }
  const read = async (chunk: Buffer) => {
    out += chunk
    const consent = out.match(/http\S+\/oauth\/authorize\S+/)
    if (step === 0 && consent) { step = 1; await fetch(consent[0]) }
    if (step === 1 && out.includes('Save a workout')) {
      step = 2
      const workout = hevyWorkout(new Date().toISOString(), { title: 'Private title' })
      user.workouts.push(workout)
      if (over.newWorkoutInEvents) user.events.push({ at: new Date().toISOString(), event: { type: 'updated', workout } })
      child.stdin.write('\n')
    }
    if (step === 2 && out.includes('Remove access')) { step = 3; user.revoked = true; child.stdin.write('\n') }
  }
  child.stdout.on('data', read)
  child.stderr.on('data', read)
  const code = await new Promise(resolve => child.on('exit', resolve))
  close()
  return { out, code, issued, fake, user }
}

describe('scripts/check-hevy.mjs', () => {
  it('reports the four answers and nothing private', async () => {
    const { out, code, issued, fake, user } = await run({ newWorkoutInEvents: true })
    expect(code, out).toBe(0)
    expect(out).toContain('Workouts come newest first: yes')
    expect(out).toContain('A new workout appears in events: yes')
    expect(out).toContain('Exercise types: reps_only')
    expect(out).toContain('Muscle groups: lats')
    expect(out).toContain('Refresh token used twice: 400 invalid_grant')
    expect(out).toContain('After access was removed: 400 invalid_grant')
    expect(issued.length).toBeGreaterThan(2)
    for (const secret of [...issued, fake.clientSecret, 'private-name', 'Private title', 'My secret move', 'secret_type', user.id, ...user.workouts.map(w => w.id)]) expect(out).not.toContain(secret)
    expect(fake.requests.filter(r => !r.startsWith('GET') && r !== 'POST /api/token')).toEqual([])
  })
  it('notices the other answers', async () => {
    const { out } = await run({ newWorkoutInEvents: false, oldestFirst: true })
    expect(out).toContain('Workouts come newest first: no')
    expect(out).toContain('A new workout appears in events: no')
  })
})
