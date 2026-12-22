# Weekly boss fight for Hevy: design

Working title: **Last Rep Standing** (name availability not checked)
Date: 22 December 2026
Status: core game approved 22 December 2026. **Fighter, loot and titles** were added
afterwards and kept in scope by the user on 22 December 2026 (engineering review, D1). **Gym buddies** were added and approved the same day, see
[their short design](docs/superpowers/specs/2026-12-22-gym-buddies-design.md).

## What it is and why

A web game for Hevy users. Every Monday a boss appears, built from your own
training habits. Each workout you save in Hevy damages it. To win, you train the
thing you have been avoiding. Beat it and your fighter keeps a piece of it.

It is an entry for Hevy Labs, main category **Funniest Idea** (€1,000). Staff
Favorite (€2,500) and Community Choice (€1,500) are considered automatically.
Entries close 16 January 2027, 23:59 PST.

**It works if** a lifter laughs at their boss, changes one thing in that week's
training, and comes back the next Monday.

**It fails if** it pushes people to do junk volume, skip rest or train through
injury, even if they enjoy it.

## Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| Weekly boss fight, solo | Personal, funny, fresh every week. Needs good writing and art. | **Chosen** |
| RPG character with muscle levels | Easy to understand, but an obvious idea with little reason to return | Dropped. The fighter below is for looks only and has no levels. |
| Crew raid with friends | Spreads best, but sharing scores needs Hevy's approval and each user's consent | Possible later |

## The fight

A week runs Monday to Sunday in the lifter's time zone, taken from their browser.

### Damage

| Event | Damage |
|---|---|
| Working set | 20 |
| Working set on the weak spot | 40 |
| Critical hit: beat your own best of the last 28 days on an exercise | +60, at most 2 per day |
| First workout after a full rest day | +20 |
| Warm-up set | 0 |
| Sets beyond your usual workout size + 2 | 0 |

- Usual workout size is the lifter's median working sets per workout over 8 weeks.
  Weak-spot sets are counted first, so the limit never blocks them.
- Weighted sets below 50% of the lifter's recent best estimated strength do not
  count (30% in a recovery week).
- Cardio: every 10 minutes counts as one set, at most 3 per workout.
- "Beat your best" means:
  - Weighted: higher estimated one-rep max, `weight × (1 + reps / 30)`, using sets of 1 to 12 reps.
  - Bodyweight: more reps at the same or more added weight.
  - Assisted: less assistance at the same reps, or more reps at the same assistance.
  - Timed: longer at the same or more weight.
  - The first time an exercise is ever logged is never a critical hit.

### Armour and health

- **Armour** halves all damage for the week until the boss's goal is met. When it
  breaks, the full damage is restored, including earlier workouts.
- **Muscle goal** = usual weekly sets for that muscle + 3, minimum 4, maximum 16.
- **Health** = 75% of the damage the lifter's median week over the last 6 weeks
  would have done to this same boss.

So a usual week without the weak spot normally loses, and a usual week that
includes it normally wins. Extra sets elsewhere do not help.

**Example.** Four workouts of 18 sets, 10 of them legs. That is 72 sets (1,440),
plus 200 for legs being the weak spot, plus about 240 in critical hits: 1,880.
Health is 1,410. The armour goal is 13 leg sets, so three sets move from another
muscle to legs.

### Gym buddies

One of the boss's gym buddies is there all week, so every workout has someone to beat.

- He is a random gym guy with a made-up name. Every workout hits him and the boss with
  the same sets. He has no armour and no weak spot, and takes the full damage.
- **Health** = 75% of one usual workout: (daily set limit - 2) × 20 × 0.75. Half in a
  recovery week. 180 for someone with no workouts yet.
- What is left of him stays for the next workout. At most one falls per day.
- He leaves one piece of his outfit, never the part a boss is known for. Titles do not
  count him.
- Buddies keep coming after the boss falls. One still standing on Sunday goes home, and
  nothing is lost. Replayed weeks have none.

