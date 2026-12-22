import { describe, expect, it } from 'vitest'
import { GEAR_SLOTS, PARTS } from '../../shared/art/parts'
import { createFight } from '../../shared/game/bosses'
import { addDays, weekStartOf } from '../../shared/game/calendar'
import { OWNER_LINES } from '../../shared/game/gyms'
import { DEMO_ZONE, demoReplays, demoSession, demoWorkouts } from '../../shared/game/demo'
import { LINES } from '../../shared/game/lines'
import { partName } from '../../shared/game/rewards'
import { scoreWeek } from '../../shared/game/score'
import type { FightSetup, GameWorkout } from '../../shared/game/types'
import { critText, goalLabel, toFightView, toPastFight } from '../../shared/game/view'
import { at, ex, workout } from '../helpers'

const legs: FightSetup = {
  bossId: 'dodger', weekStart: '2026-12-21', timeZone: 'Europe/Madrid', weak: { type: 'group', group: 'legs' }, goal: { type: 'sets', need: 13 },
  health: 1410, setLimit: 20, seed: 1, facts: { daysSinceLegs: 19, legSets: 4, totalSets: 210 },
}
const bench = (count: number, reps = 8) => ex('Bench Press', 'chest', count, { kg: 80, reps })
const squat = (count: number) => ex('Squat', 'legs', count)
const row = (count: number) => ex('Row', 'back', count)
const before = [workout('2026-12-17T18:00', [squat(3), row(3)]), workout('2026-12-19T18:00', [bench(3), row(3)])]
const tue = workout('2026-12-22T18:00', [bench(13), squat(5)])
const thu = workout('2026-12-24T18:00', [row(17), bench(1, 9)])
const sat = workout('2026-12-26T11:00', [squat(8), row(9)])
const view = (workouts: GameWorkout[], now: string, over: Partial<FightSetup> = {}, opts: Partial<Parameters<typeof toFightView>[2]> = {}) =>
  toFightView({ ...legs, ...over }, [...before, ...workouts], { recovery: false, now: new Date(at(now)), unit: 'kg', swapped: false, wonAt: null, recoveryFrom: null, wins: 0, ...opts })

describe('days left', () => {
  it('includes today', () => {
    expect(view([tue], '2026-12-24T21:00').daysLeft).toBe(4)
    expect(view([tue], '2026-12-21T06:00').daysLeft).toBe(7)
    expect(view([tue], '2026-12-27T21:00').daysLeft).toBe(1)
    expect(view([tue], '2026-12-28T06:00').daysLeft).toBe(0)
  })
})

