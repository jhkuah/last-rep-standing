import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, localDay, weekEndsAt, weekStartOf } from '../../shared/game/calendar'

describe('localDay', () => {
  it('uses the lifter’s time zone, not UTC', () => {
    expect(localDay('2026-12-27T22:30:00Z', 'Europe/Madrid')).toBe('2026-12-27')
    expect(localDay('2026-12-27T23:30:00Z', 'Europe/Madrid')).toBe('2026-12-28')
    expect(localDay('2026-12-28T03:00:00Z', 'America/New_York')).toBe('2026-12-27')
  })
})

describe('weekStartOf', () => {
  it('returns the Monday of that week, also for a Sunday and a Monday', () => {
    expect(weekStartOf('2026-12-27')).toBe('2026-12-21')
    expect(weekStartOf('2026-12-28')).toBe('2026-12-28')
    expect(weekStartOf('2027-01-01')).toBe('2026-12-28')
  })
})

describe('addDays and daysBetween', () => {
  it('cross months, years and clock changes without drifting', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2027-03-29', -2)).toBe('2027-03-27')
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2)
    expect(daysBetween('2026-12-28', '2026-12-21')).toBe(-7)
  })
})

describe('weekEndsAt', () => {
  it('is the instant the next Monday begins locally', () => {
    expect(weekEndsAt('2026-12-21', 'Europe/Madrid').toISOString()).toBe('2026-12-27T23:00:00.000Z')
    expect(weekEndsAt('2026-12-21', 'America/New_York').toISOString()).toBe('2026-12-28T05:00:00.000Z')
  })
  it('follows clock changes inside the week', () => {
    // clocks go forward on Sunday 28 March 2027 in Madrid, and back on 31 October 2027
    expect(weekEndsAt('2027-03-22', 'Europe/Madrid').toISOString()).toBe('2027-03-28T22:00:00.000Z')
    expect(weekEndsAt('2027-10-25', 'Europe/Madrid').toISOString()).toBe('2027-10-31T23:00:00.000Z')
  })
})