### Gym tour and weekly dares

Wins since connecting lead through seven gyms at the counts of the titles. The win that
clears a gym is against its owner, except in the garage. One dare a week, from an eighth
gym buddy, gives a part no one else leaves. Rules, screens and reasons are in
[the design for both](docs/superpowers/specs/2026-12-22-gym-tour-and-dares-design.md).

### When the boss falls

Next week's boss takes his place at once. His deadline is the Sunday after, so workouts
before Monday can only help. They take at most a quarter of his health, without armour, so
he cannot fall before Monday. From Monday his week is a normal one. The reasons and the
simulated results are in
[the design for it](docs/superpowers/specs/2026-12-22-next-boss-early-design.md).

### Losing, resting, injuries

- Losing costs nothing. The boss escapes and may return another week.
- No streaks. Rest days never reduce anything.
- **Recovery week** button: no armour, half health. Once every 4 weeks, because without a
  limit it beats the boss in nearly every normal week. Switching it off again before the
  boss falls gives it back.
- **Swap boss** button: once a week.
- **Leave out a muscle** setting: for injuries. That muscle and its
  exercises are never a weak spot.
- Text says "no leg sets logged", never "you skipped legs", because the game only
  knows what was logged.

### Simulated results

Five made-up lifter types, 90 lifters each, 12 weeks each, playing the real rules with the
bosses they would really meet (`tests/game/balance.test.ts`):

| Situation, against a boss with a weak spot | Win rate across types |
|---|---|
| Usual week, ignores weak spot | 8–20% |
| Usual week, moves sets over to meet the goal | 72–97% |
| Adds 10 junk sets per workout | 10–20% |
| Recovery week, training as normal, ignores weak spot | 98–100%, so it is limited to once every 4 weeks (31–40% overall) |

Past You, who has no weak spot, loses to a normal week 63–74% of the time. Skip Van
Winkle loses to almost anyone who comes back. Over 26 simulated weeks of chasing the
goal without adding a single set, at least 65% of fights were still won, so goals do
not run away from the lifter. An early version of the formula failed: junk volume beat
smart training, which is why armour exists.

Known soft spot: a lifter who already does 16 or more back sets a week meets Count
Benchula's goal without trying and wins about two thirds of the time. Raising the
maximum goal to 20 helped only a little (67% to 40% of those fights) and asks for more
volume, so it stays at 16 until testers' real weeks say otherwise.

Limits: this is made-up data with no cardio, injuries or changing routines. Testers'
real weeks must confirm it.

## Bosses

The first match in this order appears. Bosses 2 to 7 never appear two weeks in a row;
the next match is used instead.

| # | Boss | Appears when | Armour breaks when |
|---|---|---|---|
| 1 | **The Gymtimidator** | Fewer than 3 weeks of logged workouts | No armour. Health equals two of your workouts, or 480 if you have none. |
| 2 | **Skip Van Winkle** | Workouts in last 14 days under 60% of usual | You log your usual weekly workouts minus one, at least 1. Health is 50%, not 75%. |
| 3 | **The Leg Day Dodger** | Legs under 20% of sets in 28 days, or none for 10 days | Leg goal met |
| 4 | **Count Benchula** | Chest sets at least 1.5× back sets in 28 days | Back goal met |
| 5 | **The Ghost of (exercise)** | Done 4+ times in the 9 weeks before, none in last 21 days | 3 sets of that exercise |
| 6 | **The Plateaupus** | Exercise done 4+ times in 42 days with no new best | 3 sets of it, lighter, with 3+ more reps than usual |
| 7 | **The Abdominal Snowman** | No core sets in 28 days | 4 core sets |
| 8 | **Past You** | Nothing else matches | You log your usual number of workouts |

For bosses 5 and 6 the weak spot is that exercise. Bosses 1, 2 and 8 have none.

Each boss has at least 12 written lines that use the lifter's real numbers. Lines are
handwritten templates. No AI provider receives any Hevy data.

