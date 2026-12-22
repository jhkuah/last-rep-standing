import { describe, expect, it } from 'vitest'
import { buildBoss, type Colours, type Figure, rollColours, type Slot } from '../../shared/art/look'
import { GLASSES, PARTS } from '../../shared/art/parts'
import { drawLayers, renderFigure, SIZE } from '../../shared/art/render'
import type { BossId } from '../../shared/game/types'

const SEEDS = Array.from({ length: 300 }, (_, i) => i * 977 + 5)
/** What the joke needs, from the design's table of bosses. */
const SIGNATURE: Record<BossId, Partial<Record<Slot, string[]>>> = {
  gymtimidator: { build: ['jacked', 'tank'], arms: ['bells', 'bar'], eyes: ['angry', 'shades'], hat: ['headband', 'backcap'] },
  winkle: { hat: ['nightcap'], beard: ['long'], eyes: ['sleepy'], bottoms: ['pyjama'], shoes: ['slides'] },
  dodger: { build: ['topheavy'], arms: ['flex'], bottoms: ['split'] },
  benchula: { extra: ['cape'], mouth: ['fangs'], hair: ['peak'] },
  ghost: { bottoms: ['wisp'] },
  plateaupus: { hat: ['platypus'], extra: ['tail'] },
  snowman: { top: ['fur'], beard: ['full'], shoes: ['furboots'] },
  past: { build: ['average'], top: ['tee'], print: ['gym'], extra: ['watch'] },
}
const EXCLUSIVE: [Slot, string, BossId][] = [
  ['build', 'topheavy', 'dodger'], ['mouth', 'fangs', 'benchula'], ['hair', 'peak', 'benchula'], ['extra', 'cape', 'benchula'], ['beard', 'long', 'winkle'],
  ['hat', 'nightcap', 'winkle'], ['bottoms', 'pyjama', 'winkle'], ['bottoms', 'wisp', 'ghost'], ['hat', 'platypus', 'plateaupus'], ['extra', 'tail', 'plateaupus'],
  ['top', 'fur', 'snowman'], ['shoes', 'furboots', 'snowman'], ['extra', 'watch', 'past'],
]
const IDS = Object.keys(SIGNATURE) as BossId[]
const touchesEdge = (px: Uint8ClampedArray) =>
  Array.from({ length: SIZE }, (_, k) => [k, (SIZE - 1) * SIZE + k, k * SIZE, k * SIZE + SIZE - 1]).flat().some(i => px[i * 4 + 3]! > 0)

describe.each(IDS)('%s', (id) => {
  const figures = SEEDS.map(seed => buildBoss(id, seed))
  it('always wears what makes him recognisable', () => {
    for (const { parts } of figures) for (const [slot, allowed] of Object.entries(SIGNATURE[id])) expect(allowed).toContain(parts[slot as Slot])
  })
  it('never borrows another boss’s signature', () => {
    for (const { parts } of figures) for (const [slot, part, owner] of EXCLUSIVE) if (owner !== id) expect(parts[slot]).not.toBe(part)
  })
  it('fits the picture in both frames', () => {
    expect(figures.filter(f => touchesEdge(renderFigure(f, 'ready', 0)) || touchesEdge(renderFigure(f, 'ready', 1))).map(f => f.parts)).toEqual([])
  })
  it('looks the same for the same seed, and varies between seeds', () => {
    expect(renderFigure(buildBoss(id, 42), 'ready', 0)).toEqual(renderFigure(buildBoss(id, 42), 'ready', 0))
    expect(new Set(figures.slice(0, 20).map(f => renderFigure(f, 'ready', 0).join())).size).toBe(20)
  })
})

describe('colours', () => {
  const rgb = (h: string) => [1, 3, 5].map(i => Number.parseInt(h.slice(i, i + 2), 16)) as [number, number, number]
  const apart = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]!))
  const spread = (h: string) => Math.max(...rgb(h)) - Math.min(...rgb(h))
  const rolls: Colours[] = Array.from({ length: 1000 }, (_, i) => rollColours(i * 7919, IDS[i % 8]!))

  it('of clothes are bright and easy to tell apart, from skin, each other and the wall', () => {
    for (const c of rolls) {
      for (const v of Object.values(c)) expect(v).toMatch(/^#[0-9a-f]{6}$/)
      expect(Math.min(spread(c.top), spread(c.accent))).toBeGreaterThan(90)
      expect(Math.min(apart(c.top, c.skin), apart(c.accent, c.top), apart(c.bottoms, c.top), apart(c.top, '#d5dcde'))).toBeGreaterThan(80)
    }
  })
  it('of skin run from very light to very dark for every boss', () => {
    const light = (h: string) => rgb(h).reduce((a, b) => a + b, 0) / 3
    for (const id of IDS) {
      const tones = SEEDS.map(s => light(rollColours(s, id).skin))
      expect([Math.max(...tones) > 200, Math.min(...tones) < 60]).toEqual([true, true])
    }
  })
  it('give the Snowman white hair, always', () => {
    expect(new Set(SEEDS.map(s => rollColours(s, 'snowman').hair))).toEqual(new Set(['#e8f0f5']))
  })
})

describe('drawing', () => {
  const base = buildBoss('past', 1)
  const with_ = (parts: Partial<Figure['parts']>): Figure => ({ ...base, parts: { ...base.parts, ...parts } })

  it('keeps the eyes free of every hat, hair and face shape', () => {
    const covered: string[] = []
    // sunglasses are worn on the eyes, that is what they are for
    for (const hat of Object.keys(PARTS.hat).filter(h => h !== GLASSES)) for (const hair of Object.keys(PARTS.hair)) for (const head of Object.keys(PARTS.head)) for (const eyes of ['calm', 'wide', 'angry', 'sleepy']) {
      const layers = drawLayers(with_({ hat, hair, head, eyes }))
      const at = layers.findIndex(l => l.slot === 'eyes')
      const above = layers.slice(at + 1)
      const eyeRoles = [4, 5]
      if (layers[at]!.pixels.some((role, i) => eyeRoles.includes(role) && above.some(l => l.pixels[i]))) covered.push(`${hat} ${hair} ${head} ${eyes}`)
    }
    expect(covered).toEqual([])
  })
  it('gives a ghost tail no legs and no shoes', () => {
    const ghost = buildBoss('ghost', 9)
    const draw = (shoes: string) => renderFigure({ ...ghost, parts: { ...ghost.parts, shoes } }, 'ready', 0)
    expect(draw('hightops')).toEqual(draw('slides'))
  })
  it('makes the Ghost see-through, and nobody else', () => {
    const alphas = (id: BossId) => new Set(renderFigure(buildBoss(id, 9), 'ready', 0).filter((_, i) => i % 4 === 3))
    expect(alphas('past')).toEqual(new Set([0, 255]))
    expect([...alphas('ghost')].every(a => a < 255)).toBe(true)
  })
  it('changes with every pose', () => {
    const poses = [renderFigure(base, 'ready', 0), renderFigure(base, 'ready', 1), renderFigure(base, 'hit', 0), renderFigure(base, 'defeated', 0)]
    expect(new Set(poses.map(p => p.join())).size).toBe(4)
  })
})
