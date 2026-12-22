import { describe, expect, it } from 'vitest'
import { DARE_PRIZES, EXCLUSIVE, OWNER_PRIZE } from '../../shared/art/look'
import { GEAR_SLOTS, HELD, PARTS } from '../../shared/art/parts'
import { addDays, weekEndsAt } from '../../shared/game/calendar'
import { createDare, DARE, DARE_KINDS, DARE_LINES, type Dare, dareDone, type DareKind, dareView, fittingDares, swapDare } from '../../shared/game/dares'
import { demoWorkouts } from '../../shared/game/demo'
import { GYMS } from '../../shared/game/gyms'
import { type LootPart, partName } from '../../shared/game/rewards'
import type { FightSetup, GameExercise, GameWorkout, MuscleGroup } from '../../shared/game/types'
import { at, ex, workout } from '../helpers'

const MONDAY = '2026-12-21'
const setup: FightSetup = { bossId: 'gymtimidator', weekStart: MONDAY, timeZone: 'Europe/Madrid', weak: null, goal: null, health: 1000, setLimit: 20, seed: 1, facts: {} }
const on = (daysFromMonday: number, exercises: GameExercise[], hour = '18:00') => workout(`${addDays(MONDAY, daysFromMonday)}T${hour}`, exercises)
/** The same week, `weeks` times, up to this Monday. 0 is Monday. */
const weekly = (weeks: number, plan: Record<number, GameExercise[]>) =>
  Array.from({ length: weeks }, (_, i) => Object.entries(plan).map(([day, exercises]) => on(Number(day) - 7 * (i + 1), exercises))).flat()
const warm = (e: GameExercise, warmups = 2): GameExercise => ({ ...e, warmups })

const bench = (o = {}) => ex('Bench Press', 'chest', 4, { kg: 80, reps: 10, ...o })
const row = (o = {}) => ex('Row', 'back', 4, { kg: 60, reps: 10, ...o })
const squat = (o = {}) => ex('Squat', 'legs', 4, { kg: 100, reps: 10, ...o })
const press = (o = {}) => ex('Press', 'shoulders', 4, { kg: 40, reps: 10, ...o })
const curl = (o = {}) => ex('Curl', 'arms', 4, { kg: 15, reps: 10, ...o })
const crunch = (o = {}) => ex('Crunch', 'core', 4, { kg: 30, reps: 10, ...o })
/** Every muscle twice a week, with one lighter set, over a weekend off: only rest is left to dare. */
const light = (e: GameExercise): GameExercise => ({ ...e, sets: [...e.sets, { kg: 5, reps: 20, seconds: null }] })
const allRound = { 0: [bench(), row(), squat()].map(light), 2: [press(), curl(), crunch()].map(light), 4: [bench(), row(), squat(), press(), curl(), crunch()].map(light) }

const context = (workouts: GameWorkout[], over: Partial<Parameters<typeof createDare>[0]> = {}) => ({ workouts, setup, excluded: [] as MuscleGroup[], seedKey: 'someone', previous: null, ...over })
const kinds = (workouts: GameWorkout[], over = {}) => fittingDares(context(workouts, over)).map(d => d.kind)
const dare = (workouts: GameWorkout[], kind: DareKind, over = {}) => fittingDares(context(workouts, over)).find(d => d.kind === kind)
const placed = (task: object) => ({ gym: 0, prize: { slot: 'hat', part: 'shades' }, ...task }) as Dare
const done = (task: object, workouts: GameWorkout[], until = '2026-12-28T00:00') => dareDone(placed(task), workouts, { setup, until: new Date(at(until)) })

