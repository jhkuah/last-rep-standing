import { randomBytes } from 'node:crypto'
import { useSettings } from '../../lib/deps'
import { connectingSession, lifterId, sameText } from '../../lib/session'

const isTimeZone = (name: string) => {
  try { return name.length < 65 && !!new Intl.DateTimeFormat('en', { timeZone: name }) }
  catch { return false }
}

/** Checks everything we can before sending someone to Hevy, because each visit there can use up one of our accounts. */
export default defineEventHandler(async (event) => {
  const { hevyClientId, hevyAuthBase, publicUrl, inviteCode } = useSettings()
  const query = getQuery(event)
  const text = (name: string) => (typeof query[name] === 'string' ? query[name].trim() : '')
  const back = (problem: string) => sendRedirect(event, `/connect?problem=${problem}`)

  if (text('agree') !== 'yes') return back('agree')
  if (inviteCode && !await lifterId(event) && !sameText(text('invite').toLowerCase(), inviteCode.toLowerCase())) return back('invite')
  const timeZone = text('timeZone')
  if (!timeZone || !isTimeZone(timeZone)) return back('zone')

  const state = randomBytes(32).toString('base64url')
  await (await connectingSession(event)).update({ state, timeZone })
  return sendRedirect(event, `${hevyAuthBase}/oauth/authorize?${new URLSearchParams({ client_id: hevyClientId, redirect_uri: `${publicUrl}/oauth/callback`, state })}`)
})
