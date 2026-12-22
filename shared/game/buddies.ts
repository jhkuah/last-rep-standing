import { hashSeed } from './bosses'
import { RULES } from './rules'
import type { FightSetup, WeekScore } from './types'

/** One of the boss's gym buddies. `number` counts from 1 within the week. */
export interface Buddy { number: number; name: string; seed: number }
export interface BuddiesView {
  /** Those who fell this week, oldest first. */
  beaten: (Buddy & { day: string })[]
  /** The one who fell in the latest workout, with his last words. Null once another workout was logged. */
  latest: (Buddy & { line: string }) | null
  /** The one standing there. Null when none comes any more this week. */
  now: (Buddy & { health: number; healthLeft: number; line: string; hint: string }) | null
}

export const BUDDY_NAMES = [
  'Kev from Curls', 'Trev from Triceps', 'Dave from Dips', 'Phil from Flyes', 'Protein Pete', 'Creatine Craig', 'Shaker Steve', 'Smoothie Sanjay',
  'Towel Tony', 'Two Towels Gary', 'Mirror Mike', 'Chalky Charlie', 'One More Rep Rob', 'Long Rest Lenny', 'Barbell Barry', 'Clive the Collar',
  'No Spotter Nigel', 'Sweatband Sven', 'Rack Hog Roger', 'Deadlift Derek', 'Kettlebell Keith', 'Foam Roller Frank', 'Locker Room Lou', 'Treadmill Terry',
  'Grunting Graham', 'Wrist Strap Walt', 'Playlist Paulo', 'Plate Stack Stan', 'Banana Ben', 'Warm-up Wes', 'Bench Hog Hugo', 'Selfie Sergio',
]

export const BUDDY_LINES = {
  ready: [
    'You’ll have to get past me first.',
    'The boss says hi. I say bye.',
    'I’m on my last set. I’ve been on it since ten.',
    'Are you using this bench? I am. Emotionally.',
    'I only came in for the free towels, but fine.',
    'I spot him, he spots me. Nobody lifts.',
  ],
  hit: [
    'Lucky set.',
    'Hang on, I’m between songs.',
    'That tickled. Give me a minute to sit down.',
    'Is that your warm-up? Please say it isn’t.',
    'Not the shaker arm!',
  ],
  revenge: [
    'You did what to my mate?',
    'He was my lift home.',
    'The boss is having a lie down. I’m covering his shift.',
    'He owed me a protein bar. Now you do.',
    'I told him to rack his weights. Karma. Still, put them up.',
  ],
  beaten: [
    'Tell them I went down holding a dumbbell.',
    'Take it. It looks better on you.',
    'Good set. I’ll be in the sauna.',
    'I’m not beaten. I’m stretching.',
    'Same time tomorrow? No? Fine by me.',
    'I’ll have what you’re having.',
  ],
}

/** Decides a lifter's buddies for one week, whoever the boss is. */
export const buddySeedFor = (seedKey: string, weekStart: string) => hashSeed(`${seedKey}${weekStart}buddies`)

export const buddyAt = (seed: number, number: number): Buddy =>
  ({ number, name: BUDDY_NAMES[(seed + number) % BUDDY_NAMES.length]!, seed: hashSeed(`${seed} ${number}`) })

/** Three quarters of a usual workout. The daily set limit already says what is usual. */
export function buddyHealth({ bossId, setLimit, facts }: FightSetup, recovery: boolean): number {
  const nothingLogged = bossId === 'gymtimidator' && !facts.workouts
  const full = nothingLogged ? RULES.emptyBuddyHealth : (setLimit - RULES.limitExtra) * RULES.set * RULES.buddyHealth
  return Math.max(1, Math.round(recovery ? full * RULES.recoveryHealth : full))
}

/** Every workout hits a buddy with its full damage. At most one falls each day, and what is left over is lost. */
export function buddiesFor(setup: FightSetup, score: WeekScore, { recovery, seed, bossWon }: { recovery: boolean; seed: number; bossWon: boolean }): BuddiesView {
  const health = buddyHealth(setup, recovery)
  const trained = score.days.filter(d => d.full > 0)
  const beaten: BuddiesView['beaten'] = []
  let healthLeft = health
  for (const { day, full } of trained) {
    healthLeft -= full
    if (healthLeft > 0) continue
    beaten.push({ ...buddyAt(seed, beaten.length + 1), day })
    healthLeft = health
  }

  const say = (moment: keyof typeof BUDDY_LINES, buddy: Buddy) => BUDDY_LINES[moment][buddy.seed % BUDDY_LINES[moment].length]!
  const last = beaten.at(-1)
  const fellToday = last !== undefined && last.day === score.days.at(-1)?.day
  const next = buddyAt(seed, beaten.length + 1)
  const sets = Math.ceil(healthLeft / RULES.set)
  return {
    beaten,
    latest: last && last.day === trained.at(-1)!.day ? { ...last, line: say('beaten', last) } : null,
    now: score.over || (fellToday && score.days.length === 7) ? null : {
      ...next, health, healthLeft,
      line: say(healthLeft < health ? 'hit' : bossWon ? 'revenge' : 'ready', next),
      hint: fellToday ? 'He’s here for your next training day.' : `${sets} more ${sets === 1 ? 'set beats' : 'sets beat'} him.`,
    },
  }
}
