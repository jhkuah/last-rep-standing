import { buildBoss, buildBuddy, type Colours, distance, EXCLUSIVE, type Figure, HAIR_TONES, randomFrom, rollColours, SKIN_TONES } from '../art/look'
import { GEAR_SLOTS, type GearSlot, HELD, PARTS } from '../art/parts'
import type { Buddy } from './buddies'
import type { BossId, FightSetup } from './types'

/** `buddy` is the number of the gym buddy who left it, or 0 for the boss himself. */
export interface LootPart { weekStart: string; bossId: BossId; buddy: number; slot: GearSlot; part: string; print: string | null; colours: Colours }
export interface FighterLook { build: string; head: string; hair: string; beard: string; skin: string; hairColour: string; outfitSeed: number }

/** The part each boss is known for, given for the first win against him. */
const KNOWN_FOR: Record<BossId, GearSlot> = {
  gymtimidator: 'arms', winkle: 'hat', dodger: 'bottoms', benchula: 'extra', ghost: 'bottoms', plateaupus: 'hat', snowman: 'shoes', past: 'extra',
}
/** Chest fur is his own, not something to wear. */
const isGear = (slot: GearSlot, part: string) => part !== 'none' && part !== 'fur' && (slot !== 'arms' || HELD.includes(part))

/** The part a win gives. The week's boss and what is already owned decide it, so asking again changes nothing. */
export function pickLoot(setup: FightSetup, owned: LootPart[]): LootPart {
  const { bossId, seed } = setup
  const first = !owned.some(o => o.bossId === bossId && !o.buddy)
  return takeFrom(buildBoss(bossId, seed), setup, 0, seed, owned, first ? KNOWN_FOR[bossId] : undefined)
}

/** The part a beaten buddy leaves. */
export const pickBuddyLoot = (setup: FightSetup, { number, seed }: Buddy, owned: LootPart[]) => takeFrom(buildBuddy(seed), setup, number, seed, owned)

function takeFrom({ parts, colours }: Figure, { weekStart, bossId }: FightSetup, buddy: number, seed: number, owned: LootPart[], known?: GearSlot): LootPart {
  const give = (slot: GearSlot): LootPart => ({ weekStart, bossId, buddy, slot, part: parts[slot], print: slot === 'top' ? parts.print : null, colours })
  if (known) return give(known)
  const worn = GEAR_SLOTS.filter(slot => isGear(slot, parts[slot]))
  const unseen = worn.filter(slot => !owned.some(o => o.slot === slot && o.part === parts[slot]))
  const from = unseen.length ? unseen : worn
  return give(from[Math.floor(randomFrom(seed ^ 0x9E3779B9)() * from.length)]!)
}

const open = (slot: 'build' | 'head' | 'hair' | 'beard') => Object.keys(PARTS[slot]).filter(part => !EXCLUSIVE[slot]?.includes(part))
/** What a player can choose, for free and at any time. */
export const LOOK_CHOICES = { build: open('build'), head: open('head'), hair: open('hair'), beard: open('beard'), skin: SKIN_TONES, hairColour: HAIR_TONES }

export function startingLook(seed: number): FighterLook {
  const random = randomFrom(seed)
  const skin = SKIN_TONES[Math.floor(random() * SKIN_TONES.length)]!
  const visible = HAIR_TONES.filter(h => distance(h, skin) > 110)
  return { build: 'average', head: 'square', hair: 'crew', beard: 'none', skin, hairColour: visible[Math.floor(random() * visible.length)]!, outfitSeed: seed >>> 0 }
}

export function validLook(input: unknown): FighterLook | null {
  if (typeof input !== 'object' || input === null) return null
  const look = input as Record<string, unknown>
  const { outfitSeed } = look
  if (!Number.isInteger(outfitSeed) || (outfitSeed as number) < 0 || (outfitSeed as number) >= 2 ** 32) return null
  const chosen: Record<string, unknown> = {}
  for (const [key, options] of Object.entries(LOOK_CHOICES)) {
    if (!(options as unknown[]).includes(look[key])) return null
    chosen[key] = look[key]
  }
  return { ...chosen, outfitSeed } as FighterLook
}

export function fighterFigure({ build, head, hair, beard, skin, hairColour, outfitSeed }: FighterLook): Figure {
  return {
    parts: { build, head, hair, beard, eyes: 'calm', mouth: 'smirk', top: 'tank', print: 'plain', bottoms: 'shorts', shoes: 'runners', arms: 'hang', hat: 'none', extra: 'none' },
    colours: rollColours(outfitSeed, null, { skin, hair: hairColour }),
    gear: {},
  }
}

/** The fighter wearing won parts, at most one for each slot. */
export function dress(fighter: Figure, worn: LootPart[]): Figure {
  const parts = { ...fighter.parts }
  const gear = { ...fighter.gear }
  for (const { slot, part, print, colours } of worn) {
    parts[slot] = part
    if (slot === 'top') parts.print = print ?? 'plain'
    gear[slot] = colours
  }
  return { ...fighter, parts, gear }
}

const TITLES: [wins: number, title: string][] = [
  [0, 'Rookie'], [1, 'Regular'], [3, 'Spotter'], [6, 'Plate Loader'], [10, 'Iron Veteran'], [16, 'Boss Breaker'], [26, 'Platform Hero'], [40, 'Gym Legend'],
]
/** Counts bosses beaten since connecting. */
export function titleFor(wins: number): { title: string; next: { title: string; wins: number } | null } {
  const at = TITLES.findLastIndex(([needed]) => wins >= needed)
  const next = TITLES[at + 1]
  return { title: TITLES[at]![1], next: next ? { title: next[1], wins: next[0] } : null }
}

const PART_NAMES: Record<GearSlot, Record<string, string>> = {
  hat: { headband: 'headband', cap: 'cap', backcap: 'backwards cap', beanie: 'beanie', phones: 'headphones', nightcap: 'nightcap', platypus: 'platypus hat' },
  top: { stringer: 'stringer vest', tank: 'tank top', cutoff: 'cut-off shirt', tee: 't-shirt', hoodie: 'hoodie', longsleeve: 'long-sleeved shirt' },
  bottoms: { shorts: 'shorts', long: 'long shorts', split: 'tiny shorts', joggers: 'joggers', tights: 'shorts over tights', pyjama: 'pyjama bottoms', wisp: 'ghost tail' },
  shoes: { runners: 'trainers', flats: 'lifting flats', hightops: 'high tops', slides: 'slides', furboots: 'fur boots' },
  arms: { bells: 'dumbbells', shaker: 'shaker', phone: 'phone', bar: 'loaded barbell' },
  extra: { belt: 'lifting belt', chain: 'gold chain', medal: 'medal', towel: 'towel', bag: 'gym bag', knees: 'knee sleeves', cape: 'cape', tail: 'paddle tail', watch: 'stopwatch' },
}
export const partName = (slot: GearSlot, part: string) => PART_NAMES[slot][part] ?? part
