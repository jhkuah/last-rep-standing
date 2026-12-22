# Gym tour and weekly dares: short design

Approved in conversation on 22 December 2026 ("Build both"). Adds to
[the boss fight design](../../../boss-fight-design.md).

## Why

Every week looked the same: one wall, eight bosses in rotation, and a title that is only a
word. The tour gives a road for months. The dares make each week different. Neither may pay
people for training more, heavier or more often.

## Gym tour

Seven gyms, on the same counts of beaten bosses as the titles, so progress carries over.

| Gym | Cleared at | Title | Owner | He leaves |
|---|---|---|---|---|
| Garage gym | 1 win | Regular | none, it is yours | the boss's own part |
| Basement gym | 3 | Spotter | Damp Dennis | rubber boots |
| Hotel gym | 6 | Plate Loader | Manager Marcel | bathrobe |
| 24-hour gym | 10 | Iron Veteran | Contract Colin | clipboard |
| Iron gym | 16 | Boss Breaker | Iron Ivan | steel chains |
| Beach gym | 26 | Platform Hero | Sunny Sandro | flowery shorts |
| Arena | 40 | Gym Legend | The Champ | crown |

- Each gym has its own room behind the fight, its own crowd of gym buddies with their own
  names and dress, and its own dare prizes.
- **The win that clears a gym is always against its owner.** He has his own look, lines and
  prize. Health, armour and weak spot are worked out as for any boss, and the screen says
  whom he fights like. He leaves his part each time he is beaten, which is once.
- If he gets away he is there again next week, looking the same. No win is ever lost.
- After 40 wins the road ends. The arena stays, with ordinary bosses.
- **The garage has no owner.** One win clears it, so its owner would be everyone's first
  boss, and the first boss is the one that shows a new player that the game knows their
  training.

**How:** nothing new is stored. The gym and the owner follow from how many bosses had fallen
before a fight, in the order in which they fell. A win that comes in late can therefore turn
the boss on stage into the owner, but never changes a fight that is over.

## Weekly dares

One dare a week, from an eighth gym buddy who does not fight. He is wearing what you can win.

| Dare | Done when | Given to |
|---|---|---|
| Rest | two days in a row without a workout, once both are over | those who rarely take two; anyone still new |
| Come back | one set of an exercise not done for 28 days | those who did it at least 3 times before |
| Warm up | one workout with a warm-up set before every lift of 8 reps or fewer | those who log none |
| Go light | one set below the usual weight with 3 more reps than usual | those who have not done so in 28 days |
| Quiet muscle | 2 sets for the muscle done least in 28 days | those with one muscle at under half of the average |

- Picked by chance from those that fit, not the same kind twice in a row. Muscles left out
  never come up, nor does the weak spot of the week's boss.
- Never heavier, never more sets than usual, never more days.
- Two prizes for each gym, 14 in all, that no boss or buddy wears. First what you do not have
  from this gym, then from earlier ones, then any of them in new colours.
- One swap a week. The prize stays, so swapping is not a way to choose it.
- Missing it costs nothing and nothing is said about it. A new one comes on Monday.
- A dare does not count for titles or gyms and does no damage.
- A dare that is done stays done, also when the workout is deleted.
- The dare is this week's until Sunday, also when the next boss is already here.

**How:** the dare is stored with the week's fight (three new columns), so it does not change
when workouts do. Its prize goes to the parts table as buddy number 8. Rest is only believed
up to the last time we read Hevy, so a silent connection is never taken for a rest day.

## Approaches

- **Owner as a ninth kind of boss**, with his own rule for health and weak spot: more to
  balance, and he would not be about your training. Not chosen.
- **Storing the gym with each fight:** easy to read, but a late win could then clear a gym
  without its owner. Not chosen.
- **Points for dares:** they need a shop and pay for doing more. Not chosen, as agreed.

## Screens

- **Fight:** the room behind the fighters. The gym's name under the boss's, or "Owner of the
  basement gym. Fights like The Leg Day Dodger." Below the health and armour one row of seven
  small rooms with what comes next, and one box for the dare.
- **Box after a win:** says when a gym was cleared and which comes next.
- **Trophies:** the whole tour as a list. **Result and picture:** the gym's room, and that it
  was cleared.
- **Demo:** starts in the garage, moves to the basement with the first win, and has the rest
  dare, which its "Rest a day" button can do.