describe('rest', () => {
  it('is for those who rarely take two days off in a row', () => {
    const day = [bench(), row()].map(light)
    expect(kinds(weekly(8, { 0: day, 2: day, 4: day, 6: day }))).toContain('rest')
    expect(kinds(weekly(8, allRound))).toEqual([])
  })
  it('counts the weeks that had no such rest', () => {
    const packed = [0, 2, 4, 6].flatMap(d => [-7, -14].map(week => on(d + week, [crunch()].map(light))))
    expect(kinds([...weekly(8, allRound), ...packed])).toContain('rest')
    expect(kinds([...weekly(8, allRound), ...packed.filter(w => w.startedAt > at('2026-12-14T00:00'))])).not.toContain('rest')
  })
  it('is all that someone new gets', () => {
    expect(kinds([])).toEqual(['rest'])
    expect(kinds(weekly(2, { 0: [bench({ reps: 5 })], 1: [row({ reps: 5 })], 2: [squat({ reps: 5 })] }))).toEqual(['rest'])
  })
  it('needs two days in a row, and both have to be over', () => {
    const rest = { kind: 'rest' }
    expect(done(rest, [], '2026-12-22T23:59')).toBe(false)
    expect(done(rest, [], '2026-12-23T00:00')).toBe(true)
    const monday = on(0, [bench()])
    expect(done(rest, [monday], '2026-12-23T12:00')).toBe(false)
    expect(done(rest, [monday], '2026-12-24T00:00')).toBe(true)
    expect(done(rest, [monday, on(2, [bench()]), on(4, [bench()]), on(6, [bench()])])).toBe(false)
  })
  it('stays inside the week', () => {
    // Sunday off, and Monday of the next week
    expect(done({ kind: 'rest' }, [0, 1, 3, 5].map(d => on(d, [bench()])), '2026-12-30T00:00')).toBe(false)
  })
})

describe('an exercise not done for a while', () => {
  const old = [-60, -53, -46].map(d => on(d, [ex('Front Squat', 'legs', 3, { kg: 60 })]))
  const now = weekly(8, allRound)
  it('comes back when it was done 3 times or more, and not for 28 days', () => {
    expect(dare([...now, ...old], 'revisit')).toEqual({ kind: 'revisit', templateId: 'front-squat', title: 'Front Squat', daysSince: 46 })
    expect(dare([...now, ...old.slice(1)], 'revisit')).toBeUndefined()
    expect(dare([...now, ...old, on(-28, [ex('Front Squat', 'legs', 1)])], 'revisit')).toBeUndefined()
    expect(dare([...now, ...old, on(-29, [ex('Front Squat', 'legs', 1)])], 'revisit')).toMatchObject({ daysSince: 29 })
  })
  it('is never cardio, a muscle left out, or the boss’s weak spot', () => {
    const run = [-60, -53, -46].map(d => on(d, [ex('Running', 'other', 2, { kind: 'cardio', kg: null, reps: null, seconds: 600 })]))
    expect(dare([...now, ...run], 'revisit')).toBeUndefined()
    expect(dare([...now, ...old], 'revisit', { excluded: ['legs'] })).toBeUndefined()
    expect(dare([...now, ...old], 'revisit', { setup: { ...setup, weak: { type: 'group', group: 'legs' } } })).toBeUndefined()
    expect(dare([...now, ...old], 'revisit', { setup: { ...setup, weak: { type: 'exercise', templateId: 'front-squat', title: 'Front Squat' } } })).toBeUndefined()
  })
  it('is done with one set', () => {
    const task = { kind: 'revisit', templateId: 'front-squat', title: 'Front Squat', daysSince: 46 }
    expect(done(task, [on(1, [squat()])])).toBe(false)
    expect(done(task, [on(1, [squat(), ex('Front Squat', 'legs', 1)])])).toBe(true)
    expect(done(task, [on(-1, [ex('Front Squat', 'legs', 1)]), on(7, [ex('Front Squat', 'legs', 1)])])).toBe(false)
    expect(done(task, [on(1, [ex('Front Squat', 'legs', 0)])])).toBe(false)
  })
})

