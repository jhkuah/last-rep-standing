import { describe, expect, it } from 'vitest'
import { EXCLUSIVE, rollColours } from '../../shared/art/look'
import { GEAR_SLOTS, GLASSES, PARTS } from '../../shared/art/parts'
import { drawLayers, renderFigure, SIZE } from '../../shared/art/render'
import { dress, fighterFigure, LOOK_CHOICES, type LootPart, startingLook, validLook } from '../../shared/game/rewards'
import type { BossId } from '../../shared/game/types'

const look = startingLook(4243)
const loot = (slot: LootPart['slot'], part: string, bossId: BossId = 'benchula', seed = 9): LootPart =>
  ({ weekStart: '2026-12-21', bossId, buddy: 0, slot, part, print: slot === 'top' ? 'gym' : null, colours: rollColours(seed, bossId) })
const ALL_GEAR = GEAR_SLOTS.flatMap(slot => Object.keys(PARTS[slot]).filter(p => p !== 'none' && p !== 'fur').map(part => loot(slot, part)))

describe('starting fighter', () => {
  it('has an average look, plain clothes and human tones', () => {
    expect(look).toMatchObject({ build: 'average', head: 'square', hair: 'crew', beard: 'none' })
    expect(fighterFigure(look).parts).toMatchObject({ eyes: 'calm', mouth: 'smirk', top: 'tank', print: 'plain', bottoms: 'shorts', shoes: 'runners', arms: 'hang', hat: 'none', extra: 'none' })
    expect(LOOK_CHOICES.skin).toContain(look.skin)
    expect(LOOK_CHOICES.hairColour).toContain(look.hairColour)
  })
  it('differs between lifters and is accepted as a valid look', () => {
    const looks = Array.from({ length: 60 }, (_, i) => startingLook(i * 104729))
    expect(new Set(looks.map(l => l.skin)).size).toBeGreaterThan(4)
    for (const l of looks) expect(validLook(l)).toEqual(l)
  })
  it('keeps clothes that stand out from whichever skin tone is chosen', () => {
    const rgb = (h: string) => [1, 3, 5].map(i => Number.parseInt(h.slice(i, i + 2), 16))
    for (const skin of LOOK_CHOICES.skin) for (let seed = 0; seed < 40; seed++) {
      const { colours } = fighterFigure({ ...look, skin, outfitSeed: seed })
      expect(colours.skin).toBe(skin)
      expect(Math.hypot(...rgb(colours.top).map((v, i) => v - rgb(skin)[i]!))).toBeGreaterThan(80)
    }
  })
})

describe('dress', () => {
  const fighter = fighterFigure(look)
  it('leaves the fighter as he was with nothing to wear', () => expect(dress(fighter, [])).toEqual(fighter))
  it('changes only the slots that are worn, in the colours of the boss', () => {
    const cape = loot('extra', 'cape')
    const tee = loot('top', 'tee', 'past', 3)
    const worn = dress(fighter, [cape, tee])
    expect(worn.parts).toEqual({ ...fighter.parts, extra: 'cape', top: 'tee', print: 'gym' })
    expect(worn.gear).toEqual({ extra: cape.colours, top: tee.colours })
    expect(worn.colours).toEqual(fighter.colours)
    expect(fighter.gear).toEqual({})
  })
  it('draws won parts in their own colours, and nothing else', () => {
    const cape = (seed: number) => renderFigure(dress(fighter, [loot('extra', 'cape', 'benchula', seed)]), 'ready', 0)
    const [one, two] = [cape(1), cape(2)]
    expect(one).not.toEqual(two)
    const face = (px: Uint8ClampedArray) => px.slice(14 * SIZE * 4 + 26 * 4, 14 * SIZE * 4 + 38 * 4)
    expect(face(one)).toEqual(face(two))
  })
  it('keeps fur boots white on a dark-haired fighter', () => {
    const boots = loot('shoes', 'furboots', 'snowman')
    const feet = (hairColour: string) => renderFigure(dress(fighterFigure({ ...look, hairColour }), [boots]), 'ready', 0).slice(54 * SIZE * 4)
    expect(feet('#1d1a1e')).toEqual(feet('#c99a4b'))
  })
  it('makes only the tail see-through when the fighter wears the Ghost’s', () => {
    const alphas = new Set(renderFigure(dress(fighter, [loot('bottoms', 'wisp', 'ghost')]), 'ready', 0).filter((_, i) => i % 4 === 3))
    expect(alphas).toEqual(new Set([0, 232, 255]))
  })
  it.each(LOOK_CHOICES.build)('fits every piece of gear on a %s fighter', (build) => {
    const problems: string[] = []
    for (const gear of ALL_GEAR) {
      const figure = dress(fighterFigure({ ...look, build }), [gear])
      for (const frame of [0, 1] as const) {
        const px = renderFigure(figure, 'ready', frame)
        for (let k = 0; k < SIZE; k++) if ([k, (SIZE - 1) * SIZE + k, k * SIZE, k * SIZE + SIZE - 1].some(i => px[i * 4 + 3])) { problems.push(`${gear.part} touches the edge`); break }
      }
      const layers = drawLayers(figure)
      const eyes = layers.findIndex(l => l.slot === 'eyes')
      if (layers[eyes]!.pixels.some((role, i) => (role === 4 || role === 5) && layers.slice(eyes + 1).some(l => l.pixels[i])) !== (gear.part === GLASSES)) problems.push(`${gear.part} covers the eyes, or is glasses that do not`)
    }
    expect(problems).toEqual([])
  })
})

describe('validLook', () => {
  it('accepts every offered choice and drops unknown fields', () => {
    for (const [key, options] of Object.entries(LOOK_CHOICES)) for (const value of options) expect(validLook({ ...look, [key]: value, extra: 'cape' })).toEqual({ ...look, [key]: value })
    expect(Object.keys(LOOK_CHOICES)).toEqual(['build', 'head', 'hair', 'beard', 'skin', 'hairColour'])
  })
  it.each([
    ['a boss’s build', { build: 'topheavy' }], ['a boss’s hair', { hair: 'peak' }], ['a boss’s beard', { beard: 'long' }], ['green skin', { skin: '#00ff00' }],
    ['an unknown part', { head: 'triangle' }], ['an inherited name', { hair: 'constructor' }], ['a missing value', { build: undefined }], ['a wrong type', { hairColour: 5 }],
    ['a broken seed', { outfitSeed: 1.5 }], ['a huge seed', { outfitSeed: 2 ** 40 }], ['a negative seed', { outfitSeed: -1 }],
  ])('refuses %s', (_, change) => expect(validLook({ ...look, ...change })).toBeNull())
  it.each([null, undefined, 'crew', 7, []])('refuses %s', input => expect(validLook(input)).toBeNull())
  it('offers nothing that belongs to a boss', () => {
    for (const key of ['build', 'head', 'hair', 'beard'] as const) for (const part of LOOK_CHOICES[key]) expect(EXCLUSIVE[key] ?? []).not.toContain(part)
  })
})
