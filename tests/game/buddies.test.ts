import { describe, expect, it } from 'vitest'
import { buildBuddy, EXCLUSIVE } from '../../shared/art/look'
import { GEAR_SLOTS, PARTS, SLOTS } from '../../shared/art/parts'
import { buddiesFor, buddyAt, buddyHealth, buddySeedFor, BUDDY_LINES, BUDDY_NAMES, CROWDS } from '../../shared/game/buddies'
import { type LootPart, partName, pickBuddyLoot, pickLoot } from '../../shared/game/rewards'
import { scoreWeek } from '../../shared/game/score'
import { BOSS_NAMES } from '../../shared/game/bosses'
import type { BossId, FightSetup, GameWorkout } from '../../shared/game/types'
import { at, ex, workout } from '../helpers'

// Usually 15 sets a day, so 17 count and a buddy has 225 health.
const setup: FightSetup = {
  bossId: 'dodger', weekStart: '2026-12-21', timeZone: 'Europe/Madrid', weak: { type: 'group', group: 'legs' }, goal: { type: 'sets', need: 9 },
  health: 1365, setLimit: 17, seed: 1, facts: {},
}
const SEED = 77
const row = (count: number) => ex('Row', 'back', count)
const squat = (count: number) => ex('Squat', 'legs', count)
/** Trained every day before and between, so no rest bonus gets in the way. */
const sunday = workout('2026-12-20T18:00', [row(1), squat(1)])
const day = (n: number, ...exercises: ReturnType<typeof row>[]) => workout(`2026-12-${20 + n}T10:00`, exercises)
const look = (workouts: GameWorkout[], now: string, { recovery = false, bossWon = false, over = {} as Partial<FightSetup> } = {}) => {
  const fight = { ...setup, ...over }
  const score = scoreWeek(fight, [sunday, ...workouts], { recovery, now: new Date(at(now)) })
  return buddiesFor(fight, score, { recovery, seed: SEED, bossWon })
}

describe('a buddy’s health', () => {
  it('is three quarters of a usual workout', () => expect(buddyHealth(setup, false)).toBe(225))
  it('is half in a Recovery week', () => expect(buddyHealth(setup, true)).toBe(113))
  it('is small for someone who never logged a workout', () => {
    expect(buddyHealth({ ...setup, bossId: 'gymtimidator', setLimit: 20, facts: { workouts: 0 } }, false)).toBe(180)
    expect(buddyHealth({ ...setup, bossId: 'gymtimidator', setLimit: 20, facts: { workouts: 1 } }, false)).toBe(270)
  })
})

describe('fighting buddies', () => {
  it('starts with one at full health', () => {
    const { beaten, latest, now } = look([], '2026-12-21T08:00')
    expect([beaten, latest]).toEqual([[], null])
    expect(now).toMatchObject({ ...buddyAt(SEED, 1), health: 225, healthLeft: 225, hint: '12 more sets beat him.' })
  })
  it('takes one normal workout', () => {
    const { beaten, latest } = look([day(1, row(12))], '2026-12-21T21:00')
    expect(beaten).toEqual([{ ...buddyAt(SEED, 1), day: '2026-12-21' }])
    expect(latest).toMatchObject(buddyAt(SEED, 1))
  })
  it('keeps the damage of a short workout for the next one', () => {
    const short = day(1, row(5))
    expect(look([short], '2026-12-22T08:00')).toMatchObject({ beaten: [], now: { number: 1, healthLeft: 125, hint: '7 more sets beat him.' } })
    expect(look([short, day(2, row(7))], '2026-12-22T21:00').beaten.map(b => b.day)).toEqual(['2026-12-22'])
  })
  it('counts full damage, although the boss’s armour halves it', () => {
    const { beaten } = look([day(1, squat(6))], '2026-12-21T21:00')
    expect(beaten).toHaveLength(1)
  })
  it('falls at most once a day, however much is logged', () => {
    const twice = [day(1, row(17)), workout('2026-12-21T19:00', [row(17), squat(17)])]
    expect(look(twice, '2026-12-21T22:00').beaten).toHaveLength(1)
  })
  it('sends another one the next day, at full health', () => {
    const { beaten, latest, now } = look([day(1, row(17)), day(2, row(2))], '2026-12-22T21:00')
    expect(beaten.map(b => b.number)).toEqual([1])
    expect(latest).toBeNull()
    expect(now).toMatchObject({ ...buddyAt(SEED, 2), healthLeft: 185 })
  })
  it('goes on after the boss fell, with other words', () => {
    const { now } = look([day(1, row(17))], '2026-12-22T08:00', { bossWon: true })
    expect(BUDDY_LINES.revenge).toContain(now!.line)
    expect(BUDDY_LINES.ready).toContain(look([day(1, row(17))], '2026-12-22T08:00').now!.line)
  })
  it('never counts a workout that starts in the future', () => {
    expect(look([day(3, row(17))], '2026-12-21T08:00')).toMatchObject({ beaten: [], now: { healthLeft: 225 } })
  })
})

