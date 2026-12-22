import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import type { GameView } from '../../shared/game/view'
import { type App, connect, expect, test } from './app'

const DODGER = 'The Leg Day Dodger'
const down = (url: URL) => (url.pathname.startsWith('/v1') ? new Response('busy', { status: 503 }) : null)
const boss = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const health = async (page: Page) => Number(await page.getByRole('meter', { name: 'Health', exact: true }).getAttribute('aria-valuenow'))
const refocus = (page: Page) => page.evaluate(() => { window.dispatchEvent(new Event('focus')) })
const fighter = (page: Page) => page.getByRole('img', { name: /^Your fighter/ }).first()
const picture = (page: Page) => fighter(page).evaluate((c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(0, 0, 64, 64).data.join())
const game = async (page: Page) => await (await page.request.get('/api/game')).json() as GameView
/** Changes what the server answers, for situations that take weeks to reach. */
const answer = (page: Page, change: (view: GameView) => void) => page.route('**/api/sync', async (route) => {
  try {
    const response = await route.fetch()
    const view = await response.json() as GameView
    change(view)
    await route.fulfill({ response, json: view })
  }
  catch { /* the page moved on before the answer came */ }
})

async function play(page: Page, app: App, username: string, options?: { empty: boolean }) {
  const user = app.lifter(username, options)
  await connect(page)
  await expect(page.getByRole('link', { name: 'Fight', exact: true }).last()).toBeVisible()
  await expect(page.getByRole('heading', { name: options?.empty ? 'The Gymtimidator' : DODGER, level: 2 })).toBeVisible()
  return user
}
const openFight = async (page: Page, name = DODGER) => {
  await page.goto('/fight', { waitUntil: 'networkidle' })
  await expect(boss(page, name)).toBeVisible()
}

test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }))
test.afterEach(({ app }) => { app.fake.intercept = null })

test('the first screen leads to the fight', async ({ page, app }) => {
  await play(page, app, 'first')
  await expect(page.getByText('You keep: stopwatch')).toBeVisible()
  await page.getByRole('main').getByRole('link', { name: 'Fight' }).click()
  await expect(page).toHaveURL('/fight')
  await expect(boss(page, DODGER)).toBeVisible()
  await expect(page.getByText('Rookie')).toBeVisible()
  await expect(page.getByText('Updated just now')).toBeVisible()
})

test('a new workout hits the boss without a reload', async ({ page, app }) => {
  const user = await play(page, app, 'hitter')
  await openFight(page)
  const before = await health(page)
  await page.evaluate((name) => {
    const canvas = document.querySelector(`canvas[aria-label^="${name}"]`)!
    const seen = Object.assign(window, { hits: 0 })
    new MutationObserver(all => all.forEach((m) => {
      if (canvas.classList.contains('figure-hit') && !m.oldValue!.includes('figure-hit')) seen.hits++
    })).observe(canvas, { attributeFilter: ['class'], attributeOldValue: true })
  }, DODGER)
  await app.save(user, 'push')
  await refocus(page)
  await expect.poll(() => health(page)).toBeLessThan(before)
  await expect(page.getByText('Push day')).toBeVisible()
  await refocus(page)
  await page.waitForTimeout(700)
  // only set in a page that was never reloaded
  expect(await page.evaluate(() => (window as never as { hits?: number }).hits)).toBe(1)
})

test('a fight left open notices a workout deleted in Hevy', async ({ page, app }) => {
  const user = await play(page, app, 'deleter')
  await app.save(user, 'push')
  await expect.poll(async () => JSON.stringify(await game(page))).toContain('Push day')
  await page.clock.install()
  await openFight(page)
  await expect(page.getByText('Push day')).toBeVisible()
  // Hevy sends no message about this, so only asking Hevy again can show it
  await answer(page, view => view.fight!.score.days.forEach((d) => { d.workouts = [] }))
  await page.clock.fastForward(30_000)
  await expect(page.getByText('Push day')).toHaveCount(0)
})

