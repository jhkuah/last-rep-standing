// Regression: ISSUE-003 — the connection error appeared far above the button that failed
// Found by /qa on 2026-12-22
// Report: .gstack/qa-reports/run-20261222T131953Z/qa-report-last-rep-standing-2026-12-22.md
import { connect, expect, test } from './app'

test('a change that fails says so where the lifter is looking', async ({ page, app }) => {
  app.lifter('offline')
  await connect(page)
  await expect(page).toHaveURL('/welcome')
  await page.route(/\/api\/(fighter|fight\/)/, route => route.abort())
  const problem = page.getByRole('alert')

  await page.goto('/trophies', { waitUntil: 'networkidle' })
  await page.getByRole('group', { name: 'Beard' }).getByText('Full', { exact: true }).click()
  await expect(problem).toContainText('didn’t work')
  await expect(problem).toBeInViewport({ ratio: 1 })

  await page.goto('/fight', { waitUntil: 'networkidle' })
  for (const name of ['Swap boss', 'Start Recovery week']) {
    await page.getByRole('button', { name }).click()
    await expect(problem).toBeInViewport({ ratio: 1 })
  }
  // it must not cover the last thing on the page for good
  await page.getByRole('link', { name: 'Last week’s result' }).scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.getByRole('link', { name: 'Last week’s result' }).click({ timeout: 3000 })
  await expect(page).toHaveURL(/\/result\//)
})
