import { request } from 'node:http'
import { connect, expect, startApp, test } from './app'

test('connecting replays four weeks and shows this week’s boss', async ({ page, app }) => {
  app.lifter('jo')
  await connect(page)
  await expect(page).toHaveURL('/welcome')
  await expect(page.getByRole('heading', { name: 'Your last 4 weeks' })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: /Defeated|Escaped/ })).toHaveCount(4)
  await expect(page.getByRole('heading', { name: 'The Leg Day Dodger' })).toBeVisible()
  const [cookie] = (await page.context().cookies()).filter(c => c.name === 'lifter')
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax' })
  expect((await page.context().cookies()).map(c => c.name)).toEqual(['lifter'])
})

test('declining at Hevy is no problem', async ({ page, app }) => {
  app.lifter('declines')
  await connect(page, { decline: true })
  await expect(page).toHaveURL(/\/connect/)
  await expect(page.getByRole('alert')).toContainText('No problem, nothing was connected')
  await expect(page.getByRole('main').getByRole('link', { name: /demo/i })).toBeVisible()
  expect((await page.request.get('/api/game')).status()).toBe(401)
})

test('a callback we did not ask for is refused', async ({ page, app }) => {
  const user = app.lifter('victim')
  const before = app.fake.requests.length
  await page.goto(`/oauth/callback?code=${app.fake.code(user.id)}&state=wrong`)
  await expect(page).toHaveURL(/\/connect/)
  await expect(page.getByRole('alert')).toContainText('Start again')
  // also with a real attempt under way
  await page.getByLabel('Use my Hevy workouts to run my boss fights').check()
  await page.getByRole('button', { name: 'Continue to Hevy' }).click()
  await page.goto(`/oauth/callback?code=${app.fake.code(user.id)}&state=wrong`)
  await expect(page).toHaveURL(/\/connect/)
  expect(app.fake.requests.slice(before).filter(r => r.startsWith('POST'))).toEqual([])
  expect((await page.request.get('/api/game')).status()).toBe(401)
})

test('refreshing the callback or connecting twice keeps one lifter', async ({ page, app }) => {
  app.lifter('twice')
  let callback = ''
  page.on('request', r => r.url().includes('/oauth/callback') && (callback = r.url()))
  await connect(page)
  await expect(page.getByRole('heading', { name: 'The Leg Day Dodger' })).toBeVisible()
  expect((await page.request.patch('/api/settings', { data: { unit: 'lb' }, headers: { origin: app.url } })).ok()).toBe(true)
  await page.goto(callback)
  await expect(page).toHaveURL('/welcome')
  await connect(page)
  await expect(page).toHaveURL('/welcome')
  // the settings are still there, so it is the same lifter
  expect(await (await page.request.get('/api/game')).json()).toMatchObject({ username: 'twice', unit: 'lb' })
})

test('access that ended in Hevy asks to connect again, and that restores the game', async ({ page, app }) => {
  const user = app.lifter('returns')
  await connect(page)
  await expect(page.getByRole('heading', { name: 'The Leg Day Dodger' })).toBeVisible()
  user.revoked = true
  await app.save(user, 'legs')
  await expect.poll(async () => (await (await page.request.get('/api/game')).json()).status).toBe('reconnect')
  await page.goto('/welcome')
  await expect(page.getByRole('heading', { name: 'Connect again' })).toBeVisible()
  user.revoked = false
  await connect(page)
  await expect(page.getByRole('heading', { name: 'The Leg Day Dodger' })).toBeVisible()
})

