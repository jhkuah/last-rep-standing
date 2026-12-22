import { describe, expect, it } from 'vitest'
import { LINES, lineFor, MOMENTS, showWeight } from '../../shared/game/lines'
import type { BossId, FightSetup } from '../../shared/game/types'

const LONG = 'Single Arm Cable Crossover With A Very Long Custom Name (Machine)'
const FACTS: Record<BossId, FightSetup['facts']> = {
  gymtimidator: { workouts: 5 }, winkle: { workouts14: 2, usual14: 8 }, dodger: { daysSinceLegs: 23, legSets: 6, totalSets: 210 },
  benchula: { chestSets: 64, backSets: 20 }, ghost: { exercise: 'Deadlift (Barbell)', daysSince: 41, timesBefore: 9 },
  plateaupus: { exercise: 'Overhead Press (Barbell)', bestKg: 62.5, bestReps: 8, sessions: 7 }, snowman: { daysSinceCore: 112 }, past: { usualWorkouts: 4, usualSets: 18 },
}
const IDS = Object.keys(FACTS) as BossId[]
const setup = (bossId: BossId, facts = FACTS[bossId]): FightSetup =>
  ({ bossId, facts, weekStart: '2026-12-21', timeZone: 'UTC', weak: null, goal: null, health: 1000, setLimit: 20, seed: 7 })
const mapFacts = (id: BossId, change: (v: string | number | null, key: string) => string | number | null) =>
  Object.fromEntries(Object.entries(FACTS[id]).map(([k, v]) => [k, change(v, k)]))
const allLines = (s: FightSetup, unit: 'kg' | 'lb' = 'kg') => MOMENTS.flatMap(m => Array.from({ length: 50 }, (_, salt) => lineFor(s, m, salt, unit)))

it('never tells someone who just logged their first workout that they have none', () => {
  for (const moment of MOMENTS.filter(m => m !== 'ready')) for (let salt = 0; salt < 50; salt++) {
    const line = lineFor(setup('gymtimidator', { workouts: 0 }), moment, salt, 'kg')
    if (line.includes('0 workouts')) expect(line).toMatch(/before this week|You had/)
  }
})

describe.each(IDS)('%s', (id) => {
  it('has at least 12 lines, 2 for each moment', () => {
    expect(MOMENTS.reduce((n, m) => n + LINES[id][m].length, 0)).toBeGreaterThanOrEqual(12)
    for (const m of MOMENTS) expect(LINES[id][m].length).toBeGreaterThanOrEqual(2)
  })
  it('uses the lifter’s own numbers in at least half of them', () => {
    const lines = MOMENTS.flatMap(m => LINES[id][m])
    expect(lines.filter(l => l.includes('{')).length).toBeGreaterThanOrEqual(lines.length / 2)
  })
  it.each([
    ['facts known', FACTS[id]], ['facts unknown', mapFacts(id, () => null)],
    ['ones and zeros', mapFacts(id, v => (typeof v === 'number' ? 1 : v))], ['zeros', mapFacts(id, v => (typeof v === 'number' ? 0 : v))],
    ['huge numbers and a long name', mapFacts(id, v => (typeof v === 'number' ? 1234.5 : LONG))],
  ])('reads well with %s', (_, facts) => {
    for (const line of [...allLines(setup(id, facts)), ...allLines(setup(id, facts), 'lb')]) {
      expect(line).not.toMatch(/[{}]|undefined|null|NaN/)
      expect(line).not.toMatch(/you (skipped|missed|failed)/i)
      expect(line).not.toMatch(/\b1 (days|sets|workouts|sessions|times|reps)\b/)
      expect(line).not.toMatch(/\b(fat|skinny|weigh|diet|calorie|sick|ill)\b/i)
      expect(line.length).toBeGreaterThan(5)
      expect(line.length).toBeLessThanOrEqual(90)
    }
  })
})

describe('lineFor', () => {
  it('gives the same line for the same salt, and different ones for different salts', () => {
    expect(lineFor(setup('dodger'), 'ready', 3, 'kg')).toBe(lineFor(setup('dodger'), 'ready', 3, 'kg'))
    expect(new Set(allLines(setup('dodger'))).size).toBeGreaterThanOrEqual(12)
  })
  it('shows weights in the lifter’s unit', () => {
    expect(allLines(setup('plateaupus')).join(' ')).toContain('62.5 kg')
    const lb = allLines(setup('plateaupus'), 'lb').join(' ')
    expect(lb).toContain('138 lb')
    expect(lb).not.toContain('kg')
  })
})

describe('showWeight', () => {
  it.each([[80, 'lb', '176.5 lb'], [80, 'kg', '80 kg'], [62.5, 'kg', '62.5 kg'], [61.2349, 'kg', '61.2 kg'], [100, 'lb', '220.5 lb']] as const)('%s in %s is %s', (kg, unit, text) =>
    expect(showWeight(kg, unit)).toBe(text))
})