describe('what a buddy’s hint promises', () => {
  it('speaks of a single set', () => expect(look([day(1, row(11))], '2026-12-21T21:00').now!.hint).toBe('1 more set beats him.'))
  it('has the next one wait when one fell today', () => {
    expect(look([day(1, row(17))], '2026-12-21T21:00').now).toMatchObject({ number: 2, healthLeft: 225, hint: 'He’s here for your next training day.' })
  })
  it('sends the last one home on Sunday', () => {
    expect(look([day(7, row(17))], '2026-12-27T21:00')).toMatchObject({ now: null, latest: { number: 1 } })
    expect(look([], '2026-12-28T06:00').now).toBeNull()
  })
  it('is right to the letter, on any day and after any workouts', () => {
    let followed = 0
    for (let i = 0; i < 200; i++) {
      const today = 1 + (i % 7)
      const before = Array.from({ length: today }, (_, d) => ((i >> d) & 1 ? [day(d + 1, row(1 + (i * 7 + d * 5) % 20))] : [])).flat()
      const { now, beaten } = look(before, `2026-12-${20 + today}T20:00`)
      const sets = Number(now?.hint.match(/^(\d+) more sets? beats? him\.$/)?.[1])
      if (!sets) continue
      const after = look([...before, workout(`2026-12-${20 + today}T21:00`, [row(sets)])], `2026-12-${20 + today}T23:00`)
      expect(after.beaten.length, JSON.stringify({ i, sets })).toBe(beaten.length + 1)
      if (sets > 1) expect(look([...before, workout(`2026-12-${20 + today}T21:00`, [row(sets - 2)])], `2026-12-${20 + today}T23:00`).beaten).toHaveLength(beaten.length)
      followed++
    }
    expect(followed).toBeGreaterThan(60)
  })
})

