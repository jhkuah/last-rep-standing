// Regression: ISSUE-001 — the invite code was refused when typed with capitals
// Found by /qa on 2026-12-22
// Report: .gstack/qa-reports/run-20261222T131953Z/qa-report-last-rep-standing-2026-12-22.md
import { connect, expect, startApp, test } from './app'

test('the invite code works however someone types its capitals', async ({ browser }) => {
  const app = await startApp({ INVITE_CODE: 'Last-Rep' })
  const page = await browser.newPage({ baseURL: app.url })
  try {
    app.lifter('shouter')
    await connect(page, { invite: ' LAST-rep ' })
    await expect(page).toHaveURL('/welcome')
  }
  finally {
    await page.close()
    await app.stop()
  }
})
