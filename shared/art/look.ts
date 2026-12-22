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

/** Parts that belong to one boss. No one else rolls them. */
export const EXCLUSIVE: Partial<Record<Slot, string[]>> = {
  build: ['topheavy'], mouth: ['fangs'], beard: ['long'], hair: ['peak'], hat: ['nightcap', 'platypus'], top: ['fur'],
  bottoms: ['pyjama', 'wisp'], shoes: ['furboots'], extra: ['cape', 'tail', 'watch'],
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

/** The same boss and seed always give the same figure. */
export const buildBoss = (bossId: BossId, seed: number) => roll(seed, bossId)
/** A random gym guy. He wears nothing that belongs to a boss. */
export const buildBuddy = (seed: number) => roll(seed, null)

function roll(seed: number, bossId: BossId | null): Figure {
  const random = randomFrom(seed)
  const parts = Object.fromEntries(SLOTS.map((slot) => {
    const options = (bossId && WARDROBE[bossId][slot]) ?? Object.keys(PARTS[slot]).filter(part => !EXCLUSIVE[slot]?.includes(part) && (bossId || !isPrize(slot, part)))
    return [slot, options[Math.floor(random() * options.length)]!]
  })) as Record<Slot, string>
  return { parts, colours: rollColours(seed, bossId), gear: {} }
}