describe('who the buddies are', () => {
  it('stays the same for a lifter’s week and differs between weeks and lifters', () => {
    const seeds = [buddySeedFor('a', '2026-12-21'), buddySeedFor('a', '2026-12-28'), buddySeedFor('b', '2026-12-21')]
    expect(buddySeedFor('a', '2026-12-21')).toBe(seeds[0])
    expect(new Set(seeds).size).toBe(3)
  })
  it('gives each of a week’s seven another name and look', () => {
    for (const seed of [0, 5, 4_294_967_295]) {
      const week = [1, 2, 3, 4, 5, 6, 7].map(n => buddyAt(seed, n))
      expect(new Set(week.map(b => b.name)).size).toBe(7)
      expect(new Set(week.map(b => JSON.stringify(buildBuddy(b.seed)))).size).toBe(7)
    }
  })
  it('never wears what belongs to a boss', () => {
    for (let seed = 0; seed < 400; seed++) {
      const { parts } = buildBuddy(seed)
      for (const slot of SLOTS) {
        expect(EXCLUSIVE[slot] ?? [], `${slot} ${parts[slot]}`).not.toContain(parts[slot])
        expect(PARTS[slot]).toHaveProperty(parts[slot])
      }
    }
  })
  it('never wears the part a boss is known for', () => {
    const first = (Object.keys(BOSS_NAMES) as BossId[]).flatMap(bossId => Array.from({ length: 60 }, (_, seed) => pickLoot({ ...setup, bossId, seed }, [])))
    const prizes = new Set(first.map(l => `${l.slot} ${l.part}`))
    expect(prizes).toContain('bottoms split')
    expect(prizes).toContain('extra cape')
    for (let seed = 0; seed < 400; seed++) for (const slot of GEAR_SLOTS) expect(prizes).not.toContain(`${slot} ${buildBuddy(seed).parts[slot]}`)
  })
  it('has enough names and lines, all different and kind', () => {
    const lines = Object.values(BUDDY_LINES).flat()
    expect(BUDDY_NAMES.length).toBeGreaterThanOrEqual(30)
    expect(lines.length).toBeGreaterThanOrEqual(20)
    const names = CROWDS.flat()
    expect(CROWDS[0]).toBe(BUDDY_NAMES)
    for (const list of [names, lines]) expect(new Set(list).size).toBe(list.length)
    for (const text of [...names, ...lines]) {
      expect(text).not.toMatch(/skip|lazy|weak|fat|skinny|\bbig\b|small|ugly|stupid|loser|fail|shame|[{}]/i)
      expect(text.length, text).toBeLessThanOrEqual(80)
    }
    for (const name of names) expect(name.length, name).toBeLessThanOrEqual(24)
  })
})

describe('the crowd of another gym', () => {
  it('has names of its own, and never the same man twice in a week', () => {
    expect(CROWDS).toHaveLength(7)
    CROWDS.forEach((names, gym) => {
      expect(names.length).toBeGreaterThanOrEqual(10)
      for (const seed of [0, 5, 4_294_967_295]) {
        // the eighth makes the dare
        const week = [1, 2, 3, 4, 5, 6, 7, 8].map(n => buddyAt(seed, n, gym))
        expect(new Set(week.map(b => b.name)).size).toBe(8)
        for (const b of week) expect(names).toContain(b.name)
        for (const b of week) expect(b.gym).toBe(gym)
      }
    })
  })
  it('fights by the same rules, in its own clothes', () => {
    const score = scoreWeek(setup, [sunday, day(1, row(12))], { recovery: false, now: new Date(at('2026-12-21T21:00')) })
    const { beaten } = buddiesFor(setup, score, { recovery: false, seed: SEED, bossWon: false, gym: 2 })
    expect(beaten).toEqual([{ ...buddyAt(SEED, 1, 2), day: '2026-12-21' }])
    const part = pickBuddyLoot(setup, beaten[0]!, [])
    const figure = buildBuddy(beaten[0]!.seed, 2)
    expect(part).toMatchObject({ part: figure.parts[part.slot], colours: figure.colours })
  })
})

describe('what a buddy leaves', () => {
  const give = (number: number, owned: LootPart[] = []) => pickBuddyLoot(setup, { ...buddyAt(SEED, number) }, owned)
  it('is something he wears, in his colours', () => {
    for (let n = 1; n <= 7; n++) {
      const figure = buildBuddy(buddyAt(SEED, n).seed)
      const part = give(n)
      expect(part).toMatchObject({ weekStart: '2026-12-21', bossId: 'dodger', buddy: n, part: figure.parts[part.slot], colours: figure.colours })
      expect(GEAR_SLOTS).toContain(part.slot)
      expect(partName(part.slot, part.part)).not.toMatch(/none|fur/)
      expect(give(n)).toEqual(part)
    }
  })
  it('is something new while he has it', () => {
    const first = give(1)
    expect(give(1, [first])).not.toMatchObject({ slot: first.slot, part: first.part })
  })
  it('does not use up the part a boss is known for', () => {
    expect(pickLoot(setup, [give(1), give(2)])).toMatchObject({ slot: 'bottoms', part: 'split', buddy: 0 })
  })
})