### How bosses look

**Bosses are gym guys, not monsters.** Pixel art, 64 by 64, built from a parts library
instead of one drawing per boss. The sampler in `boss-parts/index.html` shows it: 85
drawn parts across 13 slots (build, face shape, hair, headwear, eyes, mouth, beard, top,
print, bottoms, shoes, arms, extra).

- **Signature parts are fixed, the rest is random.** The look has to carry the joke:

| Boss | Always has |
|---|---|
| The Gymtimidator | Big build, dumbbells or loaded barbell, angry eyes or shades, headband or backwards cap |
| Skip Van Winkle | Nightcap, long beard, sleepy eyes, pyjama bottoms, slides |
| The Leg Day Dodger | Huge flexing upper body, tiny shorts, stick legs |
| Count Benchula | Cape, fangs, widow's peak |
| The Ghost of (exercise) | See-through lifter with a ghost tail instead of legs |
| The Plateaupus | Platypus hat with a bill for a brim, paddle tail |
| The Abdominal Snowman | Shirtless, white body hair, white beard, fur boots |
| Past You | Average build, GYM T-shirt, stopwatch |

- Those parts never appear on other bosses, except common gym gear such as
  dumbbells, tiny shorts and headbands.
- **Colour:** top, bottoms and accent are random hex codes. Outline, shadow and highlight
  are worked out from them. A code is rolled again if it is dull, too close to the skin
  or the other clothes, or fades into the background.
- **Skin and hair** are random human tones, from very light to very dark. Every boss can
  have any of them, so no joke is tied to one skin tone. The Snowman's hair is always white.
- **Same boss all week.** Lifter and week together set the random seed, so a boss does
  not change on refresh, and two lifters facing the same boss see different ones.
- **Poses come from code:** ready (bobbing), hit (flash and tilt), defeated (crossed-out
  eyes, faded, on his side). No extra drawings.

In 2,400 test looks, none was cut off at the edge, no signature part was missing, and no
hat or hair covered the eyes.

## Fighter, loot and titles

Eight bosses repeat after a while. These give a lasting reason to come back. None of
them changes damage, goals or health.