describe('warming up', () => {
  const heavy = weekly(8, { ...allRound, 2: [press({ reps: 5 }), curl(), crunch()].map(light) })
  it('is for those who lift heavy and never log it', () => {
    expect(kinds(heavy)).toContain('warmup')
    expect(kinds(weekly(8, allRound))).not.toContain('warmup')
    expect(kinds([...heavy, on(-6, [warm(bench({ reps: 5 })), curl()])])).not.toContain('warmup')
    expect(kinds([...heavy, on(-6, [warm(bench({ reps: 5 })), row({ reps: 5 })])])).toContain('warmup')
  })
  it('needs one workout with a warm-up set before each heavy lift', () => {
    const task = { kind: 'warmup' }
    expect(done(task, [on(0, [warm(bench({ reps: 5 })), row({ reps: 8 })])])).toBe(false)
    expect(done(task, [on(0, [warm(bench({ reps: 5 })), row({ reps: 9 })])])).toBe(true)
    expect(done(task, [on(0, [warm(bench({ reps: 5 }), 1), warm(row({ reps: 8 }), 1)])])).toBe(true)
    expect(done(task, [on(0, [warm(bench({ reps: 12 }))])])).toBe(false)
  })
})

describe('going lighter', () => {
  const steady = weekly(8, { ...allRound, 0: [bench({ reps: 8 }), row(), squat()].map((e, i) => (i ? light(e) : e)), 4: [row(), squat(), press(), curl(), crunch()].map(light) })
  it('is for an exercise that always gets the same weight', () => {
    expect(dare(steady, 'lighter')).toEqual({ kind: 'lighter', templateId: 'bench-press', title: 'Bench Press', belowKg: 80, minReps: 11 })
    expect(dare([...steady, on(-10, [bench({ kg: 70, reps: 11 })])], 'lighter')).toBeUndefined()
    expect(dare([...steady, on(-10, [bench({ kg: 70, reps: 10 })])], 'lighter')).toBeDefined()
  })
  it('leaves out long sets, muscles left out and the weak spot', () => {
    const long = weekly(8, { ...allRound, 0: [bench({ reps: 13 }), ...[row(), squat()].map(light)], 4: [row(), squat(), press(), curl(), crunch()].map(light) })
    expect(dare(long, 'lighter')).toBeUndefined()
    expect(dare(steady, 'lighter', { excluded: ['chest'] })).toBeUndefined()
    expect(dare(steady, 'lighter', { setup: { ...setup, weak: { type: 'group', group: 'chest' } } })).toBeUndefined()
    // that boss already asks for lighter sets
    expect(dare(steady, 'lighter', { setup: { ...setup, goal: { type: 'lighterSets', need: 3, minReps: 10, belowKg: 60 } } })).toBeUndefined()
  })
  it('is one set, lighter and longer', () => {
    const task = { kind: 'lighter', templateId: 'bench-press', title: 'Bench Press', belowKg: 80, minReps: 11 }
    expect(done(task, [on(0, [bench({ kg: 80, reps: 15 })])])).toBe(false)
    expect(done(task, [on(0, [bench({ kg: 60, reps: 10 })])])).toBe(false)
    expect(done(task, [on(0, [row({ kg: 60, reps: 11 })])])).toBe(false)
    expect(done(task, [on(0, [bench({ kg: 77.5, reps: 11 })])])).toBe(true)
  })
})

describe('the quiet muscle', () => {
  const noCore = weekly(8, { ...allRound, 2: [press(), curl()].map(light), 4: [bench(), row(), squat(), press(), curl()].map(light) })
  it('is the one with under half the sets of the others', () => {
    expect(dare(noCore, 'least')).toEqual({ kind: 'least', group: 'core' })
    expect(dare(weekly(8, allRound), 'least')).toBeUndefined()
  })
  it('is never one left out, nor the weak spot', () => {
    expect(dare(noCore, 'least', { excluded: ['core'] })).toBeUndefined()
    expect(dare(noCore, 'least', { setup: { ...setup, weak: { type: 'group', group: 'core' } } })).toBeUndefined()
  })
  it('takes 2 sets, in one workout or two', () => {
    const task = { kind: 'least', group: 'core' }
    const one = ex('Crunch', 'core', 1)
    expect(done(task, [on(0, [one, bench()])])).toBe(false)
    expect(done(task, [on(0, [one]), on(3, [one])])).toBe(true)
  })
})

