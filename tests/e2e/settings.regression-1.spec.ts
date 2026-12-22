// Regression: ISSUE-004 — settings showed a choice that was not saved, and trying again did nothing
// Found by /qa on 2026-12-22
// Report: .gstack/qa-reports/run-20261222T131953Z/qa-report-last-rep-standing-2026-12-22.md
import type { Page } from '@playwright/test'
import { type App, connect, expect, test } from './app'

async function open(page: Page, app: App, username: string) {
  app.lifter(username)
  await connect(page)
  await expect(page).toHaveURL('/welcome')
  await page.goto('/settings', { waitUntil: 'networkidle' })
}
const stored = async (page: Page) => await (await page.request.get('/api/game')).json() as { unit: string; excluded: string[] }

test('a setting that could not be saved goes back, and trying again saves it', async ({ page, app }) => {
  await open(page, app, 'unsaved')
  await page.route('**/api/settings', route => route.abort())
  await page.getByText('Pounds').click()
  await expect(page.getByRole('status')).toContainText('didn’t work')
  await expect(page.getByRole('radio', { name: 'Kilograms' })).toBeChecked()
  await page.getByText('Core').click()
  await expect(page.getByRole('checkbox', { name: 'Core' })).not.toBeChecked()

  await page.unroute('**/api/settings')
  await page.getByText('Pounds').click()
  await expect(page.getByRole('status')).toContainText('Saved')
  expect(await stored(page)).toMatchObject({ unit: 'lb', excluded: [] })
})

test('two muscles ticked before the first is saved are both left out', async ({ page, app }) => {
  await open(page, app, 'quick')
  await page.route('**/api/settings', async (route) => { await new Promise(r => setTimeout(r, 400)); await route.continue() })
  await page.getByText('Legs').click()
  await page.getByText('Chest').click()
  await expect.poll(async () => (await stored(page)).excluded.toSorted()).toEqual(['chest', 'legs'])
  await expect(page.getByRole('checkbox', { name: 'Legs' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Chest' })).toBeChecked()
})

test('two settings that both fail go back to what is stored', async ({ page, app }) => {
  await open(page, app, 'twice')
  await page.route('**/api/settings', async (route) => { await new Promise(r => setTimeout(r, 400)); await route.abort() })
  await page.getByText('Legs').click()
  await page.getByText('Chest').click()
  await expect(page.getByRole('status')).toContainText('didn’t work')
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0)
})
