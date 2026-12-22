// Regression: ISSUE-005 — the result page scrolled sideways for long exercise names
// Found by /qa on 2026-12-22
// Report: .gstack/qa-reports/run-20261222T131953Z/qa-report-last-rep-standing-2026-12-22.md
import type { GameView } from '../../shared/game/view'
import { connect, expect, test } from './app'

test('an exercise or workout with a long word in its name fits a phone', async ({ page, app }) => {
  app.lifter('longwords')
  await connect(page)
  await expect(page).toHaveURL('/welcome')
  await expect(page.getByText('Now fighting')).toBeVisible()
  const title = 'Beinstreckmaschinenübung'
  const name = `The Ghost of ${title}`
  await page.route('**/api/sync', async (route) => {
    const response = await route.fetch()
    const view = await response.json() as GameView
    Object.assign(view.fight!.setup, { bossId: 'ghost', weak: { type: 'exercise', templateId: 'long', title }, goal: { type: 'sets', need: 4 } })
    Object.assign(view.fight!, { name, hint: `To win: 4 sets of ${title}.`, line: `I miss ${title}.` })
    for (const f of [...view.replay, ...view.trophies, ...(view.lastFight ? [view.lastFight] : [])]) {
      Object.assign(f, { name, finisherTitle: title, finisher: { title, kg: 100, reps: 8, seconds: null } })
    }
    await route.fulfill({ response, json: view })
  })
  const { replay, trophies } = await (await page.request.get('/api/game')).json() as GameView
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 812 })
    for (const path of ['/fight', '/welcome', '/trophies', `/result/${replay[0]!.weekStart}`, `/result/${trophies[0]!.weekStart}`]) {
      await page.goto(path, { waitUntil: 'networkidle' })
      await expect(page.getByRole('heading', { name }).or(page.getByRole('link', { name })).first()).toBeVisible()
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${path} at ${width}`).toBeLessThanOrEqual(0)
      // the fight's stage hides what does not fit, so its name could be cut off instead
      expect.soft(await page.getByRole('heading', { level: 1 }).evaluate(h => h.getBoundingClientRect().right - window.innerWidth), `heading of ${path} at ${width}`).toBeLessThanOrEqual(0)
    }
  }
})
