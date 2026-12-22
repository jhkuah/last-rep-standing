import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { readConfig } from '../../server/lib/config'

const good = {
  HEVY_CLIENT_ID: 'id-value', HEVY_CLIENT_SECRET: 'secret-value', SESSION_PASSWORD: 'p'.repeat(32), TOKEN_KEY: randomBytes(32).toString('base64'),
  DATABASE_URL: 'postgres://user:db-password@db/game', PUBLIC_URL: 'https://game.example', PUBLIC_CONTACT: 'hello@example.com',
}
const messageFor = (over: Record<string, string | undefined>) => {
  try { readConfig({ ...good, ...over }); return '' }
  catch (e) { return (e as Error).message }
}

describe('readConfig', () => {
  it('reads everything', () => {
    expect(readConfig(good)).toMatchObject({
      hevyClientId: 'id-value', hevyClientSecret: 'secret-value', databaseUrl: good.DATABASE_URL, publicUrl: 'https://game.example', inviteCode: null,
      hevyApiBase: 'https://api.hevyapp.com', hevyAuthBase: 'https://hevy.com',
    })
    expect(readConfig(good).tokenKey).toHaveLength(32)
    expect(readConfig({ ...good, INVITE_CODE: 'squat' }).inviteCode).toBe('squat')
    expect(readConfig({ ...good, INVITE_CODE: '' }).inviteCode).toBeNull()
    expect(readConfig({ ...good, PUBLIC_URL: 'https://game.example/' }).publicUrl).toBe('https://game.example')
  })
  it.each(Object.keys(good))('names %s when it is missing, and shows no values', (name) => {
    for (const empty of [undefined, '', '  ']) {
      const message = messageFor({ [name]: empty })
      expect(message).toContain(name)
      for (const other of Object.keys(good).filter(k => k !== name)) expect(message).not.toContain(other)
      for (const value of Object.values(good)) expect(message).not.toContain(value)
    }
  })
  it('names everything that is wrong at once', () => {
    const message = messageFor({ TOKEN_KEY: undefined, PUBLIC_CONTACT: undefined })
    expect(message).toContain('TOKEN_KEY')
    expect(message).toContain('PUBLIC_CONTACT')
  })
  it.each([
    ['SESSION_PASSWORD', 'short'], ['TOKEN_KEY', 'c2hvcnQ='], ['TOKEN_KEY', 'not base64 at all, but long enough to look right'], ['TOKEN_KEY', `${good.TOKEN_KEY}!`], ['PUBLIC_URL', 'game.example'], ['PUBLIC_URL', 'http://game.example'],
    ['HEVY_API_BASE', 'https://evil.example'], ['HEVY_AUTH_BASE', 'http://localhost.evil.example'], ['HEVY_API_BASE', 'nonsense'],
  ])('refuses a bad %s without repeating it', (name, value) => {
    const message = messageFor({ [name]: value })
    expect(message).toContain(name)
    expect(message).not.toContain(value)
  })
  it('allows a local Hevy stand-in and a local database only for local addresses', () => {
    const local = { ...good, PUBLIC_URL: 'http://localhost:3000', DATABASE_URL: undefined, HEVY_API_BASE: 'http://localhost:4000', HEVY_AUTH_BASE: 'http://127.0.0.1:4000' }
    expect(readConfig(local)).toMatchObject({ databaseUrl: null, hevyApiBase: 'http://localhost:4000', hevyAuthBase: 'http://127.0.0.1:4000' })
  })
})
