import type { Page } from '@playwright/test'
import { expect, test } from './app'

const health = (page: Page) => page.getByRole('meter', { name: 'Health', exact: true })
const armour = (page: Page) => page.getByRole('meter', { name: 'Armour' })
const value = async (meter: ReturnType<typeof health>) => Number(await meter.getAttribute('aria-valuenow'))
const push = (page: Page) => page.getByRole('button', { name: 'Log a push workout' })
const legs = (page: Page) => page.getByRole('button', { name: 'Log a leg workout' })
const beaten = (page: Page) => page.getByRole('region', { name: 'You beat The Leg Day Dodger' })
/** Logs push workouts until the boss falls. */
async function pushUntilWon(page: Page) {
  for (let i = 0; i < 4 && !await beaten(page).isVisible(); i++) await push(page).click()
  await expect(beaten(page)).toBeVisible()
}

test('the demo fight can be played and won without an account', async ({ page, app }) => {
  const hosts = new Set<string>()
  page.on('request', r => r.url().startsWith('http') && hosts.add(new URL(r.url()).host))
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))

  await page.goto('/demo', { waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { name: 'The Leg Day Dodger' })).toBeVisible()
  const full = await value(health(page))
  expect(await value(armour(page))).toBe(0)

  await push(page).click()
  await expect.poll(() => value(health(page))).toBeLessThan(full)
  expect(await value(armour(page))).toBe(0)
  await expect(page.getByText('Armour is halving your damage')).toBeVisible()

  await legs(page).click()
  await expect.poll(() => value(armour(page))).toBeGreaterThan(0)
  await expect(page.getByText('Armour is halving your damage')).toBeHidden()

  await pushUntilWon(page)
  await expect(beaten(page).getByRole('img', { name: 'The Leg Day Dodger, defeated' })).toBeVisible()

  const fighter = page.getByRole('img', { name: /^Your fighter/ })
  const picture = () => fighter.evaluate((c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(0, 40, 64, 24).data.join())
  await expect(page.getByText('tiny shorts').first()).toBeVisible()
  const before = await picture()
  await page.getByRole('group', { name: 'You keep his tiny shorts' }).getByRole('button', { name: 'Wear it' }).click()
  await expect(fighter).toHaveAccessibleName(/tiny shorts/)
  expect(await picture()).not.toBe(before)

  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  expect([...hosts]).toEqual([new URL(app.url).host])
  expect(errors).toEqual([])
})

test('each normal workout beats a gym buddy, and his part can be worn', async ({ page }) => {
  await page.goto('/demo', { waitUntil: 'networkidle' })
  const box = page.getByRole('region', { name: 'Gym buddy' })
  const standing = box.getByRole('heading', { level: 3 }).last()
  const first = (await standing.textContent())!
  const meter = box.getByRole('meter', { name: `${first}’s health` })
  expect(await meter.getAttribute('aria-valuenow')).toBe(await meter.getAttribute('aria-valuemax'))
  await expect(box).toContainText(/\d+ more sets beat him/)

  await push(page).click()
  await expect(box).toContainText(`You beat ${first}`)
  await expect(standing).not.toHaveText(first)
  const second = (await standing.textContent())!
  await expect(page.getByRole('listitem').filter({ hasText: new RegExp(`^Beat ${first}`) })).toHaveCount(1)
  const fighter = page.getByRole('img', { name: /^Your fighter/ })
  await page.getByRole('group', { name: /^You keep his/ }).getByRole('button', { name: 'Wear it' }).click()
  await expect(fighter).toHaveAccessibleName(/wearing/)

  await page.getByRole('button', { name: 'Rest a day' }).click()
  await expect(standing).toHaveText(second)
  await push(page).click()
  await expect(box).toContainText(`You beat ${second}`)
  await expect(page.getByRole('group', { name: /^You keep his/ })).toHaveCount(2)
  for (let i = 0; i < 7 && await push(page).isVisible(); i++) await push(page).click()
  await page.getByRole('button', { name: 'Start again' }).click()
  await expect(fighter).toHaveAccessibleName('Your fighter')
  await expect(standing).toHaveText(first)
})

