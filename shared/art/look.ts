import type { BossId } from '../game/types'
import { type GearSlot, PARTS, type Slot, SLOTS } from './parts'

export type { GearSlot, Slot } from './parts'
export interface Colours { skin: string; hair: string; top: string; bottoms: string; accent: string }
/** `gear` holds the colours of won parts. They keep their boss's colours, but skin is always the wearer's. */
export interface Figure { parts: Record<Slot, string>; colours: Colours; gear: Partial<Record<GearSlot, Colours>> }

/** The wall behind the figures. Clothes are chosen to stand out from it. */
export const WALL = '#d5dcde'
const FLOOR = '#2a2d30'
const SNOW = '#e8f0f5'
export const SKIN_TONES = ['#f6d3bd', '#eab998', '#d79c72', '#b97a4e', '#8f5a38', '#65402b', '#4a2f22']
export const HAIR_TONES = ['#1d1a1e', '#33241d', '#5a3825', '#8a5a30', '#c99a4b', '#b4532a', '#9b9a9c', '#2a2230']

/** Parts that belong to one boss, the owner of a gym or a dare. No one else rolls them. */
export const EXCLUSIVE: Partial<Record<Slot, string[]>> = {
  build: ['topheavy'], mouth: ['fangs'], beard: ['long'], hair: ['peak'], hat: ['nightcap', 'platypus', 'crown', 'shades', 'torch', 'shower'], top: ['fur', 'robe'],
  bottoms: ['pyjama', 'wisp', 'board', 'warmers'], shoes: ['furboots', 'wellies', 'bunny', 'flippers'], extra: ['cape', 'tail', 'watch', 'chains', 'apron', 'ring', 'goldbelt'],
  arms: ['clipboard', 'finger', 'bucket', 'can', 'kettle', 'cup'],
}
/** What each boss may wear. Slots left out can be anything that is not exclusive. */
const WARDROBE: Record<BossId, Partial<Record<Slot, string[]>>> = {
  gymtimidator: {
    build: ['jacked', 'tank'], arms: ['bells', 'bar'], hat: ['headband', 'backcap'], eyes: ['angry', 'shades'], mouth: ['grit', 'flat'],
    top: ['stringer', 'tank', 'cutoff'], extra: ['chain', 'belt'],
  },
  winkle: {
    hat: ['nightcap'], beard: ['long'], eyes: ['sleepy'], bottoms: ['pyjama'], build: ['lean', 'dad', 'average'], arms: ['hang', 'shaker', 'hips'],
    shoes: ['slides'], extra: ['none', 'towel'],
  },
  dodger: { build: ['topheavy'], arms: ['flex'], bottoms: ['split'], shoes: ['runners', 'flats'], top: ['none', 'stringer'], extra: ['none', 'chain', 'belt'] },
  benchula: {
    build: ['jacked', 'tank'], hair: ['peak'], hat: ['none'], mouth: ['fangs'], beard: ['none', 'goatee'], extra: ['cape'], eyes: ['angry', 'squint', 'calm'],
    top: ['none', 'stringer', 'tank'],
  },
  ghost: { bottoms: ['wisp'], eyes: ['wide', 'sleepy'], mouth: ['shout', 'flat'], arms: ['hang', 'bar', 'bells'], extra: ['none', 'towel', 'chain', 'medal'] },
  plateaupus: { hat: ['platypus'], extra: ['tail'], build: ['dad', 'average', 'tank'], eyes: ['calm', 'squint', 'sleepy'], mouth: ['flat', 'smirk'] },
  snowman: {
    build: ['dad', 'tank'], top: ['fur'], print: ['plain'], hair: ['curls', 'long'], beard: ['full'], shoes: ['furboots'], bottoms: ['shorts', 'split'],
    hat: ['none', 'beanie', 'phones'], mouth: ['shout', 'grit', 'grin'], extra: ['none', 'belt'],
  },
  past: {
    build: ['average'], eyes: ['calm', 'wide'], mouth: ['smirk', 'grin'], top: ['tee'], print: ['gym'], bottoms: ['shorts', 'long'], extra: ['watch'],
    arms: ['hips', 'hang', 'shaker'], hat: ['none', 'headband'],
  },
}

/** The part each boss is known for, given for the first win against him. */
export const KNOWN_FOR: Record<BossId, GearSlot> = {
  gymtimidator: 'arms', winkle: 'hat', dodger: 'bottoms', benchula: 'extra', ghost: 'bottoms', plateaupus: 'hat', snowman: 'shoes', past: 'extra',
}
/** Only a boss hands these out, so gym buddies never wear them. */
const isPrize = (slot: Slot, part: string) => (Object.keys(KNOWN_FOR) as BossId[]).some(id => KNOWN_FOR[id] === slot && WARDROBE[id][slot]?.includes(part))

