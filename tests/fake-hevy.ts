import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { HevyEvent } from '../server/lib/hevy'
import type { HevyTemplate, HevyWorkout } from '../shared/game/read-hevy'

interface FakeUser { id: string; username: string; workouts: HevyWorkout[]; templates: HevyTemplate[]; /** Hevy knows these but leaves them out of its list. */ unlisted: HevyTemplate[]; events: { at: string; event: HevyEvent }[]; revoked: boolean }

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

/** Stands in for hevy.com and api.hevyapp.com, including refresh tokens that work only once. */
export class FakeHevy {
  readonly clientId = 'fake-client'
  readonly clientSecret = 'fake-secret'
  users = new Map<string, FakeUser>()
  requests: string[] = []
  refreshes = 0
  /** Times a refresh token was used again. The real Hevy ends the connection for that. */
  reused = 0
  accessMinutes = 60
  /** Answers instead of the normal behaviour when it returns something. */
  intercept: ((url: URL) => Response | null | Promise<Response | null>) | null = null
  /** Rotates the token as usual, then loses the reply. */
  dropRefreshReply = false
  /** Who is signed in to Hevy on its consent page. */
  signedIn: string | null = null
  /** Allows at once instead of showing the consent page. */
  autoAllow = false
  now: () => Date

  #codes = new Map<string, string>()
  #access = new Map<string, { userId: string; expires: number }>()
  #refresh = new Map<string, { userId: string; used: boolean }>()

  constructor(now: () => Date = () => new Date()) { this.now = now }

  addUser(username: string, over: Partial<FakeUser> = {}): FakeUser {
    const user = { id: randomUUID(), username, workouts: [], templates: [], unlisted: [], events: [], revoked: false, ...over }
    this.users.set(user.id, user)
    return user
  }

  code(userId: string) {
    const code = randomUUID()
    this.#codes.set(code, userId)
    return code
  }

  issue(userId: string) {
    const access_token = `access-${randomUUID()}`
    const refresh_token = `refresh-${randomUUID()}`
    this.#access.set(access_token, { userId, expires: this.now().getTime() + this.accessMinutes * 60_000 })
    this.#refresh.set(refresh_token, { userId, used: false })
    return { access_token, refresh_token, token_type: 'Bearer', expires_in: this.accessMinutes * 60 }
  }

  fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    this.requests.push(`${request.method} ${url.pathname}${url.search}`)
    const instead = await this.intercept?.(url)
    if (instead) return instead
    if (url.pathname === '/oauth/authorize') return this.#consent(url)
    if (url.pathname === '/api/token') return this.#token(new URLSearchParams(await request.text()))
    return this.#api(url, request.headers.get('authorization'))
  }

  /** Serves the same answers over HTTP. Port 0 picks a free one. */
  async listen(port = 0) {
    const server = createServer(async (req, res) => {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk)
      const reply = await this.fetch(`http://${req.headers.host}${req.url}`, {
        method: req.method, headers: req.headers as Record<string, string>, body: chunks.length ? Buffer.concat(chunks) : undefined, redirect: 'manual',
      }).catch(() => null)
      if (!reply) return void res.destroy()
      res.writeHead(reply.status, Object.fromEntries(reply.headers)).end(await reply.text())
    })
    await new Promise<void>(resolve => server.listen(port, '127.0.0.1', resolve))
    return { url: `http://localhost:${(server.address() as AddressInfo).port}`, close: () => { server.closeAllConnections(); server.close() } }
  }

  #consent(url: URL) {
    const back = (params: Record<string, string>) => {
      const to = new URL(url.searchParams.get('redirect_uri')!)
      to.search = new URLSearchParams({ ...params, state: url.searchParams.get('state') ?? '' }).toString()
      return to.href
    }
    if (url.searchParams.get('client_id') !== this.clientId || !this.signedIn) return json({ error: 'invalid_client' }, 400)
    const allow = back({ code: this.code(this.signedIn) })
    if (this.autoAllow) return new Response(null, { status: 302, headers: { location: allow } })
    const link = (href: string, text: string) => `<a href="${href.replaceAll('&', '&amp;')}">${text}</a>`
    return new Response(`<!doctype html><title>Fake Hevy</title>${link(allow, 'Allow')} ${link(back({ error: 'access_denied' }), 'Decline')}`, { headers: { 'content-type': 'text/html' } })
  }

  #token(form: URLSearchParams) {
    if (form.get('client_id') !== this.clientId || form.get('client_secret') !== this.clientSecret) return json({ error: 'invalid_client' }, 401)
    if (form.get('grant_type') === 'authorization_code') {
      const userId = this.#codes.get(form.get('code') ?? '')
      if (!userId) return json({ error: 'invalid_grant' }, 400)
      this.#codes.delete(form.get('code')!)
      return json({ ...this.issue(userId), user_id: userId, username: this.users.get(userId)!.username, profile_pic: null })
    }
    const old = this.#refresh.get(form.get('refresh_token') ?? '')
    if (old?.used) this.reused++
    if (!old || old.used || this.users.get(old.userId)?.revoked !== false) return json({ error: 'invalid_grant' }, 400)
    old.used = true
    this.refreshes++
    const tokens = this.issue(old.userId)
    if (this.dropRefreshReply) {
      this.dropRefreshReply = false
      throw new TypeError('fetch failed')
    }
    return json(tokens)
  }

  #api(url: URL, authorization: string | null) {
    const access = this.#access.get(authorization?.replace('Bearer ', '') ?? '')
    const user = access && this.users.get(access.userId)
    if (!user || user.revoked || access.expires <= this.now().getTime()) return json({ error: 'Unauthorized' }, 401)
    const list = (key: string, all: unknown[], max: number) => {
      const page = Number(url.searchParams.get('page') ?? 1)
      const size = Number(url.searchParams.get('pageSize') ?? max)
      if (size > max) return json({ error: `pageSize must be ${max} or less` }, 400)
      const page_count = Math.ceil(all.length / size)
      if (page > Math.max(1, page_count)) return json({ error: 'Page not found' }, 404)
      return json({ page, page_count, [key]: all.slice((page - 1) * size, page * size) })
    }
    if (url.pathname === '/v1/workouts') return list('workouts', user.workouts.toSorted((a, b) => b.start_time.localeCompare(a.start_time)), 10)
    if (url.pathname === '/v1/workouts/events') return list('events', user.events.filter(e => e.at >= (url.searchParams.get('since') ?? '')).toReversed().map(e => e.event), 10)
    if (url.pathname === '/v1/exercise_templates') return list('exercise_templates', user.templates, 100)
    const template = [...user.templates, ...user.unlisted].find(t => decodeURIComponent(url.pathname) === `/v1/exercise_templates/${t.id}`)
    if (template) return json(template)
    const workout = user.workouts.find(w => decodeURIComponent(url.pathname) === `/v1/workouts/${w.id}`)
    return workout ? json(workout) : json({ error: 'Not found' }, 404)
  }
}