describe('hint', () => {
  it('says exactly what is left in the design’s example', () => {
    expect(view([tue, thu], '2026-12-24T21:00').hint).toBe('To win: 8 leg sets and 9 other sets. One workout can do it.')
  })
  it('leaves out the last sentence when one day cannot do it', () => {
    expect(view([tue], '2026-12-22T21:00').hint).toBe('To win: 8 leg sets and 31 other sets.')
  })
  it('works out the last day exactly, where leg sets push other sets out of the daily limit', () => {
    const sunday = (sets: number) => view([tue, thu, workout('2026-12-27T10:00', [row(sets)])], '2026-12-27T12:00').hint
    expect(view([tue, thu], '2026-12-27T12:00').hint).toBe('To win: 8 leg sets and 9 other sets. One workout can do it.')
    expect(sunday(10)).toBe('To win: 8 leg sets. One workout can do it.')
    expect(sunday(16)).toBe('To win: 8 leg sets. One workout can do it.')
  })
  it('does not promise what the days left cannot give', () => {
    expect(view([tue], '2026-12-27T12:00').hint).toBe('He will probably get away this week. That costs you nothing.')
    expect(view([tue], '2026-12-26T12:00').hint).toBe('To win: 8 leg sets and 31 other sets.')
    expect(view([tue], '2026-12-26T12:00', { health: 1800 }).hint).toBe('To win: 26 leg sets and 14 other sets.')
    expect(view([tue], '2026-12-26T12:00', { health: 2200 }).hint).toBe('He will probably get away this week. That costs you nothing.')
    expect(view([tue], '2026-12-27T12:00', { bossId: 'past', weak: null, goal: { type: 'workouts', need: 3 }, health: 400 }).hint).toContain('get away')
  })
  it('stops asking for leg sets once armour is broken', () => {
    const fri = workout('2026-12-25T18:00', [squat(8)])
    expect(view([tue, thu, fri], '2026-12-25T21:00').hint).toBe('To win: 9 more sets. One workout can do it.')
  })
  it('speaks of a single set', () => {
    expect(view([tue, thu], '2026-12-24T21:00', { goal: { type: 'sets', need: 6 }, health: 980 }).hint).toBe('To win: 1 leg set and 1 other set. One workout can do it.')
    expect(view([tue, thu], '2026-12-24T21:00', { goal: { type: 'sets', need: 6 }, health: 960 }).hint).toBe('To win: 1 leg set. One workout can do it.')
  })
  it('names the exercise, the workouts or the lighter sets a boss asks for', () => {
    const weak = { type: 'exercise', templateId: 'deadlift', title: 'Deadlift (Barbell)' } as const
    expect(view([tue], '2026-12-22T21:00', { bossId: 'ghost', weak, goal: { type: 'sets', need: 3 }, health: 520 }).hint).toBe('To win: 3 sets of Deadlift and 1 other set. One workout can do it.')
    expect(view([tue], '2026-12-22T21:00', { bossId: 'plateaupus', weak, goal: { type: 'lighterSets', need: 3, minReps: 11, belowKg: 80 }, health: 500 }).hint)
      .toBe('To win: 3 sets of Deadlift under 80 kg, 11 reps or more. One workout can do it.')
    expect(view([tue], '2026-12-22T21:00', { bossId: 'plateaupus', weak, goal: { type: 'lighterSets', need: 3, minReps: 11, belowKg: 80 }, health: 500 }, { unit: 'lb' }).hint).toContain('under 176.5 lb')
    expect(view([tue], '2026-12-22T21:00', { bossId: 'past', weak: null, goal: { type: 'workouts', need: 3 }, health: 1000 }).hint).toBe('To win: 2 more workouts with 31 sets between them.')
    const past = (need: number, health: number) => view([tue], '2026-12-22T21:00', { bossId: 'past', weak: null, goal: { type: 'workouts', need }, health }).hint
    expect(past(2, 380)).toBe('To win: 1 more workout.')
    expect(past(2, 400)).toBe('To win: 1 more workout.')
    expect(past(2, 560)).toBe('To win: 1 more workout with 9 sets.')
    expect(past(2, 1000)).toBe('To win: 2 more workouts with 31 sets between them.')
  })
  it('counts one workout a day, so today is used up once trained', () => {
    const past = (need: number) => view([tue, sat], '2026-12-26T14:00', { bossId: 'past', weak: null, goal: { type: 'workouts', need }, health: 600 }).hint
    expect(past(3)).toBe('To win: 1 more workout.')
    expect(past(4)).toContain('get away')
  })
  it('asks only for sets in a recovery week', () => {
    expect(view([tue], '2026-12-22T21:00', {}, { recovery: true }).hint).toBe('To win: 12 more sets. One workout can do it.')
  })
})