test('the boss can be swapped once', async ({ page, app }) => {
  await play(page, app, 'swapper')
  await openFight(page)
  await page.getByRole('button', { name: 'Swap boss' }).click()
  await expect(boss(page, DODGER)).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: 'That was this week’s swap' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Swap boss' })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('meter', { name: 'Health', exact: true })).toBeVisible()
  await expect(boss(page, DODGER)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Swap boss' })).toHaveCount(0)
})

test('the tour shows the way, and the owner of a gym stands at its end', async ({ page, app }) => {
  await play(page, app, 'tourist')
  await openFight(page)
  await expect(page.getByText('Garage gym', { exact: true }).first()).toBeVisible()
  const stops = page.getByRole('listitem').filter({ hasText: /wins?, / })
  await expect(stops).toHaveCount(0)
  await page.getByText('See every stop').click()
  await expect(stops).toHaveCount(7)
  await expect(stops.first()).toHaveText('Garage gym0 of 1 win, Regular')
  await expect(stops.last()).toHaveText('Arena40 wins, Gym Legend')

  await answer(page, (view) => {
    Object.assign(view.fight!, { name: 'Damp Dennis', gym: 1, owner: 1, clears: true })
    view.fighter.wins = 2
  })
  await openFight(page, 'Damp Dennis')
  await expect(page.getByText(`Owner of the basement gym. Fights like ${DODGER}.`)).toBeVisible()
  await expect(page.getByText('Beat Damp Dennis and you’ve cleared the basement gym.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Swap his weak spot' })).toBeEnabled()
})

test('the dare can be swapped once, and what it gives can be worn', async ({ page, app }) => {
  const user = await play(page, app, 'daring')
  await openFight(page)
  const box = page.getByRole('region', { name: 'Weekly dare' })
  const first = (await game(page)).dare!
  await expect(box.getByText(first.task)).toBeVisible()
  await box.getByRole('button', { name: 'Swap dare' }).click()
  await expect(box.getByRole('status')).toHaveText('That was this week’s swap.')
  await expect(box.getByText(first.task)).toHaveCount(0)
  await expect(box.getByRole('button', { name: 'Swap dare' })).toHaveCount(0)
  const { dare } = await game(page)
  expect(dare!.prize).toEqual(first.prize)
  await expect(box.getByText(dare!.task)).toBeVisible()

  // the server says it is done, with the part that came with it
  await answer(page, (view) => {
    view.dare = { ...view.dare!, done: true, line: 'Fair’s fair. It’s yours.' }
    view.fighter.loot.push({ weekStart: view.fight!.setup.weekStart, bossId: 'dodger', buddy: 8, ...view.dare.prize, print: null, colours: view.dare.figure.colours, worn: false, from: view.dare.name })
  })
  await app.save(user, 'push')
  await openFight(page)
  await expect(box.getByText('You did it.')).toBeVisible()
  await expect(box.getByText('The next dare comes on Monday.')).toBeVisible()
  await expect(box.getByRole('button', { name: 'Wear it' })).toBeVisible()
})

test('Recovery week halves the health, and can be given back', async ({ page, app }) => {
  await play(page, app, 'recovers')
  await openFight(page)
  const full = await health(page)
  await page.getByRole('button', { name: 'Start Recovery week' }).click()
  await expect(page.getByText('Recovery week: no armour')).toBeVisible()
  expect(Math.abs(await health(page) - full / 2)).toBeLessThanOrEqual(10)
  await page.getByRole('button', { name: 'End Recovery week' }).click()
  await expect.poll(() => health(page)).toBe(full)
})

test('Recovery week says when it returns', async ({ page, app }) => {
  await play(page, app, 'rested')
  await answer(page, (view) => { view.fight!.recoveryFrom = '2027-01-18' })
  await openFight(page)
  await expect(page.getByRole('button', { name: 'Start Recovery week' })).toBeDisabled()
  await expect(page.getByText('again from 18 January 2027')).toBeVisible()
})

