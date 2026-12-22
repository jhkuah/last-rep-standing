import type { Moment } from './lines'

/** `wins` is how many bosses have to fall, since connecting, to clear it. `owner` stands in the way of the last of them. */
export interface Gym { name: string; wins: number; title: string; owner: string | null }

/** The road, in order. The garage is the player's own, so their first boss is one picked from their training. */
export const GYMS: Gym[] = [
  { name: 'garage gym', wins: 1, title: 'Regular', owner: null },
  { name: 'basement gym', wins: 3, title: 'Spotter', owner: 'Damp Dennis' },
  { name: 'hotel gym', wins: 6, title: 'Plate Loader', owner: 'Manager Marcel' },
  { name: '24-hour gym', wins: 10, title: 'Iron Veteran', owner: 'Contract Colin' },
  { name: 'iron gym', wins: 16, title: 'Boss Breaker', owner: 'Iron Ivan' },
  { name: 'beach gym', wins: 26, title: 'Platform Hero', owner: 'Sunny Sandro' },
  { name: 'arena', wins: 40, title: 'Gym Legend', owner: 'The Champ' },
]

export interface Place {
  /** Where the fight is, as a position in GYMS. */
  gym: number
  /** The gym whose owner the boss is, or null for any other boss. */
  owner: number | null
  /** Beating him clears the gym. */
  clears: boolean
}

/** Where a fight takes place, from the bosses that fell before it. */
export function placeAt(wins: number): Place {
  const at = GYMS.findIndex(g => wins < g.wins)
  if (at < 0) return { gym: GYMS.length - 1, owner: null, clears: false }
  const clears = wins === GYMS[at]!.wins - 1
  return { gym: at, owner: clears && GYMS[at]!.owner ? at : null, clears }
}
/** Weeks from before someone connected are practice and no part of the tour. */
export const PRACTICE: Place = { gym: 0, owner: null, clears: false }

export const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1)

/** What comes next on the tour. */
export function tourHint(wins: number): string {
  const { gym, owner, clears } = placeAt(wins)
  const next = GYMS[gym + 1]
  if (wins >= GYMS[gym]!.wins) return 'You’ve cleared every gym there is.'
  const { name } = GYMS[gym]!
  if (owner !== null) return `Beat ${GYMS[gym]!.owner} and you’ve cleared ${next ? `the ${name}. Next stop: the ${next.name}.` : 'every gym there is.'}`
  if (clears) return `Your first win clears the ${name}. Next stop: the ${next!.name}.`
  return `${GYMS[gym]!.wins - wins} more wins clear the ${name}. The last one is against its owner.`
}

export const clearedText = (gym: number) => `${capital(GYMS[gym]!.name)} cleared. ${GYMS[gym + 1] ? `Next stop: the ${GYMS[gym + 1]!.name}.` : 'That was the last one.'}`

/** What each owner says, by his gym. */
export const OWNER_LINES: Record<number, Record<Moment, string[]>> = {
  1: {
    ready: ['Mind your head. And the pipes. And the puddle.', 'That’s not mould. That’s chalk with ambition.', 'My gym, my rules. Rule one: bring a towel. Rule two: two towels.'],
    hit: ['Careful, that wall is holding up the kitchen.', 'You’ve got a leak now too. It’s me. I’m leaking.'],
    armourBroken: ['My raincoat! I need that indoors.', 'That was load-bearing damp.'],
    defeated: ['Take the boots. The stairs are yours. So is the bucket.', 'Fine. I’ll go up. What’s the sun like these days?'],
    escaped: ['I’ll be down here. I’m always down here.', 'Same puddle next week?'],
  },
  2: {
    ready: ['Welcome to our fitness suite. It’s a cupboard with a mirror.', 'The dumbbells stop at ten. So do the towels.', 'Checkout is at eleven. Yours may come sooner.'],
    hit: ['Shh! There are guests asleep on floor two.', 'I’m adding that to your room bill.'],
    armourBroken: ['That was complimentary armour. One per stay.', 'Reception! Someone’s using the machine properly!'],
    defeated: ['Do keep the robe. Everyone else does.', 'Five stars. I saw all of them just now.'],
    escaped: ['We hope to welcome you again next week.', 'Your key card has stopped working. How strange.'],
  },
  3: {
    ready: ['Cancel any time. By fax. On a Tuesday.', 'We’re open all night. I haven’t been home since March.', 'Sign here, here and here. That one’s just for luck.'],
    hit: ['That’s not covered by your plan.', 'Ow! I’ll need that hit in writing.'],
    armourBroken: ['The small print! You read the small print!', 'My notice period just got very short.'],
    defeated: ['Contract cancelled. Nobody has ever done that before.', 'Take the clipboard. I don’t know who I am without it.'],
    escaped: ['Your fight has renewed by itself. Enjoy.', 'See you next week. It’s in the contract.'],
  },
  4: {
    ready: ['No music. The plates are the music.', 'This bench is older than you. It has also seen more.', 'We have one machine. It’s a door.'],
    hit: ['Good. Again. Quieter.', 'Hm. The rust felt that.'],
    armourBroken: ['That was cast in 1974.', 'You bent it. Nobody bends it.'],
    defeated: ['Take the chains. Put them back when you’re done living.', 'I’ll allow it. Wipe the bar.'],
    escaped: ['Come back. The iron isn’t going anywhere.', 'Rest. Eat. Return. That’s the whole programme.'],
  },
  5: {
    ready: ['Sun’s out. Everything’s out.', 'We don’t have walls, legend. We have horizons.', 'Leg day? That’s when I walk to the ice cream van.'],
    hit: ['Not the tan!', 'Legend, there’s sand in that one.'],
    armourBroken: ['My sun cream! That was factor fifty.', 'Wave goodbye. Get it? I’m in pain.'],
    defeated: ['Take the shorts, legend. They’ve seen things. Mostly sea.', 'I’m not down. I’m tanning my back.'],
    escaped: ['Catch you on the next wave, legend.', 'High tide. We’ll finish this when the bench is back.'],
  },
  6: {
    ready: ['You’ve come a long way. The stairs alone put most people off.', 'They chant my name. I pay them, but they chant it.', 'Seven gyms and forty bosses. And then there’s me.'],
    hit: ['The crowd went quiet. I don’t like quiet.', 'Did they get that on the big screen? Oh no. They did.'],
    armourBroken: ['That armour had its own dressing room.', 'My sponsors will want a word.'],
    defeated: ['It’s yours. It itches a bit on the left.', 'The last rep standing. It’s you. It was going to be you.'],
    escaped: ['Same arena next week. I’ll save you a corner.', 'They want a rematch. Between us, so do I.'],
  },
}
export function ownerLine(gym: number, moment: Moment, salt: number): string {
  const lines = OWNER_LINES[gym]![moment]
  return lines[salt % lines.length]!
}