describe('hint, followed to the letter', () => {
  // Any mix of sets logged so far, on any day: doing exactly what the hint says must win.
  const cases = Array.from({ length: 300 }, (_, i) => ({
    today: i % 7, need: 4 + (i * 7) % 13, health: 600 + (i * 137) % 1900, weak: Math.floor(i / 7) % 9, other: (i * 11) % 19, trainsToday: i % 3 === 0,
  }))
  const play = (c: typeof cases[number]) => {
    const setup: FightSetup = { ...legs, goal: { type: 'sets', need: c.need }, health: c.health }
    const dayOf = (offset: number) => addDays(legs.weekStart, offset)
    const session = (offset: number, weak: number, other: number, hour: string) => workout(`${dayOf(offset)}T${hour}`, [...(weak ? [squat(weak)] : []), ...(other ? [row(other)] : [])])
    const logged = c.trainsToday || c.today > 0 ? [session(c.trainsToday ? c.today : 0, c.weak, c.other + 1, '08:00')] : []
    const options = { recovery: false, unit: 'kg', swapped: false, wonAt: null, recoveryFrom: null, wins: 0 } as const
    const { hint } = toFightView(setup, [...before, ...logged], { ...options, now: new Date(at(`${dayOf(c.today)}T12:00`)) })
    const follow = (weak: number, other: number) => {
      const extra: GameWorkout[] = []
      for (let d = c.today; d < 7; d++) {
        let room = legs.setLimit - (c.trainsToday && d === c.today && d < 6 ? Math.min(legs.setLimit, c.weak + c.other + 1) : 0)
        const w = Math.min(room, weak); room -= w
        const o = Math.min(room, other)
        weak -= w; other -= o
        if (w || o) extra.push(session(d, w, o, '18:00'))
      }
      const score = scoreWeek(setup, [...before, ...logged, ...extra], { recovery: false, now: new Date(at('2026-12-28T00:00')) })
      return { won: score.won, sets: extra.length }
    }
    return { hint, follow }
  }
  it('always wins', () => {
    let followed = 0
    for (const c of cases) {
      const { hint, follow } = play(c)
      const m = hint.match(/^To win: (?:(\d+) leg sets?)?(?: and )?(?:(\d+) (?:other|more) sets?)?\./)
      if (!m) { expect(hint).toMatch(/get away/); continue }
      const result = follow(Number(m[1] ?? 0), Number(m[2] ?? 0))
      expect(result.won, `${hint} ${JSON.stringify(c)}`).toBe(true)
      if (hint.endsWith('One workout can do it.')) expect(Number(m[1] ?? 0) + Number(m[2] ?? 0)).toBeLessThanOrEqual(legs.setLimit)
      followed++
    }
    expect(followed).toBeGreaterThan(200)
  })
})

describe('winning', () => {
  it('ends the fight', () => {
    expect(view([tue, thu, sat], '2026-12-26T14:00')).toMatchObject({ won: true, hint: 'Beaten. The next boss is on his way.', canSwap: false })
  })
  it('lasts, even when the winning workout is deleted later', () => {
    const v = view([tue, thu], '2026-12-26T14:00', {}, { wonAt: new Date(at('2026-12-26T12:00')) })
    expect(v.score.won).toBe(false)
    expect(v).toMatchObject({ won: true, hint: 'Beaten. The next boss is on his way.', canSwap: false })
    expect(LINES.dodger.defeated.map(l => l.slice(0, 5))).toContain(v.line.replace(/^\d+ leg sets?/, '{legSets').slice(0, 5))
  })
})

describe('what the boss says', () => {
  const said = (v: { line: string }) => v.line
  it('follows the fight', () => {
    const moments = [view([], '2026-12-21T12:00'), view([tue], '2026-12-22T21:00'), view([tue, thu, workout('2026-12-25T18:00', [squat(8)])], '2026-12-25T21:00'), view([tue, thu, sat], '2026-12-26T14:00'), view([tue], '2026-12-28T06:00')]
    expect(new Set(moments.map(said)).size).toBe(5)
    expect(moments.map(m => m.score.damage > 0)).toEqual([false, true, true, true, true])
  })
  it('stays put until something happens', () => {
    expect(said(view([tue], '2026-12-22T21:00'))).toBe(said(view([tue], '2026-12-22T23:00')))
  })
})

describe('swapping', () => {
  it('is offered once, and not for the two bosses without a weakness', () => {
    expect(view([tue], '2026-12-22T21:00').canSwap).toBe(true)
    expect(view([tue], '2026-12-22T21:00', {}, { swapped: true }).canSwap).toBe(false)
    expect(view([tue], '2026-12-28T06:00').canSwap).toBe(false)
    expect(view([tue], '2026-12-22T21:00', { bossId: 'past', weak: null, goal: null }).canSwap).toBe(false)
    expect(view([tue], '2026-12-22T21:00', { bossId: 'gymtimidator', weak: null, goal: null }).canSwap).toBe(false)
  })
})

