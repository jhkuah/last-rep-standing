import { describe, expect, it } from 'vitest'
import { agoText, dayLabel } from '../../app/utils/dates'

describe('agoText', () => {
  const now = Date.parse('2026-12-22T12:00:00Z')
  it.each([
    [0, 'just now'], [59, 'just now'], [-300, 'just now'], [60, '1 minute ago'], [59 * 60, '59 minutes ago'], [3600, '1 hour ago'], [2 * 3600 + 100, '2 hours ago'],
    [23.9 * 3600, '23 hours ago'], [24 * 3600, '1 day ago'], [73 * 3600, '3 days ago'],
  ])('%s seconds', (seconds, text) => expect(agoText(new Date(now - seconds * 1000).toISOString(), now)).toBe(text))
})
it('writes calendar days the same in every time zone', () => {
  expect(dayLabel('2026-12-21')).toBe('21 December 2026')
})