test('disconnecting asks once, deletes everything and signs out', async ({ page, app }) => {
  app.lifter('leaver')
  await connect(page)
  await expect(page.getByRole('heading', { name: 'The Leg Day Dodger' })).toBeVisible()
  await page.request.patch('/api/settings', { data: { unit: 'lb' }, headers: { origin: app.url } })
  await page.goto('/settings', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Disconnect' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('cannot be undone')
  await dialog.getByRole('button', { name: 'Keep my game' }).click()
  await expect(dialog).toBeHidden()
  expect((await page.request.get('/api/game')).status()).toBe(200)
  await page.getByRole('button', { name: 'Disconnect' }).click()
  await dialog.getByRole('button', { name: 'Delete everything' }).click()
  await expect(page.getByText('Everything we stored about you is deleted')).toBeVisible()
  await expect(page.getByText('Apps and AI plugins')).toBeVisible()
  expect(await page.context().cookies()).toEqual([])
  expect((await page.request.get('/api/game')).status()).toBe(401)
  await connect(page)
  await expect(page).toHaveURL('/welcome')
  await expect.poll(async () => (await (await page.request.get('/api/game')).json()).unit).toBe('kg')
})

test('settings change the unit and leave out a muscle', async ({ page, app }) => {
  app.lifter('settings')
  await connect(page)
  await expect(page.getByRole('heading', { name: 'The Leg Day Dodger' })).toBeVisible()
  await page.goto('/settings', { waitUntil: 'networkidle' })
  await page.getByRole('radio', { name: 'Pounds' }).check()
  await page.getByRole('checkbox', { name: 'Legs' }).check()
  await expect(page.getByRole('status')).toContainText('Saved')
  await expect.poll(async () => await (await page.request.get('/api/game')).json()).toMatchObject({ unit: 'lb', excluded: ['legs'] })
  await page.reload()
  await expect(page.getByRole('radio', { name: 'Pounds' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Legs' })).toBeChecked()
})

test('requests that change something must come from our own pages', async ({ page, app }) => {
  app.lifter('origin')
  await connect(page)
  await expect(page).toHaveURL('/welcome')
  const calls = [['post', '/api/sync'], ['patch', '/api/settings'], ['delete', '/api/account'], ['post', '/api/fight/swap'], ['post', '/api/fight/recovery'], ['patch', '/api/fighter']] as const
  for (const [method, path] of calls) {
    for (const headers of [{ origin: 'https://evil.example' }, { origin: 'null' }, undefined]) expect((await page.request[method](path, { headers, data: {} })).status(), `${method} ${path}`).toBe(403)
  }
  expect((await page.request.get('/api/game')).status()).toBe(200)
})

test('requests with nonsense are refused, and without signing in too', async ({ page, app, playwright }) => {
  app.lifter('nonsense')
  await connect(page)
  await expect(page).toHaveURL('/welcome')
  const headers = { origin: app.url }
  const bad: ['patch' | 'post', string, unknown][] = [
    ['patch', '/api/settings', { unit: 'stone' }], ['patch', '/api/settings', { excluded: ['feet'] }], ['patch', '/api/settings', { excluded: 'legs' }], ['patch', '/api/settings', null],
    ['post', '/api/fight/recovery', { on: 'yes' }], ['patch', '/api/fighter', { look: { skin: 'red' } }], ['patch', '/api/fighter', { weekStart: "'; drop", worn: true }],
    ['patch', '/api/fighter', { weekStart: '2026-12-21', buddy: 1.5, worn: true }], ['patch', '/api/fighter', { weekStart: '2026-12-21', buddy: '1', worn: true }], ['patch', '/api/fighter', {}],
  ]
  for (const [method, path, data] of bad) expect((await page.request[method](path, { headers, data })).status(), `${path} ${JSON.stringify(data)}`).toBe(400)
  const stranger = await playwright.request.newContext({ baseURL: app.url, extraHTTPHeaders: headers })
  expect((await stranger.get('/api/game')).status()).toBe(401)
  for (const [method, path] of [['post', '/api/sync'], ['delete', '/api/account'], ['post', '/api/fight/swap']] as const) expect((await stranger[method](path)).status()).toBe(401)
  await stranger.dispose()
})

test('an unknown time zone goes back to the page and stores nothing', async ({ page, app }) => {
  app.lifter('zone')
  const before = app.fake.requests.length
  for (const zone of ['Mars/Base', '', 'x'.repeat(200)]) {
    await page.goto(`/api/auth/start?agree=yes&timeZone=${zone}`)
    await expect(page).toHaveURL(/\/connect/)
    await expect(page.getByRole('alert')).toContainText('time zone')
  }
  await page.goto('/api/auth/start?timeZone=Europe/Madrid')
  await expect(page.getByRole('alert')).toContainText('Tick the box')
  expect(app.fake.requests.length).toBe(before)
})

test('the pages about connecting and privacy are open to everyone', async ({ page }) => {
  await page.goto('/connect', { waitUntil: 'networkidle' })
  const button = page.getByRole('button', { name: 'Continue to Hevy' })
  await expect(button).toBeDisabled()
  await page.getByLabel('Use my Hevy workouts to run my boss fights').check()
  await expect(button).toBeEnabled()
  await expect(page.getByLabel('Invite code')).toHaveCount(0)
  await expect(page.getByRole('main')).toContainText('16 weeks')
  await page.goto('/privacy')
  await expect(page.getByRole('main')).toContainText('hello@example.com')
  await expect(page.getByRole('main')).toContainText('7 days')
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Play the demo' })).toBeVisible()
  await expect(page.getByRole('contentinfo')).toContainText('Not made, run or endorsed by Hevy')
})

test('pages for lifters send strangers to the connect page', async ({ page }) => {
  for (const path of ['/welcome', '/settings']) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/connect/)
  }
})

test('while an invite code is set, only the right one leads to Hevy', async ({ browser }) => {
  const app = await startApp({ INVITE_CODE: 'last-rep' })
  const page = await browser.newPage({ baseURL: app.url })
  try {
    app.lifter('invited')
    for (const code of ['', 'wrong', 'last-re', 'LAST-REP2']) {
      await page.goto('/connect', { waitUntil: 'networkidle' })
      await page.getByLabel('Use my Hevy workouts to run my boss fights').check()
      if (code) await page.getByLabel('Invite code').fill(code)
      await page.getByRole('button', { name: 'Continue to Hevy' }).click()
      await expect(page.getByRole('alert')).toContainText('That code doesn’t work')
    }
    expect(app.fake.requests).toEqual([])
    await connect(page, { invite: ' last-rep ' })
    await expect(page).toHaveURL('/welcome')
    // someone who is connected already does not need it again
    await page.goto('/connect')
    await expect(page.getByLabel('Invite code')).toHaveCount(0)
    await connect(page)
    await expect(page).toHaveURL('/welcome')
    await page.goto('/demo')
    await expect(page.getByRole('heading', { name: 'The Leg Day Dodger' })).toBeVisible()
  }
  finally {
    await page.close()
    await app.stop()
  }
})

test('pages with someone’s training are never stored by browsers or servers in between', async ({ page, app }) => {
  app.lifter('cached')
  await connect(page)
  await expect(page.getByRole('heading', { name: 'The Leg Day Dodger' })).toBeVisible()
  for (const path of ['/welcome', '/fight', '/trophies', '/settings', '/result/2026-12-14', '/api/game', '/connect', '/api/about']) {
    expect((await page.request.get(path)).headers()['cache-control'], path).toContain('no-store')
  }
  // the app's own files hold nothing private and never change
  const file = await page.locator('script[src^="/_nuxt/"]').first().getAttribute('src')
  expect((await page.request.get(file!)).headers()['cache-control']).toContain('immutable')
})

test('a message to the webhook that is too long is refused, also when it hides its length', async ({ app }) => {
  const send = (chunks: number) => new Promise<number>((done, fail) => {
    const call = request(`${app.url}/api/hevy/webhook`, { method: 'POST', headers: { 'content-type': 'application/json' } }, (reply) => { reply.resume(); done(reply.statusCode!) })
    call.on('error', fail)
    for (let i = 0; i < chunks; i++) call.write('x'.repeat(1000))
    call.end()
  })
  expect(await send(9)).toBe(401)
  expect(await send(11)).toBe(413)
  expect(await send(2000)).toBe(413)
})

test('nothing private reaches the server’s log', async ({ page, app }) => {
  const user = app.lifter('private-name')
  await connect(page)
  await expect(page.getByRole('heading', { name: 'The Leg Day Dodger' })).toBeVisible()
  user.revoked = true
  await app.save(user, 'legs')
  for (const secret of ['access-', 'refresh-', app.fake.clientSecret, 'private-name', 'Leg day', user.id]) expect(app.log()).not.toContain(secret)
})

test('on its real https address, cookies are only sent securely', async () => {
  const app = await startApp({ PUBLIC_URL: 'https://boss.example' })
  try {
    const reply = await fetch(`${app.url}/api/auth/start?agree=yes&timeZone=Europe/Madrid`, { redirect: 'manual' })
    const cookie = reply.headers.get('set-cookie')!
    expect(cookie).toMatch(/^connecting=.*HttpOnly; Secure; SameSite=Lax/)
    const minutes = (Date.parse(cookie.match(/Expires=([^;]+)/)![1]!) - Date.now()) / 60_000
    expect(minutes).toBeGreaterThan(9)
    expect(minutes).toBeLessThanOrEqual(10)
    const to = new URL(reply.headers.get('location')!)
    expect(Object.fromEntries(to.searchParams)).toEqual({ client_id: app.fake.clientId, redirect_uri: 'https://boss.example/oauth/callback', state: expect.stringMatching(/^[\w-]{43}$/) })
    const page = await fetch(app.url)
    expect(page.headers.get('content-security-policy')).toContain("frame-ancestors 'none'")
  }
  finally { await app.stop() }
})