![Starting fighter, with Benchula's cape, with four pieces of gear, and Count Benchula](fighter-preview.png)

*Left to right: starting fighter, after winning Count Benchula's cape, after four wins,
and the Count Benchula who dropped that cape.*

### Fighter

- A pixel lifter from the same parts library stands on the left, facing the week's boss.
- **Starting look:** tank top, shorts and trainers in random colours, with a random human
  skin tone. The player can change skin tone, hair, beard, face shape and build at any
  time, for free. Long hair, ponytail and bun are included, so the fighter need not be a
  guy.

### Loot

- Every win gives one piece of that week's boss's gear, in that boss's exact colours:
  headwear, top, bottoms, shoes, held gear or extra. Skin, face, hair and build are never
  loot. Recovery week wins count the same.
- **First win against a boss** gives the part it is known for:

| Boss | First part |
|---|---|
| The Gymtimidator | His dumbbells or barbell |
| Skip Van Winkle | Nightcap |
| The Leg Day Dodger | Tiny shorts |
| Count Benchula | Cape |
| The Ghost of (exercise) | Ghost tail, worn instead of legs |
| The Plateaupus | Platypus hat |
| The Abdominal Snowman | Fur boots |
| Past You | Stopwatch |

- **Later wins against it** give a random part of that week's boss that you do not have
  yet. If you have them all, you get one in its new colours.
- The week decides the part, so refreshing or syncing again cannot re-roll it.
- One part per slot can be worn, and taken off at any time. Loot is never lost while
  the account is connected.
- **Replayed weeks** give one part in total, from the most recent replayed win. New
  players and judges see loot in the first minute without receiving four parts for
  weeks they never played.
- Once a boss is beaten it cannot be swapped, so the part always matches the boss.

### Titles

Titles count bosses beaten since connecting. Replayed weeks do not count. They never use
sets, weight or points. At most one boss falls per week, also when the next one
comes early, so no one can train more to climb faster.

| Bosses beaten | Title |
|---|---|
| 0 | Rookie |
| 1 | Regular |
| 3 | Spotter |
| 6 | Plate Loader |
| 10 | Iron Veteran |
| 16 | Boss Breaker |
| 26 | Platform Hero |
| 40 | Gym Legend |

## Screens

**First minute.** A judge may connect midweek, so nobody waits for Monday. After
connecting, the game replays the last four finished weeks and applies this week's
workouts to the current boss.

```
YOUR LAST 4 WEEKS
Count Benchula         escaped
The Leg Day Dodger     DEFEATED   you keep: tiny shorts
Past You               DEFEATED
Count Benchula         escaped

NOW FIGHTING: THE LEG DAY DODGER  [Fight]
```

**Fight.**

```
THE LEG DAY DODGER                4 days left
"Nineteen days. I've redecorated."

   [your fighter]          [boss]
   Spotter

Health  ███████░░░   950 / 1410
Armour  ████░░░░░░   5 / 13 leg sets

Thu  Push day     220   critical: Bench 80 kg × 9
Wed  Rest
Tue  Full body    240
Mon  Rest

Armour is halving your damage. Break it and 460 becomes 920.
To win: 8 leg sets and 9 other sets. One workout can do it.

[Swap boss]  [Recovery week]
```

**Fight, after a win.** A box above the stage shows who fell, his last words, his part and
a link to the result, until Monday. The next boss stands on the stage, with "Starts Monday"
instead of the days left.

**Result.** Win or escape, the finishing workout, the part you won with a "Wear it"
button, and a picture the lifter can download and post. It shows the boss, result and
week, and how many gym buddies fell. A win picture also shows the fighter and title. Weights appear only if the
lifter turns them on. Nothing is posted automatically.

**Trophy shelf.** Bosses beaten, with dates. Each shows its part and those of that week's
gym buddies, to wear or take off, plus your title and how many wins the next one needs.
Parts from weeks without a win have their own list below.

**Demo.** A made-up lifter's fight, playable without a Hevy account. It goes on until Sunday
after a win, so the next boss arrives. Parts are forgotten when the page closes.

## How it works

- **Platform:** mobile-first web app, no install. Nuxt (Vue, TypeScript), Tailwind,
  Postgres, hosted on Railway.
- **Permissions:** `read-workout` and `read-exercise` only. The game cannot change
  anything in Hevy.
- **New workout:** Hevy calls our webhook. We check the signature, reply 200 at once,
  then fetch the workout and recalculate.
- **Edits and deletions:** the webhook only covers new workouts, so we also read
  `/v1/workouts/events` when the lifter opens the game, every 2 minutes while it stays
  in view, and once a day.
- **Damage is always recalculated from workouts, never added up.** Repeated
  webhooks, edits and deletions therefore cannot corrupt a fight.
- **Late logging:** a finished week can still turn into a win for 48 hours. A win is
  never taken back.
- **History:** 16 weeks, enough to replay the last four weeks properly. Hevy returns 10
  workouts per request, so about 4 to 10 requests, plus one per 100 exercises for the exercise list. Hevy allows our server 1,000 requests
  per 5 minutes, so new sign-ups wait in a queue if a post goes viral.
- **Tokens:** kept on the server, encrypted. Each refresh token works once, so only
  one refresh per lifter runs at a time.
- **Units:** weights arrive in kg. A kg/lb switch in the game avoids asking for the
  profile permission.

### When things go wrong

| Problem | What the lifter sees |
|---|---|
| Hevy is down or rate limits us | Last known fight, with "updated 2 hours ago". We retry later. |
| Access ended in Hevy, or a sign-in token was lost | "Connect again" page. Reconnecting within 7 days restores everything, then it is deleted. |
| Exercise has no usable muscle group | Normal damage, never a weak spot |
| No workouts at all | The Gymtimidator, with a link to the demo |

## Privacy and Hevy's terms

- Before connecting, a plain page says what is read, why, and how to disconnect.
- A public privacy notice covers purpose, legal basis, retention and deletion.
- Workouts older than 16 weeks are deleted. Boss results stay while connected.
- Disconnecting deletes everything, including fighter, loot and trophies. The daily check catches
  access revoked inside Hevy; that data is deleted after 7 days, in case it was a fault
  rather than a goodbye.
- No comparison between users, not even anonymous. Hevy's terms forbid it.
- No body measurements, ads, data sales or AI training.
- The page says it is independent of Hevy, and Hevy's logo is not in ours.

## Not in this version

Leaderboards, crews, chat, changing routines, native apps, payments, email.

Never: experience points, daily streaks, losing items, paid loot.

Possible later:

- A page showing all boss parts, collected and missing, and special lines for rematches.
- Friend profiles, only if Hevy approves. Private by default, opened by a link the player
  shares. Shows fighter, title, bosses beaten and a chosen nickname. Never weights,
  workouts, missed days or lost fights. No directory and no ranking.

## Testing

- Every damage rule gets automated tests with fixed workouts and expected numbers.
- The simulation becomes a test: junk volume must never win more than 10 percentage
  points above a usual week.
- The same seed must always give the same boss, and signature parts must always appear.
- A win gives exactly one part and so does each gym buddy, however often data is synced. Wearing parts never changes
  a score.
- Webhooks are tested for bad signatures, repeats and arriving out of order.
- You and up to 5 testers play on real Hevy accounts before submission.

## Dates

| By | Done |
|---|---|
| 27 December | Playable on your account with bosses 1, 3, 4 and 8 |
| 31 December | Testers connected, privacy pages live, integration review requested |
| 8 January | All bosses, share picture, demo, numbers tuned on testers' weeks |
| 14 January | Submitted: live link, repo, three screenshots, testing instructions |
| 16 January | Entries close. Two days spare. |

The parts are already drawn in the sampler, so the dates hold.
If time runs short, cut in this order: Plateaupus, Ghost, Abdominal Snowman. The trophy
shelf left this list because loot is worn there. Never cut: demo, first-minute replay, privacy pages.

First stretch goal: phone notifications for a new boss and after each hit.

## What only you can do

1. Create the OAuth app at developers.hevy.com, before the storage task (plan, Task 9).
   Doing so accepts Hevy's terms.
2. Put the client secret into hosting yourself, not into chat.
3. Find at most 5 testers. Only 10 accounts can connect before approval, and judges need
   the rest. Until then, connecting needs an invite code.
4. Submit the entry. You must be 18 or older.
5. Ask Hevy (Discord or by email):
   - Do judges' accounts count towards the 10, and does disconnecting free a slot?
   - How long does integration review take, and can it start before the final entry?
     Work added after submission is not judged.
   - Is Hevy Pro needed to keep the app running afterwards? The rules waive it during
     the competition, but the developer terms require it.
   - Is a result picture that the lifter downloads and posts themselves acceptable?
   - May players opt in to share a profile with friends (see "Possible later")? Clause 5
     limits display to the authorising user unless you approve and the user agrees.

## Decisions I made for you

Tell me if any are wrong.

- Name, boss names and order, and every number above.
- Web app instead of phone app, so judges can start from a link.
- Nuxt and Railway, guessed from the tools you have installed. Railway may cost money.
- Losing has no penalty.
- Title names and numbers, how loot is picked, one part from replayed weeks, and the
  fighter's starting look.
- Signature parts stay fixed per boss, and bad colour mixes are rolled again.
- Skin and hair use human tones, not random hex codes. The sampler shows both.
- The sampler is a throwaway. Its part drawings are the starting point, but the game's
  version is rebuilt with tests.
