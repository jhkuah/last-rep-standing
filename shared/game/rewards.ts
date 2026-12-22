import { buildBoss, buildBuddy, buildOwner, type Colours, distance, EXCLUSIVE, type Figure, HAIR_TONES, KNOWN_FOR, OWNER_PRIZE, randomFrom, rollColours, SKIN_TONES } from '../art/look'
import { GEAR_SLOTS, type GearSlot, HELD, PARTS } from '../art/parts'
import type { Buddy } from './buddies'
import { GYMS } from './gyms'
import type { BossId, FightSetup } from './types'

/** `buddy` is the number of the gym buddy who left it, or 0 for the boss himself. */
export interface LootPart { weekStart: string; bossId: BossId; buddy: number; slot: GearSlot; part: string; print: string | null; colours: Colours }
export interface FighterLook { build: string; head: string; hair: string; beard: string; skin: string; hairColour: string; outfitSeed: number }

/** Chest fur is his own, not something to wear. */
const isGear = (slot: GearSlot, part: string) => part !== 'none' && part !== 'fur' && (slot !== 'arms' || HELD.includes(part))

const isOwners = ({ slot, part }: LootPart) => Object.values(OWNER_PRIZE).some(prize => prize[0] === slot && prize[1] === part)

/**
 * The part a win gives. The week's boss and what is already owned decide it, so asking again changes nothing.
 * `owner` is the gym he owns, if he owns one.
 */
export function pickLoot(setup: FightSetup, owned: LootPart[], owner: number | null = null): LootPart {
  const { bossId, seed } = setup
  if (owner !== null) return takeFrom(buildOwner(owner), setup, 0, seed, owned, OWNER_PRIZE[owner]![0])
  const first = !owned.some(o => o.bossId === bossId && !o.buddy && !isOwners(o))
  return takeFrom(buildBoss(bossId, seed), setup, 0, seed, owned, first ? KNOWN_FOR[bossId] : undefined)
}

/** The part a beaten buddy leaves. */
export const pickBuddyLoot = (setup: FightSetup, { number, seed, gym }: Buddy, owned: LootPart[]) => takeFrom(buildBuddy(seed, gym), setup, number, seed, owned)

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

const TITLES: [wins: number, title: string][] = [[0, 'Rookie'], ...GYMS.map(({ wins, title }): [number, string] => [wins, title])]
/** Counts bosses beaten since connecting. Each cleared gym brings the next one. */
export function titleFor(wins: number): { title: string; next: { title: string; wins: number } | null } {
  const at = TITLES.findLastIndex(([needed]) => wins >= needed)
  const next = TITLES[at + 1]
  return { title: TITLES[at]![1], next: next ? { title: next[1], wins: next[0] } : null }
}

const PART_NAMES: Record<GearSlot, Record<string, string>> = {
  hat: { headband: 'headband', cap: 'cap', backcap: 'backwards cap', beanie: 'beanie', phones: 'headphones', nightcap: 'nightcap', platypus: 'platypus hat', crown: 'crown', shades: 'sunglasses', torch: 'head torch', shower: 'shower cap' },
  top: { stringer: 'stringer vest', tank: 'tank top', cutoff: 'cut-off shirt', tee: 't-shirt', hoodie: 'hoodie', longsleeve: 'long-sleeved shirt', robe: 'bathrobe' },
  bottoms: { shorts: 'shorts', long: 'long shorts', split: 'tiny shorts', joggers: 'joggers', tights: 'shorts over tights', pyjama: 'pyjama bottoms', wisp: 'ghost tail', board: 'flowery shorts', warmers: 'leg warmers' },
  shoes: { runners: 'trainers', flats: 'lifting flats', hightops: 'high tops', slides: 'slides', furboots: 'fur boots', wellies: 'rubber boots', bunny: 'bunny slippers', flippers: 'flippers' },
  arms: {
    bells: 'dumbbells', shaker: 'shaker', phone: 'phone', bar: 'loaded barbell', clipboard: 'clipboard', finger: 'foam finger', bucket: 'bucket',
    can: 'giant energy drink', kettle: 'kettlebell', cup: 'trophy cup',
  },
  extra: {
    belt: 'lifting belt', chain: 'gold chain', medal: 'medal', towel: 'towel', bag: 'gym bag', knees: 'knee sleeves', cape: 'cape', tail: 'paddle tail', watch: 'stopwatch',
    chains: 'steel chains', apron: 'leather apron', ring: 'duck swim ring', goldbelt: 'title belt',
  },
}
export const partName = (slot: GearSlot, part: string) => PART_NAMES[slot][part] ?? part
