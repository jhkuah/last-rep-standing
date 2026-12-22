import { describe, expect, it } from 'vitest'
import { capital, clearedText, GYMS, OWNER_LINES, ownerLine, PRACTICE, placeAt, tourHint } from '../../shared/game/gyms'
import { MOMENTS } from '../../shared/game/lines'
import { titleFor } from '../../shared/game/rewards'

const OWNED = GYMS.flatMap((g, i) => (g.owner ? [i] : []))

describe('the seven gyms', () => {
  it('use the same counts as the titles', () => {
    expect(GYMS.map(g => g.wins)).toEqual([1, 3, 6, 10, 16, 26, 40])
    for (const { wins, title } of GYMS) {
      expect(titleFor(wins).title).toBe(title)
      expect(titleFor(wins - 1).title).not.toBe(title)
    }
  })
  it('have different names, and an owner each but for your own garage', () => {
    expect(new Set(GYMS.map(g => g.name)).size).toBe(7)
    expect(GYMS[0]).toMatchObject({ name: 'garage gym', owner: null })
    expect(OWNED).toEqual([1, 2, 3, 4, 5, 6])
    expect(new Set(GYMS.map(g => g.owner)).size).toBe(7)
  })
})

describe('placeAt', () => {
  it.each([
    [0, 0, null, true], [1, 1, null, false], [2, 1, 1, true], [3, 2, null, false], [5, 2, 2, true], [6, 3, null, false], [9, 3, 3, true],
    [15, 4, 4, true], [16, 5, null, false], [25, 5, 5, true], [26, 6, null, false], [39, 6, 6, true], [40, 6, null, false], [250, 6, null, false],
  ])('after %i wins it is gym %i with owner %s', (wins, gym, owner, clears) => expect(placeAt(wins)).toEqual({ gym, owner, clears }))
  it('puts every owner in the way of the win that clears his gym, once', () => {
    const met = Array.from({ length: 60 }, (_, wins) => ({ wins, ...placeAt(wins) })).filter(p => p.owner !== null)
    expect(met.map(p => [p.gym, p.wins + 1])).toEqual(OWNED.map(i => [i, GYMS[i]!.wins]))
  })
  it('leaves weeks from before someone connected out of it', () => expect(PRACTICE).toEqual({ gym: 0, owner: null, clears: false }))
})

describe('tourHint', () => {
  it.each([
    [0, 'Your first win clears the garage gym. Next stop: the basement gym.'],
    [1, '2 more wins clear the basement gym. The last one is against its owner.'],
    [2, 'Beat Damp Dennis and you’ve cleared the basement gym. Next stop: the hotel gym.'],
    [26, '14 more wins clear the arena. The last one is against its owner.'],
    [39, 'Beat The Champ and you’ve cleared every gym there is.'],
    [40, 'You’ve cleared every gym there is.'], [77, 'You’ve cleared every gym there is.'],
  ])('after %i wins', (wins, hint) => expect(tourHint(wins)).toBe(hint))
})

describe('what an owner says', () => {
  it.each(OWNED)('gym %i has 2 or more lines for each moment', gym => MOMENTS.forEach(m => expect(OWNER_LINES[gym]![m].length).toBeGreaterThanOrEqual(2)))
  it('is always his own, short and kind', () => {
    const all = OWNED.flatMap(gym => MOMENTS.flatMap(m => OWNER_LINES[gym]![m]))
    expect(new Set(all).size).toBe(all.length)
    for (const line of all) {
      expect(line.length, line).toBeLessThanOrEqual(90)
      expect(line).not.toMatch(/you (skipped|missed|failed)|lazy|loser|shame|\b(fat|skinny|weigh|diet|calorie|sick|ill)\b|[{}']/i)
    }
  })
  it('is the same for the same salt', () => {
    expect(ownerLine(1, 'ready', 5)).toBe(ownerLine(1, 'ready', 5))
    expect(new Set([0, 1, 2, 3].map(salt => ownerLine(1, 'ready', salt))).size).toBeGreaterThan(1)
  })
})

it('says which gym was cleared and where the road goes', () => {
  expect(clearedText(0)).toBe('Garage gym cleared. Next stop: the basement gym.')
  expect(clearedText(6)).toBe('Arena cleared. That was the last one.')
})

it('writes a name at the start of a sentence', () => expect([capital('garage gym'), capital('24-hour gym')]).toEqual(['Garage gym', '24-hour gym']))
