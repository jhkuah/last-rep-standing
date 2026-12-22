import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { open, seal } from '../../server/lib/secrets'

const key = randomBytes(32)

describe('sealed text', () => {
  it('opens to what went in', () => {
    for (const text of ['refresh-token', '', 'ünïcode 💪']) expect(open(seal(text, key), key)).toBe(text)
  })
  it('differs each time and hides the text', () => {
    expect(seal('refresh-token', key)).not.toBe(seal('refresh-token', key))
    expect(Buffer.from(seal('refresh-token', key), 'base64').toString('latin1')).not.toContain('refresh')
  })
  it('refuses any changed byte, a short text or another key', () => {
    const sealed = Buffer.from(seal('refresh-token', key), 'base64')
    for (let i = 0; i < sealed.length; i++) {
      const changed = Buffer.from(sealed)
      changed[i]! ^= 1
      expect(() => open(changed.toString('base64'), key), `byte ${i}`).toThrow()
    }
    expect(() => open(sealed.subarray(0, 20).toString('base64'), key)).toThrow()
    expect(() => open('', key)).toThrow()
    expect(() => open(sealed.toString('base64'), randomBytes(32))).toThrow()
  })
})