describe('the place of a fight', () => {
  const placed = (wins: number, over: Partial<FightSetup> = {}, opts = {}) => view([], '2026-12-21T08:00', over, { wins, ...opts })
  it('is the gym that many wins lead to', () => {
    expect(placed(0)).toMatchObject({ gym: 0, owner: null, clears: true, name: 'The Leg Day Dodger' })
    expect(placed(4)).toMatchObject({ gym: 2, owner: null, clears: false, name: 'The Leg Day Dodger' })
  })
  it('has the owner in the way of the win that clears it, as strong as any boss', () => {
    const owner = placed(5)
    const { score, hint, daysLeft, canSwap } = placed(4)
    expect(owner).toMatchObject({ gym: 2, owner: 2, clears: true, name: 'Manager Marcel', score, hint, daysLeft, canSwap })
    expect(OWNER_LINES[2]!.ready).toContain(owner.line)
    expect(LINES.dodger.ready).not.toContain(owner.line)
  })
  it('gives him words for every moment', () => {
    const said = (workouts: GameWorkout[], now: string, opts = {}) => view(workouts, now, {}, { wins: 5, ...opts }).line
    expect(OWNER_LINES[2]!.hit).toContain(said([tue], '2026-12-22T21:00'))
    expect(OWNER_LINES[2]!.escaped).toContain(said([tue], '2026-12-28T06:00'))
    expect(OWNER_LINES[2]!.defeated).toContain(said([tue], '2026-12-22T21:00', { wonAt: new Date(at('2026-12-22T21:00')) }))
  })
  it('stays with a fight that is over, and replayed weeks are only practice', () => {
    const score = scoreWeek(legs, [...before, tue], { recovery: false, now: new Date(at('2026-12-28T00:00')) })
    expect(toPastFight(legs, score, { won: true, replayed: false, wins: 2 })).toMatchObject({ gym: 1, owner: 1, clears: true, name: 'Damp Dennis', bossId: 'dodger' })
    expect(toPastFight(legs, score, { won: true, replayed: true, wins: 2 })).toMatchObject({ gym: 0, owner: null, clears: false, name: 'The Leg Day Dodger' })
  })
})

describe('toPastFight', () => {
  it('names the winning workout and its best moment', () => {
    const heavy = workout('2026-12-26T11:00', [squat(8), row(9), bench(1, 10)])
    const all = [...before, tue, thu, heavy]
    const score = scoreWeek(legs, all, { recovery: false, now: new Date(at('2026-12-28T00:00')) })
    expect(toPastFight(legs, score, { won: true, replayed: false, wins: 0 })).toEqual({
      weekStart: '2026-12-21', bossId: 'dodger', name: 'The Leg Day Dodger', seed: 1, won: true, replayed: false, gym: 0, owner: null, clears: true,
      finisherTitle: heavy.title, finisher: { title: 'Bench Press', kg: 80, reps: 10, seconds: null },
    })
  })
  it('has no winning workout after an escape', () => {
    const late = scoreWeek(legs, [...before, tue, thu, sat], { recovery: false, now: new Date(at('2026-12-28T00:00')) })
    expect(toPastFight(legs, late, { won: false, replayed: false, wins: 4 })).toMatchObject({ won: false, finisherTitle: null, finisher: null })
    const score = scoreWeek(legs, [...before, tue], { recovery: false, now: new Date(at('2026-12-28T00:00')) })
    expect(toPastFight(legs, score, { won: false, replayed: true, wins: 4 })).toMatchObject({ won: false, replayed: true, finisherTitle: null, finisher: null })
  })
})

describe('demo', () => {
  // every weekday, so the demo works whenever a judge opens it
  it.each([0, 1, 2, 3, 4, 5, 6])('meets the Dodger on weekday %i, who falls only with leg day', (offset) => {
    const now = new Date(`${addDays('2027-01-11', offset)}T15:00:00Z`)
    const history = demoWorkouts(now)
    const weekStart = weekStartOf(now.toISOString().slice(0, 10))
    const setup = createFight({ workouts: history, weekStart, timeZone: DEMO_ZONE, excluded: [], previousBossId: null, skip: [], seedKey: 'demo' })
    expect(setup).toMatchObject({ bossId: 'dodger', facts: { daysSinceLegs: 19 } })
    const play = (kinds: ('legs' | 'push')[]) => scoreWeek(setup, [...history, ...kinds.map((k, i) => demoSession(k, new Date(`${addDays(weekStart, i)}T18:00:00Z`)))],
      { recovery: false, now: new Date(`${addDays(weekStart, 6)}T23:00:00Z`) })
    expect(play([]).damage).toBe(0)
    expect(play(['push', 'push', 'push', 'push']).won).toBe(false)
    expect(play(['push', 'legs', 'push']).won).toBe(true)
    expect(play(['legs']).goal!.broken).toBe(true)
  })
  it('shows four finished weeks, not all won and not all lost', () => {
    const replays = demoReplays(new Date('2027-01-13T15:00:00Z'))
    expect(replays.map(r => r.weekStart)).toEqual(['2027-01-04', '2026-12-28', '2026-12-21', '2026-12-14'])
    expect(new Set(replays.map(r => r.won)).size).toBe(2)
    expect(replays.every(r => r.replayed)).toBe(true)
  })
})