test('the next boss comes as soon as the last one falls, and starts his week hurt', async ({ page }) => {
  await page.goto('/demo', { waitUntil: 'networkidle' })
  await expect(page.getByText('Your first win clears the garage gym.')).toBeVisible()
  await legs(page).click()
  await pushUntilWon(page)
  await expect(page.getByText('Garage gym cleared. Next stop: the basement gym.')).toBeVisible()
  await expect(page.getByText('2 more wins clear the basement gym.')).toBeVisible()
  await expect(page.getByText('Basement gym', { exact: true }).first()).toBeVisible()
  const name = page.getByRole('heading', { level: 1 })
  await expect(name).not.toHaveText('The Leg Day Dodger')
  const next = (await name.textContent())!
  await expect(page.getByText('Starts Monday')).toBeVisible()
  await expect(page.getByText('His armour counts from Monday.')).toBeVisible()
  const full = await value(health(page))
  expect(String(full)).toBe(await health(page).getAttribute('aria-valuemax'))

  await push(page).click()
  await expect.poll(() => value(health(page))).toBeLessThan(full)
  await expect(page.getByRole('listitem').filter({ hasText: `A head start on ${next}` }).last()).toBeVisible()
  for (let i = 0; i < 7 && await push(page).isVisible(); i++) await push(page).click()

  // what no longer counts says so, instead of a zero
  const capped = page.getByRole('listitem').filter({ hasText: `${next} takes no more before Monday` }).last()
  await expect(capped).toBeVisible()
  await expect(capped).not.toHaveText(/\b0\b/)
  // the week is over, and his own begins
  await expect(name).toHaveText(next)
  await expect(page.getByText('7 days left')).toBeVisible()
  const left = await value(health(page))
  expect(left).toBe(full - Math.floor(full / 4))
  await expect(page.getByText(`You took ${full - left} off him before Monday.`)).toBeVisible()
  await expect(beaten(page)).toBeVisible()
  await page.getByRole('button', { name: 'Start again' }).click()
  await expect(name).toHaveText('The Leg Day Dodger')
  await expect(beaten(page)).toHaveCount(0)
})

test('two days off do the weekly dare, and its prize can be worn', async ({ page }) => {
  await page.goto('/demo', { waitUntil: 'networkidle' })
  const dare = page.getByRole('region', { name: 'Weekly dare' })
  await expect(dare.getByText('Take two days off in a row this week.')).toBeVisible()
  await expect(dare.getByText('Do it and you keep his sunglasses.')).toBeVisible()
  await expect(dare.getByRole('button')).toHaveCount(0)
  const before = await value(health(page))
  await page.getByRole('button', { name: 'Rest a day' }).click()
  await expect(dare.getByRole('button')).toHaveCount(0)
  await page.getByRole('button', { name: 'Rest a day' }).click()
  await expect(dare.getByText('You did it.')).toBeVisible()
  expect(await value(health(page))).toBe(before)
  await dare.getByRole('button', { name: 'Wear it' }).click()
  await expect(page.getByRole('img', { name: /^Your fighter.*sunglasses/ }).first()).toBeVisible()
  await dare.getByRole('button', { name: 'Take off' }).click()
  await expect(page.getByRole('img', { name: /sunglasses/ })).toHaveCount(0)
})

test('the demo week ends if the boss is not beaten, and can start again', async ({ page }) => {
  await page.goto('/demo', { waitUntil: 'networkidle' })
  const rest = page.getByRole('button', { name: 'Rest a day' })
  for (let i = 0; i < 7; i++) await rest.click()
  await expect(page.getByText('He got away. That costs you nothing.')).toBeVisible()
  await expect(push(page)).toBeHidden()
  await page.getByRole('button', { name: 'Start again' }).click()
  await expect(page.getByText('7 days left')).toBeVisible()
  await expect(push(page)).toBeVisible()
})

test('nothing moves for people who ask for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/demo', { waitUntil: 'networkidle' })
  const boss = page.getByRole('img', { name: /^The Leg Day Dodger/ })
  const picture = () => boss.evaluate((c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(0, 0, 64, 64).data.join())
  const before = await picture()
  await page.waitForTimeout(1300)
  expect(await picture()).toBe(before)
})

test('the boss stays in view on a wide screen, however long the week gets', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/demo', { waitUntil: 'networkidle' })
  const boss = page.getByRole('img', { name: /^The Leg Day Dodger/ })
  await expect(boss).toBeInViewport({ ratio: 1 })
  for (let i = 0; i < 3; i++) await push(page).click()
  await page.getByRole('listitem').filter({ hasText: /^Mon/ }).scrollIntoViewIfNeeded()
  await expect(boss).toBeInViewport({ ratio: 1 })
})

test('the page fits narrow and wide screens', async ({ page }) => {
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/demo')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  }
})
