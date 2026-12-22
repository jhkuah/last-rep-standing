import { createHash, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'
import type { Deps } from './fights'
import { useDeps, useSettings } from './deps'

const DAY = 24 * 3600
const sessionOptions = (name: string, maxAge: number) => {
  const { sessionPassword, publicUrl } = useSettings()
  return { name, maxAge, password: sessionPassword, cookie: { httpOnly: true, secure: publicUrl.startsWith('https:'), sameSite: 'lax' as const, path: '/' } }
}

/** Remembers who is signed in. Holds only our own id for the lifter. */
export const lifterSession = (event: H3Event) => useSession<{ id?: string }>(event, sessionOptions('lifter', 180 * DAY))
/** Lives while someone is on Hevy's page. */
export const connectingSession = (event: H3Event) => useSession<{ state?: string; timeZone?: string }>(event, sessionOptions('connecting', 600))

/** Deletes the cookie. h3's own `clear` only empties it. */
export function forget(event: H3Event, name: 'lifter' | 'connecting') {
  deleteCookie(event, name, { path: '/' })
}

/** Null for strangers, who get no cookie. */
export async function lifterId(event: H3Event): Promise<string | null> {
  if (!getCookie(event, 'lifter')) return null
  return (await lifterSession(event)).data.id ?? null
}

export async function signedIn(event: H3Event): Promise<{ deps: Deps; id: string }> {
  const id = await lifterId(event)
  if (!id) throw createError({ statusCode: 401, message: 'Connect with Hevy first' })
  return { deps: await useDeps(), id }
}

/** Compares without revealing how much was right. */
export function sameText(a: string, b: string): boolean {
  const digest = (text: string) => createHash('sha256').update(text).digest()
  return timingSafeEqual(digest(a), digest(b))
}
