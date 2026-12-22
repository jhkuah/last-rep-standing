import { describe, expect, it } from 'vitest'
import { buildBoss, buildOwner, OWNER_PRIZE, rollColours } from '../../shared/art/look'
import { type LootPart, pickLoot, titleFor } from '../../shared/game/rewards'
import type { BossId, FightSetup } from '../../shared/game/types'

const setup = (bossId: BossId, seed: number): FightSetup =>
  ({ bossId, seed, weekStart: '2026-12-21', timeZone: 'UTC', weak: null, goal: null, health: 1000, setLimit: 20, facts: {} })
const KNOWN_FOR: Record<BossId, [string, string[]]> = {
  gymtimidator: ['arms', ['bells', 'bar']], winkle: ['hat', ['nightcap']], dodger: ['bottoms', ['split']], benchula: ['extra', ['cape']],
  ghost: ['bottoms', ['wisp']], plateaupus: ['hat', ['platypus']], snowman: ['shoes', ['furboots']], past: ['extra', ['watch']],
}
const IDS = Object.keys(KNOWN_FOR) as BossId[]
const GEAR = ['hat', 'top', 'bottoms', 'shoes', 'arms', 'extra']
const HELD = ['bells', 'bar', 'shaker', 'phone']

describe.each(IDS)('beating %s', (id) => {
  /** Wins against this boss, week after week, keeping everything. */
  const streak = (wins: number, first: number) => {
    const owned: LootPart[] = []
    for (let i = 0; i < wins; i++) owned.push(pickLoot(setup(id, first + i * 131), [...owned]))
    return owned
  }
  it('gives the part he is known for the first time, in his exact colours', () => {
    const loot = pickLoot(setup(id, 77), [])
    const [slot, parts] = KNOWN_FOR[id]
    expect(loot).toMatchObject({ slot, bossId: id, weekStart: '2026-12-21', colours: rollColours(77, id) })
    expect(parts).toContain(loot.part)
    expect(loot.part).toBe(buildBoss(id, 77).parts[loot.slot])
  })
  it('gives only gear he was wearing, and nothing invisible or grown', () => {
    for (let run = 0; run < 12; run++) for (const [i, loot] of streak(12, run * 9973).entries()) {
      const boss = buildBoss(id, run * 9973 + i * 131)
      expect(GEAR).toContain(loot.slot)
      expect(['none', 'fur']).not.toContain(loot.part)
      if (loot.slot === 'arms') expect(HELD).toContain(loot.part)
      expect(loot.part).toBe(boss.parts[loot.slot])
      expect(loot.print).toBe(loot.slot === 'top' ? boss.parts.print : null)
    }
  })
  it('gives something new as long as he wears something new', () => {
    for (let run = 0; run < 12; run++) {
      const all = streak(12, run * 7001)
      for (const [i, loot] of all.entries()) {
        if (!i || !all.slice(0, i).some(o => o.slot === loot.slot && o.part === loot.part)) continue
        const boss = buildBoss(id, run * 7001 + i * 131)
        const unseen = GEAR.filter((slot) => {
          const part = boss.parts[slot as 'hat']
          return !['none', 'fur'].includes(part) && (slot !== 'arms' || HELD.includes(part)) && !all.slice(0, i).some(o => o.slot === slot && o.part === part)
        })
        expect(unseen).toEqual([])
      }
    }
  })
  it('cannot be rolled again by asking twice', () => {
    const owned = streak(3, 5)
    expect(pickLoot(setup(id, 999), owned)).toEqual(pickLoot(setup(id, 999), owned))
  })
})

describe('later wins', () => {
  it('still give a part in new colours when everything is owned', () => {
    const parts = buildBoss('dodger', 4).parts
    const owned = GEAR.map(slot => ({ weekStart: '2026-01-05', bossId: 'dodger', slot, part: parts[slot as 'hat'], print: null, colours: rollColours(1, 'dodger') }) as LootPart)
    expect(pickLoot(setup('dodger', 4), owned).colours).toEqual(rollColours(4, 'dodger'))
  })
  it('do not always give the same slot', () => {
    const owned = [pickLoot(setup('past', 1), [])]
    expect(new Set(Array.from({ length: 40 }, (_, i) => pickLoot(setup('past', i * 31), owned).slot)).size).toBeGreaterThan(2)
  })
})

describe('beating the owner of a gym', () => {
  it.each([1, 2, 3, 4, 5, 6])('gives the one thing only he has: gym %i', (gym) => {
    const [slot, part] = OWNER_PRIZE[gym]!
    const loot = pickLoot(setup('dodger', 4), [], gym)
    expect(loot).toEqual({ weekStart: '2026-12-21', bossId: 'dodger', buddy: 0, slot, part, print: slot === 'top' ? 'plain' : null, colours: buildOwner(gym).colours })
  })
  it('does not use up the part the boss he fights like is known for', () => {
    expect(pickLoot(setup('dodger', 9), [pickLoot(setup('dodger', 4), [], 1)])).toMatchObject({ slot: 'bottoms', part: 'split' })
  })
})

describe('titleFor', () => {
  it.each([
    [0, 'Rookie', 'Regular', 1], [1, 'Regular', 'Spotter', 3], [2, 'Regular', 'Spotter', 3], [3, 'Spotter', 'Plate Loader', 6], [9, 'Plate Loader', 'Iron Veteran', 10],
    [16, 'Boss Breaker', 'Platform Hero', 26], [39, 'Platform Hero', 'Gym Legend', 40],
  ])('%i wins is %s, then %s at %i', (wins, title, next, at) => expect(titleFor(wins)).toEqual({ title, next: { title: next, wins: at } }))
  it.each([40, 100])('%i wins is the last title', wins => expect(titleFor(wins)).toEqual({ title: 'Gym Legend', next: null }))
})
