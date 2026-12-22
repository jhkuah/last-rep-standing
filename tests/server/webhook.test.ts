import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { gameView } from '../../server/lib/fights'
import { syncLifter } from '../../server/lib/sync'
import { handleWebhook } from '../../server/lib/webhook'
import { runDue } from '../../server/lib/worker'
import { HOUR, testWorld } from './setup'

async function world() {
  const w = await testWorld()
  const lifter = await w.connectDemo()
  await syncLifter(w.deps, lifter.id, w.clock.now())
  w.clock.advance(HOUR)
  const sign = (body: string, secret = w.config.hevyClientSecret) => `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`
  const bodyFor = (workoutId: string, userId = lifter.user.id) => JSON.stringify({ type: 'workout.created', workoutId, userId })
  return { ...w, ...lifter, sign, bodyFor }
}

describe('handleWebhook', () => {
  it('marks the lifter first and does the work after the reply', async () => {
    const w = await world()
    const body = w.bodyFor(w.save(w.user, 'legs').id)
    w.fake.requests.length = 0
    const { status, work } = await handleWebhook(w.deps, body, w.sign(body), w.clock.now())
    expect(status).toBe(200)
    expect(w.fake.requests).toEqual([])
    expect((await w.rows()).lifters[0]!.syncDueAt).toEqual(w.clock.now())
    await work()
    expect((await gameView(w.deps, w.id, w.clock.now())).fight!.score.goal!.have).toBeGreaterThan(5)
    expect((await w.rows()).lifters[0]!.syncDueAt).toBeNull()
  })
  it('is not lost if the server stops before the work is done', async () => {
    const w = await world()
    const body = w.bodyFor(w.save(w.user, 'legs').id)
    await handleWebhook(w.deps, body, w.sign(body), w.clock.now())
    expect(await runDue(w.deps, w.clock.now())).toBe(1)
    expect((await gameView(w.deps, w.id, w.clock.now())).fight!.score.goal!.have).toBeGreaterThan(5)
  })
  it('leaves identical rows when it arrives three times', async () => {
    const w = await world()
    const body = w.bodyFor(w.save(w.user, 'legs').id)
    const deliver = async () => (await handleWebhook(w.deps, body, w.sign(body), w.clock.now())).work()
    await deliver()
    const once = await w.rows()
    await deliver()
    await Promise.all([deliver(), deliver()])
    expect(await w.rows()).toEqual(once)
  })
  it('finds a workout dated long before it was saved', async () => {
    const w = await world()
    const old = w.save(w.user, 'legs', new Date(w.clock.now().getTime() - 6 * 24 * HOUR))
    const body = w.bodyFor(old.id)
    await (await handleWebhook(w.deps, body, w.sign(body), w.clock.now())).work()
    expect((await w.rows()).workouts.map(x => x.hevyId)).toContain(old.id)
  })
  it('refuses a wrong, missing or wrong-length signature and changes nothing', async () => {
    const w = await world()
    const body = w.bodyFor(w.save(w.user, 'legs').id)
    const before = await w.rows()
    for (const signature of [undefined, '', 'sha256=', 'sha256=00', w.sign(body, 'other'), w.sign(`${body} `), w.sign(body).slice(0, -1), `${w.sign(body)}0`, w.sign(body).toUpperCase(), `sha256=${'é'.repeat(64)}`]) {
      const { status, work } = await handleWebhook(w.deps, body, signature, w.clock.now())
      expect(status, String(signature)).toBe(401)
      await work()
    }
    expect(await w.rows()).toEqual(before)
  })
  it('accepts what it has no use for', async () => {
    const w = await world()
    const before = await w.rows()
    for (const body of [w.bodyFor('x', 'unknown-user'), JSON.stringify({ type: 'something.else', userId: w.user.id }), 'not json', 'null', '[]', JSON.stringify({ type: 'workout.created', userId: 5 })]) {
      const { status, work } = await handleWebhook(w.deps, body, w.sign(body), w.clock.now())
      expect(status, body).toBe(200)
      await work()
    }
    expect(await w.rows()).toEqual(before)
  })
})
