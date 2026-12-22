# Gym buddies: short design

Adds to [the main design](../../../boss-fight-design.md). Status: approved and built 22 December 2026.

## Why

Every workout should be fun, not only the one that beats the boss. Today a workout ends something
only when the boss falls, which is at most once a week. After that, workouts hit nobody.

## Approaches

| Approach | Verdict |
|---|---|
| Buddies arrive only after the boss is beaten | Chosen first. The simulation showed that people who aim for the weak spot usually win in their last workout, so only 4 to 10% of workouts would ever meet a buddy. |
| **A buddy in every workout, all week** | **Proposed.** Same buddies, but always there, next to the boss. |
| A second full boss after a win | Too few days left to beat him. A win would often turn into a loss. |
| Keep hitting the beaten boss | He is already down, so there is nothing at stake. |

## How it plays

- One of the boss's gym buddies is always there: a random gym guy from the parts library, in random colours, with a
  made-up name.
- Every workout hits the boss and the buddy at the same time, with the same sets. No extra training is needed.
- A buddy has no armour and no weak spot of his own. He takes the workout's full damage, before the boss's armour halves it.
- His health is 75% of one usual workout: (daily set limit - 2) x 20 x 0.75. For someone who usually does 15 sets,
  that is 225. Recovery week halves it. Someone with no workouts yet gets 180.
- A short workout does not lose. The damage stays, and the next workout finishes him.
- Beat him and he hands over one piece of his outfit. The next buddy comes on the next training day, so at most one
  falls per day. The daily set limit stays.
- When the boss falls, buddies keep coming until Sunday, now with lines about their beaten friend.
- On Monday a new week starts with a new buddy. One left standing just goes home. There is no loss screen.

## What it looks like

```
┌─────────────────────────────────┐
│ The Leg Day Dodger   5 days left│
│      (fighter)       (boss)     │
├─────────────────────────────────┤
│ Health  625 / 1365   Broken 9/9 │
├─────────────────────────────────┤
│ (buddy)  Kev from Curls         │
│          "You'll have to get    │
│           past me first."       │
│          Health 45 / 225        │
│          3 more sets beat him.  │
├─────────────────────────────────┤
│ Wed  Short push day         180 │
│ Tue  Rest                       │
│ Mon  Leg day                560 │
│      Beat Big Trev. His cap is  │
│      yours.          [Wear it]  │
└─────────────────────────────────┘
```

## What stays the same

- The weekly boss, his health, armour, weak spot and the win rates.
- Titles count bosses only, so training more days does not climb faster.
- Parts a boss is known for (cape, nightcap, tiny shorts, dumbbells and so on) still come only from that boss.
- Loot never changes damage. Nothing is ever lost. No streaks, no points, and no running total of buddies.

## Where it appears

- **Fight page:** the buddy's own box, and a line in the day list when one falls.
- **Trophies:** each week shows its boss and the parts from his buddies. Parts from weeks without a win have their
  own list below, or they could not be worn (added while building).
- **Shared picture:** "and 2 of his gym buddies" under the boss's name.
- **Demo:** the same, so visitors and judges meet a buddy with their first choice.
- **Replayed weeks:** no buddies. They stay a short look back.

## Simulated results

Share of workouts that beat someone. Made-up lifters with sessions of varying size.

| Lifter | Today, aiming for the weak spot | With buddies | Buddies a week |
|---|---|---|---|
| Beginner, 3 full body | 30% | 96% | 2.5 |
| Casual, 2 a week | 46% | 98% | 1.6 |
| 4 upper/lower | 21% | 90% | 3.3 |
| 5 light on legs | 20% | 90% | 4.0 |
| 6 push/pull/legs | 13% | 88% | 4.8 |
| 2 a week, one leg day | 44% | 96% | 1.6 |
| Irregular, one leg day | 53% | 98% | 1.1 |

At 60% health almost nothing survives a workout (92 to 100%). At 90% a normal day fails too often (79 to 93%).

## Left to the builder

- Buddies are worked out from the workouts each time, like the boss's damage. Only the parts won are stored, so
  editing or deleting a workout cannot take one back.
- About 30 names and 20 lines, checked for the same tone as the bosses: never about skipping, body size or real people.
- Tests come first. The balance test also checks that a usual workout beats a buddy at least 80% of the time.