/** Repeatable random numbers from 0 to 1 (mulberry32). */
export function randomFrom(seed: number) {
  let s = seed | 0
  return () => {
    s = (s + 0x6D2B79F5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type Rgb = [number, number, number]
export const toRgb = (hex: string) => [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16)) as Rgb
export const mix = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => v + (b[i]! - v) * t) as Rgb
const toHex = (c: Rgb) => `#${c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`
/** How different two colours look, giving green the most weight, as eyes do. */
export const distance = (a: string, b: string) => {
  const [p, q] = [toRgb(a), toRgb(b)]
  return Math.sqrt(2 * (p[0] - q[0]) ** 2 + 4 * (p[1] - q[1]) ** 2 + 3 * (p[2] - q[2]) ** 2)
}
const vivid = (hex: string) => {
  const c = toRgb(hex)
  const [high, low] = [Math.max(...c), Math.min(...c)]
  return high - low > 95 && high > 120 && (high + low) / 2 < 205 && (high + low) / 2 > 60
}

/**
 * Human skin and hair, and random hex colours for clothes. A clothes colour is rolled again until it stands out.
 * `chosen` is for the fighter, whose skin and hair the player picks.
 */
export function rollColours(seed: number, bossId: BossId | null, chosen?: Pick<Colours, 'skin' | 'hair'>): Colours {
  const random = randomFrom(seed ^ 0x5BD1E995)
  const roll = (ok: (hex: string) => boolean) => {
    const next = () => `#${Math.floor(random() * 0x1000000).toString(16).padStart(6, '0')}`
    let hex = next()
    for (let tries = 0; !ok(hex) && tries < 500; tries++) hex = next()
    return hex
  }
  const tone = random() * (SKIN_TONES.length - 1)
  const lighter = Math.floor(tone)
  const skin = chosen?.skin ?? toHex(mix(toRgb(SKIN_TONES[lighter]!), toRgb(SKIN_TONES[lighter + 1]!), tone - lighter))
  const natural = HAIR_TONES[Math.floor(random() * HAIR_TONES.length)]!
  const hair = chosen?.hair ?? (bossId === 'snowman' ? SNOW : distance(natural, skin) > 110 ? natural : '#c99a4b')
  const top = roll(h => vivid(h) && distance(h, skin) > 200 && distance(h, WALL) > 170)
  const bottoms = roll(h => distance(h, top) > 190 && distance(h, skin) > 170 && distance(h, FLOOR) > 120)
  const accent = roll(h => vivid(h) && distance(h, top) > 230 && distance(h, skin) > 190 && distance(h, bottoms) > 150)
  return { skin, hair, top, bottoms, accent }
}

/** The one thing each owner leaves, by his gym. Together they dress a fighter from head to toe. */
export const OWNER_PRIZE: Record<number, [slot: GearSlot, part: string]> = {
  1: ['shoes', 'wellies'], 2: ['top', 'robe'], 3: ['arms', 'clipboard'], 4: ['extra', 'chains'], 5: ['bottoms', 'board'], 6: ['hat', 'crown'],
}
/** What the weekly dares of each gym give. */
export const DARE_PRIZES: [slot: GearSlot, part: string][][] = [
  [['hat', 'shades'], ['arms', 'finger']],
  [['hat', 'torch'], ['arms', 'bucket']],
  [['shoes', 'bunny'], ['hat', 'shower']],
  [['arms', 'can'], ['bottoms', 'warmers']],
  [['arms', 'kettle'], ['extra', 'apron']],
  [['extra', 'ring'], ['shoes', 'flippers']],
  [['extra', 'goldbelt'], ['arms', 'cup']],
]
/** Owners always look the same, so everyone knows them again when they are still there next week. */
const OWNERS: Record<number, Omit<Figure, 'gear'>> = {
  1: {
    parts: { build: 'dad', head: 'round', hair: 'buzz', hat: 'beanie', eyes: 'sleepy', mouth: 'flat', beard: 'stubble', top: 'longsleeve', print: 'plain', bottoms: 'long', shoes: 'wellies', arms: 'hips', extra: 'none' },
    colours: { skin: '#eab998', hair: '#5a3825', top: '#2f6f5e', bottoms: '#8c8a4c', accent: '#e2b21c' },
  },
  2: {
    parts: { build: 'lean', head: 'long', hair: 'quiff', hat: 'none', eyes: 'squint', mouth: 'smirk', beard: 'moustache', top: 'robe', print: 'plain', bottoms: 'long', shoes: 'slides', arms: 'hang', extra: 'none' },
    colours: { skin: '#d79c72', hair: '#1d1a1e', top: '#8e2446', bottoms: '#2c3f73', accent: '#d9a520' },
  },
  3: {
    parts: { build: 'average', head: 'chin', hair: 'crew', hat: 'none', eyes: 'wide', mouth: 'grin', beard: 'goatee', top: 'tee', print: 'stripe', bottoms: 'long', shoes: 'runners', arms: 'clipboard', extra: 'none' },
    colours: { skin: '#b97a4e', hair: '#2a2230', top: '#6a35c9', bottoms: '#20242c', accent: '#f2c21a' },
  },
  4: {
    parts: { build: 'tank', head: 'square', hair: 'buzz', hat: 'none', eyes: 'angry', mouth: 'flat', beard: 'full', top: 'none', print: 'plain', bottoms: 'joggers', shoes: 'flats', arms: 'hang', extra: 'chains' },
    colours: { skin: '#f6d3bd', hair: '#9b9a9c', top: '#2b4a78', bottoms: '#9a2f22', accent: '#1f8a8a' },
  },
  5: {
    parts: { build: 'jacked', head: 'square', hair: 'long', hat: 'none', eyes: 'shades', mouth: 'grin', beard: 'none', top: 'none', print: 'plain', bottoms: 'board', shoes: 'slides', arms: 'flex', extra: 'chain' },
    colours: { skin: '#b97a4e', hair: '#c99a4b', top: '#1c5fc4', bottoms: '#e0407a', accent: '#f5d21c' },
  },
  6: {
    parts: { build: 'jacked', head: 'chin', hair: 'crew', hat: 'crown', eyes: 'calm', mouth: 'smirk', beard: 'goatee', top: 'stringer', print: 'plain', bottoms: 'tights', shoes: 'hightops', arms: 'hips', extra: 'medal' },
    colours: { skin: '#65402b', hair: '#1d1a1e', top: '#d02a3a', bottoms: '#f0ead8', accent: '#2f59d9' },
  },
}
export const buildOwner = (gym: number): Figure => ({ ...OWNERS[gym]!, gear: {} })

/** What the crowd of each gym wears. In the garage it can be anything. */
const DRESS: Partial<Record<Slot, string[]>>[] = [
  {},
  { hat: ['beanie', 'none', 'headband'], top: ['hoodie', 'longsleeve'], bottoms: ['joggers', 'long'] },
  { shoes: ['slides'], extra: ['towel', 'none'], hat: ['none', 'headband'], top: ['tee', 'tank'] },
  { hat: ['phones', 'cap', 'backcap'], arms: ['phone', 'shaker', 'hang'], extra: ['bag', 'none'] },
  { build: ['jacked', 'tank', 'dad'], hat: ['none', 'headband'], top: ['cutoff', 'stringer', 'none'], extra: ['belt', 'knees', 'chain'], shoes: ['flats', 'hightops'] },
  { hat: ['none', 'cap', 'backcap'], eyes: ['shades', 'squint', 'calm'], top: ['none', 'tank'], bottoms: ['shorts', 'long'], shoes: ['slides', 'runners'], extra: ['none', 'towel', 'chain'] },
  { hat: ['headband', 'phones', 'none'], mouth: ['grin', 'grit', 'smirk'], top: ['tank', 'stringer', 'cutoff'], print: ['gym', 'bolt', 'stripe'], extra: ['medal', 'belt'] },
]

/** The same boss and seed always give the same figure. */
export const buildBoss = (bossId: BossId, seed: number) => roll(seed, bossId)
/** The one to beat: the owner of a gym, or else the boss. */
export const buildFoe = ({ bossId, seed, owner }: { bossId: BossId; seed: number; owner: number | null }) => (owner === null ? buildBoss(bossId, seed) : buildOwner(owner))
/** A random guy from that gym's crowd. He wears nothing that belongs to a boss. */
export const buildBuddy = (seed: number, gym = 0) => roll(seed, null, DRESS[gym])

function roll(seed: number, bossId: BossId | null, wardrobe = bossId ? WARDROBE[bossId] : {}): Figure {
  const random = randomFrom(seed)
  const parts = Object.fromEntries(SLOTS.map((slot) => {
    const options = wardrobe[slot] ?? Object.keys(PARTS[slot]).filter(part => !EXCLUSIVE[slot]?.includes(part) && (bossId || !isPrize(slot, part)))
    return [slot, options[Math.floor(random() * options.length)]!]
  })) as Record<Slot, string>
  return { parts, colours: rollColours(seed, bossId), gear: {} }
}
