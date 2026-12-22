// Regression: ISSUE-002 — a fight page left open never showed new workouts
// Found by /qa on 2026-12-22
// Report: .gstack/qa-reports/run-20261222T131953Z/qa-report-last-rep-standing-2026-12-22.md
import { connect, expect, test } from './app'

test('a fight left open on a screen shows new workouts by itself, and asks nothing while hidden', async ({ page, app }) => {
  const user = app.lifter('watcher')
  await connect(page)
  await expect(page).toHaveURL('/welcome')
  await page.clock.install()
  await page.goto('/fight', { waitUntil: 'networkidle' })
  await expect(page.getByText('Push day')).toHaveCount(0)

  // Hevy's message is answered before the workout is read
  const stored = (title: string) => expect.poll(async () => await (await page.request.get('/api/game')).text()).toContain(title)

  await app.save(user, 'push')
  await stored('Push day')
  await page.clock.fastForward(30_000)
  await expect(page.getByText('Push day')).toBeVisible()
  await app.save(user, 'legs')
  await stored('Leg day')
  await page.clock.fastForward(30_000)
  await expect(page.getByText('Leg day')).toBeVisible()

  const asked: string[] = []
  page.on('request', r => r.url().includes('/api/') && asked.push(r.url()))
  await page.evaluate(() => Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }))
  await page.clock.fastForward(120_000)
  await page.waitForTimeout(300)
  expect(asked).toEqual([])
})