test('while Hevy is down, the last fight stays and says how old it is', async ({ page, app }) => {
  const user = await play(page, app, 'patient')
  app.fake.intercept = down
  await app.save(user, 'push')
  await expect.poll(async () => (await game(page)).stale).toBe(true)
  await page.clock.setFixedTime(Date.now() + 2 * 3_600_000 + 60_000)
  await openFight(page)
  await expect(page.getByText('Updated 2 hours ago')).toBeVisible()
  await expect(page.getByText('Hevy isn’t answering')).toBeVisible()
})

test('when Hevy is down at first, the game appears by itself later', async ({ page, app }) => {
  test.setTimeout(45_000)
  app.lifter('early')
  app.fake.intercept = down
  await connect(page)
  await expect(page.getByRole('heading', { name: 'Hevy is busy' })).toBeVisible()
  await expect(page.getByText('We’ll keep trying')).toBeVisible()
  await page.evaluate(() => Object.assign(window, { same: true }))
  app.fake.intercept = null
  await expect(page.getByRole('heading', { name: DODGER, level: 2 })).toBeVisible({ timeout: 30_000 })
  expect(await page.evaluate(() => (window as never as { same?: boolean }).same)).toBe(true)
})

test('someone without workouts meets the Gymtimidator, can win, and dresses their fighter', async ({ page, app }) => {
  const user = await play(page, app, 'new', { empty: true })
  await expect(page.getByText('Escaped')).toHaveCount(0)
  await openFight(page, 'The Gymtimidator')
  await expect(page.getByRole('main').getByRole('link', { name: 'Play the demo' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Swap boss' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Start Recovery week' }).click()
  await expect(page.getByText('Recovery week: no armour')).toBeVisible()

  await app.save(user, 'full')
  await refocus(page)
  const won = page.getByRole('region', { name: 'You beat The Gymtimidator' })
  await expect(won).toBeVisible()
  await expect(page.getByText('Regular')).toBeVisible()
  // the one after him is here, and this month's Recovery week was for the last one
  await expect(page.getByText('Starts Monday')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start Recovery week' })).toBeDisabled()
  const full = await health(page)
  await app.save(user, 'full')
  await refocus(page)
  await expect.poll(() => health(page)).toBeLessThan(full)
  await expect(page.getByText('That’s a head start. His week begins on Monday.')).toBeVisible()
  await expect(page.getByText('A head start on The Gymtimidator')).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  await won.getByRole('link', { name: 'See your result' }).click()

  await expect(boss(page, 'You beat The Gymtimidator')).toBeVisible()
  await expect(page.getByText('Full body')).toBeVisible()
  const bare = await picture(page)
  await page.getByRole('button', { name: 'Wear it' }).click()
  await expect(fighter(page)).toHaveAccessibleName(/wearing (dumbbells|loaded barbell)/)
  const dressed = await picture(page)
  expect(dressed).not.toBe(bare)
  await openFight(page, 'The Gymtimidator')
  await expect(fighter(page)).toHaveAccessibleName(/wearing/)
  expect(await picture(page)).toBe(dressed)

  await page.goto('/trophies', { waitUntil: 'networkidle' })
  const trophies = page.getByRole('list', { name: 'Trophies' }).getByRole('listitem')
  await expect(trophies).toHaveCount(1)
  await expect(trophies).not.toContainText('replayed')
  await expect(page.getByText('2 more wins to Spotter')).toBeVisible()
  await trophies.getByRole('button', { name: 'Take off' }).click()
  await expect(fighter(page)).toHaveAccessibleName('Your fighter')
  expect(await picture(page)).toBe(bare)
})

test('a boss who came early can be swapped and rested before his week', async ({ page, app }) => {
  await play(page, app, 'early')
  await answer(page, (view) => {
    view.beaten = { ...view.fight!, won: true, canSwap: false, line: 'Fine.' }
    view.fight = { ...view.fight!, name: 'Count Benchula', startsOn: '2030-01-07', canSwap: true, setup: { ...view.fight!.setup, bossId: 'benchula', seed: 7 } }
  })
  await openFight(page, 'Count Benchula')
  await expect(page.getByText('Starts Monday')).toBeVisible()
  await expect(page.getByText('days left')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Swap boss' })).toBeEnabled()
  await expect(page.getByText('Taking it easy next week?')).toBeVisible()
})

test('the picture can be downloaded, with weights only on request', async ({ page, app }) => {
  await play(page, app, 'sharer')
  const { trophies, lastFight } = await game(page)
  await answer(page, (view) => { view.trophies[0]!.finisher = { title: 'Bench Press (Barbell)', kg: 80, reps: 9, seconds: null } })
  await page.goto(`/result/${trophies[0]!.weekStart}`, { waitUntil: 'networkidle' })
  const words = page.getByRole('img', { name: /^Picture to share/ })
  await expect(words).toHaveAccessibleName(/I beat Past Me.*replayed.*Critical hit: Bench Press\. Title: Rookie/)
  await expect(words).not.toHaveAccessibleName(/\d kg/)
  await page.getByLabel('Show weights').check()
  await expect(words).toHaveAccessibleName(/\d kg/)
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download picture' }).click()])
  expect(download.suggestedFilename()).toBe(`last-rep-standing-${trophies[0]!.weekStart}.png`)
  const png = readFileSync(await download.path())
  expect(png.subarray(1, 4).toString()).toBe('PNG')
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350])
  expect(png.length).toBeGreaterThan(15_000)

  expect(lastFight!.won).toBe(false)
  await page.goto(`/result/${lastFight!.weekStart}`, { waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${lastFight!.name} got away`)
  await expect(words).toHaveAccessibleName(/got away/)
  await expect(words).not.toHaveAccessibleName(/Title|Rookie/)
  await expect(page.getByLabel('Show weights')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Wear it' })).toHaveCount(0)
})

for (const won of [true, false]) {
  test(`the fight links to last week’s result when it was ${won ? 'won' : 'lost'}`, async ({ page, app }) => {
    await play(page, app, `last-${won}`)
    await answer(page, (view) => { view.lastFight!.won = won })
    await openFight(page)
    await page.getByRole('link', { name: 'Last week’s result' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(won ? /^You beat / : / got away$/)
  })
}

test('nobody stands in front of the words on the picture', async ({ page, app }) => {
  await play(page, app, 'poser')
  const { trophies, lastFight } = await game(page)
  await answer(page, (view) => {
    for (const f of [view.trophies[0]!, view.lastFight!]) {
      // as many lines as a picture can have
      Object.assign(f, { bossId: 'gymtimidator', name: 'The Gymtimidator', clears: f.won, finisherTitle: 'Full body', finisher: { title: 'Bench Press (Barbell)', kg: 80, reps: 9, seconds: null } })
      view.fighter.loot.push({ ...view.fighter.loot[0]!, weekStart: f.weekStart, buddy: 1 })
    }
  })
  await page.addInitScript(() => {
    const words = Object.assign(window, { words: {} as Record<string, number[]> }).words
    const fillText = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y) {
      words[text] = [x, y, this.measureText(text).width, parseInt(this.font.split(' ')[1]!)]
      fillText.call(this, text, x, y)
    }
  })
  for (const [week, last] of [[trophies[0]!.weekStart, 'Title: Rookie'], [lastFight!.weekStart, 'There is always another Monday.']]) {
    await page.goto(`/result/${week}`, { waitUntil: 'networkidle' })
    const picture = page.getByRole('img', { name: /^Picture to share: .*Gymtimidator.*gym budd/ })
    await expect(picture).toBeVisible()
    await expect(page.getByRole('link', { name: 'Download picture' })).toBeVisible()
    const covered = await picture.evaluate((canvas: HTMLCanvasElement) => {
      const lines = Object.entries((window as never as { words: Record<string, number[]> }).words).filter(([, [, y]]) => y! < canvas.height / 2)
      return {
        lines: lines.map(([text]) => text),
        // white words on red have no dark dots, and every figure has a dark outline
        hidden: lines.filter(([, [x, y, width, height]]) => canvas.getContext('2d')!.getImageData(x!, y!, width!, height!).data.some((v, i) => i % 4 === 0 && v < 150)).map(([text]) => text),
      }
    })
    expect(covered.lines).toContain(last)
    expect(covered.hidden).toEqual([])
  }
})

test('a week without a result says so', async ({ page, app }) => {
  await play(page, app, 'lost')
  for (const week of ['2020-01-06', 'nonsense']) {
    await page.goto(`/result/${week}`)
    await expect(page.getByRole('heading', { name: 'No result for that week' })).toBeVisible()
  }
})

test('trophies are wins only, and can be worn', async ({ page, app }) => {
  await play(page, app, 'collector')
  const { trophies } = await game(page)
  await page.goto('/trophies', { waitUntil: 'networkidle' })
  const items = page.getByRole('list', { name: 'Trophies' }).getByRole('listitem')
  await expect(items).toHaveCount(trophies.length)
  await expect(items.first()).toContainText('Past You')
  await expect(items.first()).toContainText(/Week of \d+ \w+ 20\d\d, replayed/)
  await expect(page.getByRole('list', { name: 'Trophies' })).not.toContainText(DODGER)
  await expect(page.getByText('1 more win')).toBeVisible()
  await items.first().getByRole('button', { name: 'Wear it' }).click()
  await expect(fighter(page)).toHaveAccessibleName('Your fighter, wearing stopwatch')
  await page.reload()
  await expect(fighter(page)).toHaveAccessibleName('Your fighter, wearing stopwatch')
})

test('a gym buddy falls to one workout, and his part stays wearable while the boss stands', async ({ page, app }) => {
  const user = await play(page, app, 'friendly')
  await openFight(page)
  const box = page.getByRole('region', { name: 'Gym buddy' })
  const name = (await box.getByRole('heading', { level: 3 }).textContent())!
  await app.save(user, 'push')
  await refocus(page)
  await expect(box).toContainText(`You beat ${name}`)
  await expect(box).toContainText('here for your next training day')
  await expect(page.getByRole('region', { name: /^You beat/ })).toHaveCount(0)
  const log = page.getByRole('listitem').filter({ hasText: new RegExp(`^Beat ${name}`) })
  await log.getByRole('button', { name: 'Wear it' }).click()
  await expect(fighter(page)).toHaveAccessibleName(/wearing/)
  const worn = (await fighter(page).getAttribute('aria-label'))!.replace('Your fighter, wearing ', '')

  await page.goto('/trophies', { waitUntil: 'networkidle' })
  await expect(page.getByText('Rookie')).toBeVisible()
  const part = page.getByRole('region', { name: 'From gym buddies' }).getByRole('button', { name: `${worn} from ${name}` })
  await expect(part).toHaveAttribute('aria-pressed', 'true')
  await part.click()
  await expect(part).toHaveAttribute('aria-pressed', 'false')
  await expect(fighter(page)).toHaveAccessibleName('Your fighter')
  await part.click()
  await expect(part).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(part).toHaveAttribute('aria-pressed', 'true')
})

test('a lost week still shows the gym buddies who fell', async ({ page, app }) => {
  await play(page, app, 'consoled')
  const { lastFight } = await game(page)
  await answer(page, (view) => {
    const part = view.fighter.loot[0]!
    for (const [i, from] of ['Kev from Curls', 'Shaker Steve'].entries()) view.fighter.loot.push({ ...part, weekStart: lastFight!.weekStart, buddy: i + 1, worn: false, from })
  })
  await page.goto(`/result/${lastFight!.weekStart}`, { waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/got away$/)
  await expect(page.getByRole('group', { name: 'From gym buddies' }).getByRole('button')).toHaveCount(2)
  await expect(page.getByRole('img', { name: /^Picture to share/ })).toHaveAccessibleName(/got away\. But I beat 2 of (his|my) gym buddies/)
})

test('the fighter’s look changes at once and stays', async ({ page, app }) => {
  await play(page, app, 'stylist')
  await page.goto('/trophies', { waitUntil: 'networkidle' })
  // the server answers late, and the screen must not wait for it
  await page.route('**/api/fighter', async (route) => { await new Promise(r => setTimeout(r, 400)); await route.continue() })
  const sent: unknown[] = []
  page.on('request', r => r.url().endsWith('/api/fighter') && sent.push(r.postDataJSON().look))
  const choose = (group: string, name: string) => page.getByRole('group', { name: group }).getByText(name, { exact: true }).click()
  let last = await picture(page)
  for (const [group, name] of [['Build', 'Dad bod'], ['Face', 'Big chin'], ['Hair', 'Mohawk'], ['Beard', 'Full']] as const) {
    await choose(group, name)
    await expect.poll(() => picture(page), { timeout: 300 }).not.toBe(last)
    last = await picture(page)
  }
  for (const group of ['Skin', 'Hair colour']) {
    const unused = page.getByRole('group', { name: group, exact: true }).getByRole('radio', { checked: false }).last()
    await unused.focus()
    await unused.press('Space')
    await expect.poll(() => picture(page), { timeout: 300 }).not.toBe(last)
    last = await picture(page)
  }
  await page.getByRole('button', { name: 'Roll new colours' }).click()
  await expect.poll(() => picture(page), { timeout: 300 }).not.toBe(last)
  last = await picture(page)
  await expect.poll(() => sent.length, { timeout: 8000 }).toBe(7)
  await expect.poll(async () => (await game(page)).fighter.look).toEqual(sent.at(-1))
  expect(sent.at(-1)).toMatchObject({ build: 'dad', head: 'chin', hair: 'mohawk', beard: 'full' })
  await page.waitForTimeout(600)
  expect(await picture(page)).toBe(last)
  await page.reload()
  await expect.poll(() => picture(page)).toBe(last)
})

test('a slow sync does not undo a change made meanwhile', async ({ page, app }) => {
  await play(page, app, 'racer')
  let release = () => {}
  const held = new Promise<void>((done) => { release = done })
  let answered = () => {}
  const read = new Promise<void>((done) => { answered = done })
  await page.route('**/api/sync', async (route) => {
    const response = await route.fetch()
    answered()
    await held
    await route.fulfill({ response })
  })
  await page.goto('/trophies')
  await read
  await page.getByRole('group', { name: 'Hair', exact: true }).getByText('Mohawk').click()
  await expect.poll(async () => (await game(page)).fighter.look.hair).toBe('mohawk')
  const changed = await picture(page)
  release()
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(200)
  expect(await picture(page)).toBe(changed)
})

test('a change that fails is taken back and says so', async ({ page, app }) => {
  await play(page, app, 'unlucky')
  await page.goto('/trophies', { waitUntil: 'networkidle' })
  const before = await picture(page)
  await page.route('**/api/fighter', route => route.abort())
  await page.getByRole('group', { name: 'Hair', exact: true }).getByText('Mohawk').click()
  await expect(page.getByRole('alert')).toContainText('didn’t work')
  await expect.poll(() => picture(page)).toBe(before)
})

test('every page fits a phone and a wide screen without errors', async ({ page, app }) => {
  const errors: string[] = []
  await app.save(await play(page, app, 'fits'), 'push')
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => ['error', 'warning'].includes(m.type()) && errors.push(`${m.text()} ${new URL(m.location().url || 'about:blank').pathname}`))
  const { trophies } = await game(page)
  for (const width of [320, 375, 1280]) {
    await page.setViewportSize({ width, height: 812 })
    for (const path of ['/', '/connect', '/privacy', '/welcome', '/fight', `/result/${trophies[0]!.weekStart}`, '/trophies', '/settings']) {
      await page.goto(path, { waitUntil: 'networkidle' })
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${path} at ${width}`).toBeLessThanOrEqual(0)
      const stretched = await page.locator('canvas.figure').evaluateAll(all => all.filter((c) => {
        const { paddingLeft, paddingTop } = getComputedStyle(c)
        return Math.abs(c.clientWidth - 2 * parseFloat(paddingLeft) - (c.clientHeight - 2 * parseFloat(paddingTop))) > 1
      }).length)
      expect(stretched, `${path} at ${width}`).toBe(0)
    }
  }
  expect(errors).toEqual([])
})