describe('the dare of the week', () => {
  const demo = demoWorkouts(new Date('2026-12-21T12:00:00Z'))
  const demoSetup: FightSetup = { ...setup, weak: { type: 'group', group: 'legs' } }
  const create = (over = {}, gym = 0, owned: LootPart[] = []) => createDare(context(demo, { setup: demoSetup, ...over }), gym, owned)
  const people = Array.from({ length: 60 }, (_, i) => `lifter ${i}`)
  it('is one that fits, the same each time it is asked for, and not the same for everyone', () => {
    const fits = kinds(demo, { setup: demoSetup })
    expect(fits.length).toBeGreaterThanOrEqual(3)
    expect(create()).toEqual(create())
    expect(new Set(people.map(seedKey => create({ seedKey }).kind))).toEqual(new Set(fits))
  })
  it('is not of the same kind as last week, unless nothing else fits', () => {
    for (const seedKey of people) expect(create({ seedKey, previous: 'warmup' }).kind).not.toBe('warmup')
    expect(createDare(context([], { previous: 'rest' }), 0, []).kind).toBe('rest')
  })
  it('is rest when nothing fits', () => expect(createDare(context(weekly(8, allRound)), 0, []).kind).toBe('rest'))
  it('can be swapped for another kind with the same prize', () => {
    for (const seedKey of people) {
      const first = create({ seedKey })
      const second = swapDare(first, context(demo, { setup: demoSetup, seedKey }))!
      expect(second.kind).not.toBe(first.kind)
      expect(second).toMatchObject({ gym: first.gym, prize: first.prize })
    }
  })
  it('cannot be swapped when there is no other, but always for rest', () => {
    expect(swapDare(createDare(context([]), 0, []), context([]))).toBeNull()
    const heavy = context(weekly(8, { ...allRound, 2: [press({ reps: 5 }), curl(), crunch()].map(light) }))
    const only = createDare(heavy, 0, [])
    expect(only.kind).toBe('warmup')
    expect(swapDare(only, heavy)).toMatchObject({ kind: 'rest' })
  })
  it('uses nothing from this week, so it is the same whenever it is made', () => {
    expect(createDare(context([...demo, on(0, [warm(squat({ reps: 5 }))])], { setup: demoSetup }), 0, [])).toEqual(create())
  })
})

describe('what a dare gives', () => {
  const own = (prizes: readonly (readonly [string, string])[]) => prizes.map(([slot, part]) => ({ slot, part }) as LootPart)
  const prizes = (gym: number, owned: LootPart[]) => new Set(Array.from({ length: 40 }, (_, i) => {
    const { slot, part } = createDare(context([], { seedKey: `${i}` }), gym, owned).prize
    return `${slot} ${part}`
  }))
  const names = (list: readonly (readonly [string, string])[]) => new Set(list.map(p => p.join(' ')))
  it('is two things for each gym that nobody else wears, 14 in all', () => {
    expect(DARE_PRIZES).toHaveLength(GYMS.length)
    const all = DARE_PRIZES.flat()
    expect(names(all).size).toBe(14)
    for (const [slot, part] of all) {
      expect(GEAR_SLOTS).toContain(slot)
      expect(Object.keys(PARTS[slot])).toContain(part)
      expect(EXCLUSIVE[slot]).toContain(part)
      if (slot === 'arms') expect(HELD).toContain(part)
      expect(Object.values(OWNER_PRIZE).map(p => p.join())).not.toContain([slot, part].join())
      expect(partName(slot, part)).toMatch(/^[a-z][a-z -]+$/)
    }
  })
  it('comes from the gym you are in, then from gyms before it, then any of them again', () => {
    expect(prizes(2, [])).toEqual(names(DARE_PRIZES[2]!))
    expect(prizes(2, own([DARE_PRIZES[2]![0]!]))).toEqual(names([DARE_PRIZES[2]![1]!]))
    expect(prizes(2, own(DARE_PRIZES[2]!))).toEqual(names([...DARE_PRIZES[0]!, ...DARE_PRIZES[1]!]))
    const again = prizes(6, own(DARE_PRIZES.flat()))
    expect(again.size).toBeGreaterThan(5)
    // these are gold all over, so another one would look just the same
    for (const same of ['extra ring', 'extra goldbelt', 'arms cup']) expect(again).not.toContain(same)
  })
})

