import type { BossId, FightSetup } from './types'

export const MOMENTS = ['ready', 'hit', 'armourBroken', 'defeated', 'escaped'] as const
export type Moment = (typeof MOMENTS)[number]
export type Unit = 'kg' | 'lb'

const LONGEST_NAME = 26

/** `{fact}` shows a number or name. `{fact:day|days}` adds the right word. A line whose fact is unknown is not used. */
export const LINES: Record<BossId, Record<Moment, string[]>> = {
  gymtimidator: {
    ready: [
      'New here? I\'ve been resting on this bench since 2019.',
      '{workouts:workout|workouts} logged. I counted. I had time between sets.',
      'I grunt at 90 decibels. You have {workouts:workout|workouts}. We are not the same.',
      'This is my rack. And that one. And the mirror.',
    ],
    hit: [
      'Ow. That was my good shoulder.',
      'Just {workouts:workout|workouts} before this week, and you hit like that?',
      'Stop that. People are watching. I made sure of it.',
    ],
    armourBroken: [
      'My headband! It was load-bearing.',
      '{workouts:workout|workouts} before this week, and my aura is already gone.',
      'I had an aura. You had {workouts:workout|workouts}. Now look at us.',
    ],
    defeated: [
      'Fine. You can work in.',
      'Just {workouts:workout|workouts} before this week. I\'ll put my plates back. Once.',
      'I skipped my warm-up. That\'s my story.',
    ],
    escaped: [
      'I\'ll be by the mirror. I\'m always by the mirror.',
      '{workouts:workout|workouts} before this week. See you at the squat rack. I\'ll be curling.',
      '{workouts:workout|workouts} before this week, noted. Now I must go and drop something loudly.',
    ],
  },
  winkle: {
    ready: [
      'Five more minutes. Or weeks.',
      '{workouts14:workout|workouts} in 14 days. Finally, someone who understands naps.',
      'You usually do {usual14} in a fortnight. I usually do none. Meet me halfway.',
    ],
    hit: [
      'Who turned the lights on?',
      'I dreamt about your usual {usual14:workout|workouts}. In my dream you rested.',
      'Shh. {workouts14:workout|workouts} in 14 days was such a nice, quiet number.',
    ],
    armourBroken: [
      'My blanket! It\'s cold out here.',
      'There goes the duvet. {usual14} a fortnight was a habit after all.',
      '{usual14:workout|workouts} a fortnight, back again. Unlike my alarm clock.',
    ],
    defeated: [
      'All right, I\'m up. I\'m up.',
      'From {workouts14:workout|workouts} to this. I need to lie down.',
      'Beaten in my pyjamas. Again.',
    ],
    escaped: [
      'Wake me when it\'s leg day. Actually, don\'t.',
      '{workouts14:workout|workouts} that fortnight. My kind of pace. Good night.',
      'I\'ll be under the bench. The dark one, by the mats.',
    ],
  },
  dodger: {
    ready: [
      '{daysSinceLegs:day|days} since a leg set was logged. I\'ve redecorated.',
      '{legSets:leg set|leg sets} out of {totalSets}. I admire the commitment to sitting.',
      'Every day is chest day if you believe in yourself.',
    ],
    hit: [
      'Not the knees! I only have the two.',
      '{legSets:leg set|leg sets} in 28 days, and now this? We had an understanding.',
      '{totalSets:set|sets} in 28 days, and you aim for my shins?',
    ],
    armourBroken: [
      'You found the squat rack. I hid it behind {totalSets:set|sets}.',
      'Squats? In this economy?',
      '{daysSinceLegs:day|days} of peace, ruined.',
    ],
    defeated: [
      'Down I go. The stairs will finish the job.',
      '{legSets:leg set|leg sets} didn\'t scare me. These did.',
      'Tell my calves I never knew them.',
    ],
    escaped: [
      'I ran. It was mostly arms.',
      'We began at {legSets:leg set|leg sets}. I end it in tiny shorts.',
      'See you next leg day. So, goodbye forever.',
    ],
  },
  benchula: {
    ready: [
      'I vant to spot your bench.',
      '{chestSets:chest set|chest sets}, {backSets:back set|back sets}. Ah, the music of the night.',
      'Do not turn around. Your back has {backSets:set|sets} to show me.',
    ],
    hit: [
      'Rows? In my castle?',
      'Blah! I vas promised {chestSets:chest set|chest sets} and no pulling.',
      'Vat is this? I count {backSets:back set|back sets}, and now a fist.',
    ],
    armourBroken: [
      'You found the row machine. I had it buried.',
      '{backSets:back set|back sets} did not varn me about this.',
      'My lats! I knew I forgot something.',
      'Careful vith the cape. It is dry clean only.',
    ],
    defeated: [
      'I have seen the dawn. It is over by the dumbbells.',
      'Slain by a pull-up. After {chestSets:chest set|chest sets} together.',
      'Tell the bench I loved it. All {chestSets:set|sets} of it.',
    ],
    escaped: [
      'I return to my coffin. It has an incline setting.',
      'Chest {chestSets}, back {backSets}. I sleep vell.',
      'Until Monday. Monday is bench day. It is alvays bench day.',
    ],
  },
  ghost: {
    ready: [
      '{daysSince:day|days} without {exercise}. I kept your water bottle.',
      'Remember {exercise}? It remembers you.',
      'Boo. That\'s the whole act. I\'m new to this.',
    ],
    hit: [
      'That went right through me. Oh, wait. It didn\'t.',
      '{timesBefore:session|sessions} we had. And you greet me like this?',
      'Ouch. I thought being see-through would help.',
    ],
    armourBroken: [
      '{exercise}, after {daysSince:day|days}. I feel alive. Relatively.',
      'So you do remember how {exercise} goes.',
      'My unfinished business is looking quite finished.',
    ],
    defeated: [
      'I can move on now. Mostly to the leg press.',
      '{exercise} lives. I, technically, do not.',
      '{daysSince:day|days} of haunting, and nobody tipped.',
    ],
    escaped: [
      'I\'ll float by the {exercise} spot. No rush.',
      'Some things never die. {exercise}, for example.',
      'Whooo. That was a question. Who left the plates on?',
    ],
  },
  plateaupus: {
    ready: [
      '{bestKg} for {bestReps:rep|reps}. A lovely place to live. I never left.',
      '{sessions:session|sessions} of {exercise}, one flat line. I drew it on the wall.',
      'Part duck, part beaver, all plateau.',
    ],
    hit: [
      'Quack. I mean, ow.',
      'That wasn\'t in the {sessions:session|sessions} I studied.',
      'Mind the bill. It\'s the only one I pay.',
    ],
    armourBroken: [
      '{exercise} below {bestKg}, on purpose? That\'s cheating. It\'s smart.',
      'Higher reps. My one weakness. Also my tail.',
      'The flat line moved. After {sessions:session|sessions}, it moved.',
    ],
    defeated: [
      '{bestKg} was my ceiling, not yours.',
      'I lay eggs, and now I\'ve laid one.',
      'Goodbye, {exercise}. I\'ll plateau somewhere warm.',
    ],
    escaped: [
      'Same time, same plates? I\'ll save you the spot.',
      '{bestKg} for {bestReps:rep|reps}, forever. I\'ll have it framed.',
      'Flat is a shape too.',
    ],
  },
  snowman: {
    ready: [
      '{daysSinceCore:day|days} since a core set was logged. A cool, quiet winter.',
      'No core sets for {daysSinceCore:day|days}. I named a glacier after you.',
      'My abs are somewhere under this fur. I\'ve sent a search team.',
    ],
    hit: [
      'Brr. Was that a crunch?',
      '{daysSinceCore:day|days} of fresh snow, and you walk right through it.',
      'Do you know how long {daysSinceCore:day|days} is in snowman years?',
    ],
    armourBroken: [
      'I\'m melting. Mostly emotionally.',
      '{daysSinceCore:day|days} of ice, gone in four sets.',
      '{daysSinceCore:day|days} of calm, and then a plank. A plank!',
    ],
    defeated: [
      'I\'m a puddle. A puddle with boots.',
      'It took {daysSinceCore:day|days} to build me. Rude.',
      'Bury me where it\'s cold. The stretching area.',
    ],
    escaped: [
      'Stay frosty. I certainly will.',
      'Your last core set was {daysSinceCore:day|days} before we met. I have photos.',
      'Still snowing. I\'m buying a second scarf.',
    ],
  },
  past: {
    ready: [
      '{usualWorkouts:workout|workouts} a week. I set the pace. Keep up.',
      'I\'m you, minus everything since.',
      '{usualSets:set|sets} a session felt like plenty to me. Show-off.',
    ],
    hit: [
      'Hey! I remember when that was heavy.',
      '{usualSets:set|sets} a session used to finish me. Now you do.',
      'I did {usualWorkouts:workout|workouts} a week uphill. Both ways.',
    ],
    armourBroken: [
      '{usualWorkouts:workout|workouts}. You matched me. I hoped you\'d forget.',
      'You showed up as often as I did. That was my only trick.',
      'There goes my head start.',
    ],
    defeated: [
      'Beaten by myself. I\'d tell someone, but it\'s you.',
      '{usualWorkouts:workout|workouts} a week was my best. Was.',
      '{usualSets:set|sets} a session, and you brought better ones. I\'m proud of us.',
    ],
    escaped: [
      'I win. Or you do. This is confusing.',
      '{usualWorkouts:workout|workouts} a week still stands. So do I, barely.',
      'Good week. I should know, I had it first.',
    ],
  },
}

