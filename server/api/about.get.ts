import { useSettings } from '../lib/deps'
import { lifterId } from '../lib/session'

/** What the public pages need to know. */
export default defineEventHandler(async (event) => {
  const { publicContact, inviteCode } = useSettings()
  const connected = await lifterId(event) !== null
  return { contact: publicContact, connected, needsInvite: inviteCode !== null && !connected }
})
