import { describe, expect, it } from 'vitest'
import { sharePictureText } from '../../app/lib/share-picture'
import type { PastFight } from '../../shared/game/view'

const WEIGHT = /\d\s*(kg|kilo|lb|pound)/i
const won: PastFight = {
  weekStart: '2026-12-21', bossId: 'dodger', name: 'The Leg Day Dodger', seed: 1, won: true, replayed: false, gym: 1, owner: null, clears: false,
  finisherTitle: 'Push day', finisher: { title: 'Bench Press (Barbell)', kg: 80, reps: 9, seconds: null },
}
const text = (fight: Partial<PastFight>, weights = false, unit: 'kg' | 'lb' = 'kg') => sharePictureText({ ...won, ...fight }, 'Spotter', { weights, unit })

describe('the words on the picture', () => {
  it('names the boss, week, title and finishing workout of a win', () => {
    expect(text({})).toEqual(['I beat The Leg Day Dodger', 'Week of 21 December 2026', 'Finished with Push day', 'Critical hit: Bench Press', 'Title: Spotter'])
  })
  it('shows weights only when they are turned on', () => {
    expect(text({}).join()).not.toMatch(WEIGHT)
    expect(text({}, true)).toContain('Critical hit: Bench Press 80 kg × 9')
    expect(text({}, true, 'lb').join()).toMatch(/176\.5 lb/)
  })
  it('hides weights that lifters write in names too', () => {
    for (const w of ['100kg', '100 KG', '62,5 kg', '62.5kgs', '225 lb', '225lbs', '225 pounds', '100 kilos', '5x100kg', '100-120 kg']) {
      const shown = text({ name: `The Ghost of ${w} Squat`, finisherTitle: `${w} day`, finisher: { title: `Squat ${w}`, kg: 100, reps: 5, seconds: null } })
      expect(shown.join(), w).not.toMatch(WEIGHT)
      expect(shown.join(), w).not.toMatch(/\d(?![\d ]*(December|,|$))/)
      expect(shown[0], w).toBe('I beat The Ghost of Squat')
      expect(shown, w).toContain('Finished with day')
    }
    // nothing is left of these names
    expect(text({ finisherTitle: '100 kg', finisher: { title: '100 kg', kg: 100, reps: 1, seconds: null } })).toEqual(['I beat The Leg Day Dodger', 'Week of 21 December 2026', 'Title: Spotter'])
    expect(text({ name: 'The Ghost of 100kg Squat' }, true)[0]).toBe('I beat The Ghost of 100kg Squat')
  })
  it('leaves out what is not known', () => {
    expect(text({ finisherTitle: null, finisher: null })).toEqual(['I beat The Leg Day Dodger', 'Week of 21 December 2026', 'Title: Spotter'])
  })
  it('speaks as the lifter about Past You', () => {
    expect(text({ bossId: 'past', name: 'Past You' })[0]).toBe('I beat Past Me')
    expect(text({ bossId: 'past', name: 'Past You', won: false })[0]).toBe('Past Me got away')
  })
  it('counts the gym buddies who fell too', () => {
    const withBuddies = (buddies: number, fight: Partial<PastFight> = {}) => sharePictureText({ ...won, ...fight }, 'Spotter', { weights: false, unit: 'kg', buddies })
    expect(withBuddies(2).slice(0, 3)).toEqual(['I beat The Leg Day Dodger', 'And 2 of his gym buddies', 'Week of 21 December 2026'])
    expect(withBuddies(1)[1]).toBe('And one of his gym buddies')
    expect(withBuddies(2, { bossId: 'past', name: 'Past You' })[1]).toBe('And 2 of my gym buddies')
    expect(withBuddies(2, { won: false })).toEqual(['The Leg Day Dodger got away', 'But I beat 2 of his gym buddies', 'Week of 21 December 2026', 'There is always another Monday.'])
    expect(withBuddies(0)).toEqual(text({}))
  })
  it('says when the win cleared a gym, and only then', () => {
    const cleared = text({ gym: 2, owner: 2, clears: true, name: 'Manager Marcel' })
    expect(cleared.slice(0, 3)).toEqual(['I beat Manager Marcel', 'Cleared the hotel gym', 'Week of 21 December 2026'])
    expect(text({ gym: 2, owner: 2, clears: true, name: 'Manager Marcel', won: false }).join()).not.toContain('leared')
  })
  it('names an owner who fights like Past You', () => {
    const owner = { bossId: 'past', name: 'Damp Dennis', owner: 1 } as const
    expect(text(owner)[0]).toBe('I beat Damp Dennis')
    expect(sharePictureText({ ...won, ...owner }, 'Spotter', { weights: false, unit: 'kg', buddies: 2 })[1]).toBe('And 2 of his gym buddies')
  })
  it('says when a week was replayed', () => expect(text({ replayed: true })[1]).toBe('Week of 21 December 2026, replayed'))
  it('is kind about an escape, without title or workout', () => {
    const lines = text({ won: false })
    expect(lines).toEqual(['The Leg Day Dodger got away', 'Week of 21 December 2026', 'There is always another Monday.'])
    expect(lines.join()).not.toMatch(/Spotter|Push day|fail|lost|skip/i)
  })
})