const round = (value: number, step: number) => String(Math.round(value / step) * step)

export const showWeight = (kg: number, unit: Unit) =>
  unit === 'lb' ? `${round(kg / 0.45359237, 0.5)} lb` : `${Number(kg.toFixed(1))} kg`

/** "Bench Press (Barbell)" becomes "Bench Press", and very long names are cut. */
export function shortName(title: string) {
  const name = title.replace(/\s*\([^()]*\)\s*$/, '').replace(/[{}]/g, '').trim() || title
  return name.length > LONGEST_NAME ? `${name.slice(0, LONGEST_NAME - 1).trimEnd()}…` : name
}

const TOKEN = /\{(\w+)(?::([^|}]+)\|([^}]+))?\}/g

/** What the boss says. The same salt always gives the same line. */
export function lineFor(setup: FightSetup, moment: Moment, salt: number, unit: Unit): string {
  const usable = LINES[setup.bossId][moment].filter(line => [...line.matchAll(TOKEN)].every(([, key]) => (setup.facts[key!] ?? null) !== null))
  const line = usable[(setup.seed + salt) % usable.length]!
  return line.replace(TOKEN, (_, key: string, one?: string, many?: string) => {
    const value = setup.facts[key]!
    if (typeof value === 'string') return shortName(value)
    if (key === 'bestKg') return showWeight(value, unit)
    const shown = String(Number(value.toFixed(1)))
    return one ? `${shown} ${value === 1 ? one : many}` : shown
  })
}
