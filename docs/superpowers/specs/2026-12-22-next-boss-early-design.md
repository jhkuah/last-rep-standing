# The next boss comes at once: short design

Adds to [the main design](../../../boss-fight-design.md). Status: approved 22 December 2026.

## Why

A beaten boss stayed down until Monday. In a strong week that left days with nothing to win but gym buddies, just when
someone feels like going on.

## Approaches

| Approach | Verdict |
|---|---|
| A second boss with the same Sunday deadline | Too few days left. A win would often turn into a loss. |
| As many bosses as someone can beat | Rewards skipping rest days, and titles would go to whoever trains most. |
| **The next week's boss walks in early** | **Chosen.** His deadline is the Sunday after, so early workouts can only help. |

## How it plays

- When the boss falls, next week's boss takes his place at once. He is picked from what the lifter logged up to that day.
- Workouts after the winning one hit him already. This head start takes at most a quarter of his health, so he cannot
  fall before Monday and it stays one boss a week.
- His armour and goal count from Monday. The head start is not halved.
- From Monday his week is a normal one, with the head start already taken off.
- Swap boss, Recovery week and leaving out a muscle work on him from the moment he arrives. The swap and the Recovery
  week are the ones of his week.
- Gym buddies, loot, titles and the daily set limit stay as they are. Resting after a win costs nothing.
- Weeks from before someone connected bring no one early.

## Why a quarter

The approved idea was half. Simulated lifters who ignored the weak spot then won 38 to 79% of the weeks after a head
start, so armour no longer meant anything. Five lifter types, 40 lifters each, 16 weeks each, always aiming for the goal
before:

| Head start, at most | Ignores weak spot, week after a head start | Ignores weak spot, all weeks | Aims for it, all weeks |
|---|---|---|---|
| None | 2–27% | 10–20% | 75–95% |
| Half of his health | 38–79% | 19–30% | 77–97% |
| **A quarter** | 18–56% | 14–21% | 76–97% |
| A fifth | 8–48% | 14–20% | 76–97% |

One normal workout usually fills a quarter, so a second or third one before Monday gains nothing. 7 to 33% of weeks
began with a head start.

## What it looks like

The new boss stands on the stage, with "Starts Monday" in place of the days left. Above him, a box shows who was just
beaten, his last words, his part and the link to the result. It stays until Monday. In the list of days, workouts after
the win show what they took off the new boss.

The demo goes on after a win until its Sunday, so visitors see the next boss arrive.

## Left to the builder

- No database change: the moment he arrived is kept with the rest of his fight.
- What a head start did is worked out from the workouts each time, like all damage.
- Sentences for the days before Monday never ask for more training.