describe('partName', () => {
  it('has a plain name for everything that can be won', () => {
    for (const slot of GEAR_SLOTS) for (const part of Object.keys(PARTS[slot]).filter(p => !['none', 'fur', 'flex', 'hang', 'hips'].includes(p))) {
      expect(partName(slot, part)).toMatch(/^[a-z][a-z -]+$/)
    }
    expect(partName('bottoms', 'split')).toBe('tiny shorts')
  })
})

describe('critText', () => {
  it.each([
    [{ title: 'Bench Press (Barbell)', kg: 80, reps: 9, seconds: null }, 'kg', 'Bench Press 80 kg × 9'], [{ title: 'Bench Press', kg: 80, reps: 9, seconds: null }, 'lb', 'Bench Press 176.5 lb × 9'],
    [{ title: 'Pull Up', kg: null, reps: 12, seconds: null }, 'kg', 'Pull Up 12 reps'], [{ title: 'Pull Up', kg: 0, reps: 1, seconds: null }, 'kg', 'Pull Up 1 rep'],
    [{ title: 'Plank', kg: null, reps: null, seconds: 95 }, 'kg', 'Plank 1:35'], [{ title: 'Plank', kg: 10, reps: null, seconds: 60 }, 'kg', 'Plank 10 kg × 1:00'],
  ] as const)('%o in %s', (crit, unit, text) => expect(critText(crit, unit)).toBe(text))
})

describe('goalLabel', () => {
  it('says what armour counts', () => {
    expect(goalLabel(legs)).toBe('leg sets')
    expect(goalLabel({ ...legs, goal: { type: 'workouts', need: 3 }, weak: null })).toBe('workouts')
    const weak = { type: 'exercise', templateId: 'x', title: 'Deadlift (Barbell)' } as const
    expect(goalLabel({ ...legs, weak, goal: { type: 'sets', need: 3 } })).toBe('sets of Deadlift')
    expect(goalLabel({ ...legs, weak, goal: { type: 'lighterSets', need: 3, minReps: 11, belowKg: 80 } })).toBe('lighter sets of Deadlift')
  })
})

describe('a boss who came early', () => {
  const next = { bossId: 'benchula' as const, weekStart: '2026-12-28', weak: { type: 'group' as const, group: 'back' as const }, goal: { type: 'sets' as const, need: 10 }, facts: { chestSets: 40, backSets: 12 }, arrived: tue.startedAt }
  it('says when his week starts, and never asks for more training', () => {
    expect(view([tue], '2026-12-22T21:00', next)).toMatchObject({ startsOn: '2026-12-28', won: false, canSwap: true, hint: 'He’s early. A workout before Monday gives you a head start, and rest costs nothing.' })
    expect(view([tue, thu], '2026-12-24T21:00', { ...next, health: 4000 })).toMatchObject({ startsOn: '2026-12-28', hint: 'That’s a head start. His week begins on Monday.' })
    expect(view([tue, thu], '2026-12-24T21:00', next)).toMatchObject({ startsOn: '2026-12-28', hint: 'That’s all he takes before Monday. Enjoy the rest.' })
  })
  it('counts the head start in what is left during his week', () => {
    const monday = (over: Partial<FightSetup>) => view([tue, thu], '2026-12-28T09:00', { ...next, ...over })
    expect(monday({})).toMatchObject({ startsOn: null, daysLeft: 7 })
    const sets = (hint: string) => Number(/and (\d+) other sets/.exec(hint)![1])
    expect(sets(monday({}).hint)).toBeLessThan(sets(monday({ arrived: undefined }).hint))
  })
})