describe('how it is told', () => {
  const tasks: [object, string][] = [
    [{ kind: 'rest' }, 'Take two days off in a row this week. They count once both are over.'],
    [{ kind: 'revisit', templateId: 'x', title: 'Front Squat (Barbell)', daysSince: 46 }, 'Do one set of Front Squat. The last one was 6 weeks ago.'],
    [{ kind: 'warmup' }, 'In one workout, log a warm-up set before every lift of 8 reps or fewer.'],
    [{ kind: 'lighter', templateId: 'x', title: 'Bench Press', belowKg: 80, minReps: 11 }, 'Do one set of Bench Press lighter than your usual 80 kg, for 11 reps or more.'],
    [{ kind: 'least', group: 'core' }, 'Do 2 sets for your core. It had little work in the last 4 weeks.'],
  ]
  const shown = (task: object, over = {}) => dareView(placed(task), { seed: 77, unit: 'kg', done: false, canSwap: true, ...over })
  it.each(tasks)('%o', (task, text) => expect(shown(task).task).toBe(text))
  it('uses the lifter’s unit', () => expect(shown(tasks[3]![0], { unit: 'lb' }).task).toContain('176.5 lb'))
  it('comes from an eighth gym buddy, who wears what can be won', () => {
    const view = shown({ kind: 'rest' })
    expect(DARE).toBe(8)
    expect(view).toMatchObject({ gym: 0, prize: { slot: 'hat', part: 'shades' }, done: false, canSwap: true })
    expect(view.figure.parts.hat).toBe('shades')
    expect(view.name).not.toBe('')
    expect(DARE_LINES.rest).toContain(view.line)
  })
  it('ends with a word from him, and no swap', () => {
    const view = shown({ kind: 'rest' }, { done: true })
    expect(DARE_LINES.done).toContain(view.line)
    expect(view.canSwap).toBe(false)
  })
  it('is kind and never asks for more weight, sets or days', () => {
    const lines = Object.values(DARE_LINES).flat()
    expect(Object.keys(DARE_LINES)).toEqual([...DARE_KINDS, 'done'])
    expect(new Set(lines).size).toBe(lines.length)
    for (const list of Object.values(DARE_LINES)) expect(list.length).toBeGreaterThanOrEqual(2)
    for (const line of lines) {
      expect(line.length, line).toBeLessThanOrEqual(80)
      expect(line).not.toMatch(/you (skipped|missed|failed)|skip|lazy|weak|fat|skinny|\bbig\b|small|ugly|stupid|loser|fail|shame|heavier|more (sets|days|weight)|[{}']/i)
    }
  })
})

it('knows when the week it belongs to ended', () => {
  const sunday = on(6, [ex('Crunch', 'core', 2)], '23:30')
  const task = { kind: 'least', group: 'core' }
  expect(dareDone(placed(task), [sunday], { setup, until: new Date(weekEndsAt(MONDAY, setup.timeZone).getTime() + 3_600_000) })).toBe(true)
})
