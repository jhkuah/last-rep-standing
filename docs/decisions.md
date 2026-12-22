# Decisions made while building

The plan left these open, or was wrong. Each line gives the decision, the reason, and what it costs if the decision is wrong.

## Before the first task

- work in the session folder on a branch, no extra worktree — repository is brand new with nothing to isolate from — cost if wrong: none, main holds only the documents.

## Task 1

- added tsconfig.json, tsconfig.tests.json, app/pages/index.vue placeholder and app/assets/main.css — Nuxt cannot type check or build without them; Task 8 and 11 fill the two app files — cost if wrong: none.

## Task 3

- critical hits on bodyweight, assisted and timed sets compare with the closest load used that is not heavier — the design says "more reps at the same or more added weight" but not against which earlier set — cost if wrong: a few critical hits (+60 each, max 2 a day) appear or go missing.
- a weighted set logged without a weight deals nothing once the exercise has a recent best — it cannot show it was at least half as strong — cost if wrong: a lifter who forgot to type a weight loses 20 damage per set until they fix it in Hevy.
- a workout with no working sets earns no rest bonus and is not a training day — otherwise empty workouts could break the "log your usual workouts" armour — cost if wrong: a cardio session under 10 minutes does not count.

## Task 4

- "usual" workouts and workout size are counted per training day, not per entry — the set limit is per day, so split sessions would otherwise shrink it — cost if wrong: none for single-session lifters.
- cardio does not count when working out muscle shares — running would otherwise summon the Leg Day Dodger — cost if wrong: Dodger appears slightly less for runners.
- a lifter with no workouts gets a daily limit of 20 sets — the design gives no number — cost if wrong: first fight slightly easier or harder.
- balance test plays the bosses each lifter would really meet and follows the shown goal, instead of the plan's fixed muscle per lifter — the old way tested fights that never happen — cost if wrong: win rates in the design are off; testers' weeks will show it.
- "sets after 26 weeks / sets before" replaced by "still wins 65% of fights after 13 to 26 weeks of aiming, adding no sets" — simulated lifters never add sets, so the ratio only measured missed workouts — cost if wrong: volume creep is not measured directly.
- goal maximum stays 16 — raising it to 20 cut free Benchula wins only from 67% to 40% and asks for more volume — cost if wrong: high-volume lifters win that fight without trying.

## Task 7

- the Snowman's chest fur is never loot — the design says hair is never loot, but the plan lists tops as gear — cost if wrong: one part fewer to win.
- fighter's clothes are rolled against the skin tone the player picks — a fixed outfit could vanish on some tones — cost if wrong: changing skin can change outfit colours.

## Task 8

- browser tests use the installed Google Chrome with an empty profile instead of downloading Playwright's own browser — avoids a download nobody asked for — a machine without Chrome must install it before `npm run e2e`.
- "Rest a day" and "Start again" added to the demo — without them a visitor cannot see an escape or replay — two extra buttons.
- hint turns surplus "other sets" into weak-spot sets when days run out, and says the boss will probably get away when no plan fits — never promise what cannot be done — hint may be a little pessimistic because it ignores critical hits and rest bonuses.
- DayScore gained `sets` (weak and other sets that count that day) — the hint needs today's remaining room — none.

## Task 9

- DATABASE_URL may be empty only when PUBLIC_URL is a localhost address — a hosted server loses local files with each version, so a missing database must stop the start — none.
- HEVY_API_BASE or HEVY_AUTH_BASE set to a non-local address stops the start instead of being ignored — louder is safer for a setting that decides where secrets go — none.
- `unauthorized_client` is treated like `invalid_client` (our app's fault, nobody loses data) — same meaning for the lifter — none: real Hevy answers `invalid_grant` for revoked access (checked 22 December 2026).
- a request refused twice with 401, even with new tokens, means connecting again — the alternative is retrying forever — deletion still waits 7 days.
- notes, descriptions and routine ids are not stored (StoredWorkout) — the game does not use them — none.
- added LifterGoneError for a lifter who disconnects during a request — Task 10 needs it — none.

## Task 10

- handleWebhook returns { status, work } instead of only the status — the route can reply first and the workout id is kept for the work after — none.
- every sync also reads recent workouts (3 days, or back to a day before the last sync) — Hevy does not say whether new workouts appear in events — one extra request per sync.
- new column sync_failed_at drives `stale` — the listed columns could not tell a failed try from a waiting one — none.
- the 48-hour limit compares when Hevy saved the workout (created_at), and fights are settled once more after it — a workout saved in time still counts if our server or Hevy was down — if Hevy's created_at is not the saving time, very late workouts may count.
- replayed weeks are settled once, when connecting — they are a look back, not live fights — a workout logged for last week right after connecting does not change that replay.
- after a failed sync the next try is 1 minute later without data and 5 minutes later with it; after access ended, once a day — "keeps trying" had no numbers — none.
- opening the game on a new week creates that week's fight from stored workouts — otherwise Monday would show last week until the next sync — workouts deleted in the last hours may still shape that boss.

## Task 11

- a failed first sync is tried again after 10 seconds (was 1 minute) — the lifter is looking at the loading page — a few more requests while Hevy is down.
- opening the game while a sync waits after a failure does not start another one — protects the request limit shared by all lifters — a page opened then shows older data for up to 5 minutes.
- every state-changing request without an Origin header is refused, not only a foreign one — all current browsers send it — a very old browser could not change anything.
- welcome page and GameGate built here instead of Task 12 — connecting had to land somewhere testable — none.
- each browser-test worker runs its own built server and fake Hevy — tests run at the same time without sharing data — none.
- security headers added (content policy, no framing) — the plan named none — inline scripts stay allowed because Nuxt needs them.
- a session lasts 180 days — the plan gave no length — someone with access to an unlocked device stays signed in that long.

## Task 12

- weights are also removed from names the lifter wrote ("100kg day") unless "Show weights" is on — the plan only named our own weights — an unusual way of writing a weight could still show.
- a win's picture says "I beat Past Me" where the game says "Past You" — the lifter is the one posting it — none.
- someone with too little history gets a short note instead of four escaped weeks — four losses they never fought read as blame — none.
- while a change is on its way, answers to older requests are not shown and the game is read again — otherwise a slow sync undoes the change on screen — one extra request in that case.
- the picture shows this site's address — it is how others find the game — none.

## Task 13

- README.md and railway.json written before the hosting go-ahead — they need nothing from the user — small changes possible after the first deploy.

## After the first real account

- exercises missing from Hevy's list are asked for one by one — a real account had a custom chest exercise that Hevy leaves out of its list but still returns by name — a few more requests the first time.
- a boss may fall in a single workout for someone who trains twice a week or less (9 to 31% of simulated weeks when aiming, never for those who train more) — more health would stop that but cut the wins of irregular lifters from 54% to 28% — some short weeks with nothing left to beat.

## Gym buddies

- the box shows the buddy who just fell and the next one together, until another workout is logged — someone who opens the game the next morning still sees the win — a slightly longer page.
- buddies never hand out the part a boss is known for, dumbbells and barbell included — those stay a boss's prize — fewer different things in buddies' hands.
- workouts from earlier in the week you connect count for buddies too, as they do for the boss — someone who connects on a Friday can start with several parts — none.
- a week the boss got away still shows its buddies on the picture ("But I beat 2 of his gym buddies") — a loss with something to show — none.
- on wide screens the boss stays in view beside the longer panel — he had slipped below the fold — none.
- the upgrade adds a column to the parts table and widens its key; the generated steps were in an order that fails and were corrected by hand — a test runs the upgrade on a database with an old part in it — generating it again would bring the wrong order back.

## Quality check on 22 December

- a page left open reads the stored game every 20 seconds while it is in view — someone with the game on a laptop and Hevy on a phone saw nothing happen — one small request to our own server each time, none to Hevy. (Changed on 23 December, see the end.)
- the invite code ignores capitals — a judge who types it differently was refused without a reason — a code is slightly easier to guess, which only costs account slots.
- settings show a choice at once and take it back if it was not saved, as the fighter's look already did — ticking two muscles quickly on a slow connection lost the first one — none.

## The next boss comes at once

- a head start takes at most a quarter of his health, not half as first proposed — at half, simulated lifters who ignored his weak spot won 58% of the weeks after a head start, so armour meant little; at a quarter it is under 35% — one normal workout usually fills it, and more before Monday gains nothing on him.
- the days and the gym buddies on the fight page stay this week's while the next boss is on stage — the week is not over — his own damage is shown only in his health bar and next to the workouts that hit him.
- he is picked from what was logged up to the day he comes, and that half week does not count as a usual one — otherwise a short week would make him too weak — someone in their third week meets the Gymtimidator once more.
- Swap boss, Recovery week and leaving out a muscle work on him before Monday — after a win there was nothing left to change — using one early uses it for his week.
- someone who had already won this week when this went live gets the next boss when they open the game.
- his fall is shown in the box, not on stage — the next one is already there — the hit animation of the winning workout is not seen.

## Gym tour and weekly dares

- the garage has no owner, although every gym was to have one — its last win is also everyone's first, and the first boss should be the one picked from your training — one owner fewer.
- an owner has the health, armour and weak spot of the boss that week would have had, and the page says whom he fights like — the balance stays as tested — his fight differs from others only in looks, words and prize.
- gym and owner are worked out from the wins, not stored — a win that comes in late can turn the boss on stage into the owner, but never changes a fight that is over — someone may see the boss change his face, with the same health left.
- weeks from before someone connected are practice in the garage — titles do not count them either — none.
- someone new gets the rest dare for as long as we know fewer than 3 weeks of theirs — we cannot say what is usual yet — the same dare up to three times.
- a dare can be done already when it appears, if someone connects in the middle of a week — the days before count for the boss and buddies too — a first prize for nothing.
- a day without workouts counts only up to the last time we could read Hevy — a broken connection would otherwise look like rest — someone who does not open the game gets the prize at the next visit, up to two days after Sunday.
- when both prizes of a gym are won, dares give what was missed in earlier gyms, then known ones in new colours — the arena goes on for as long as someone plays — three gold prizes have only one look and are not given twice.
- the upgrade only adds three columns to the fights table; fights that are open get their dare at the next visit — nothing to convert — none.

## Small things left for later

- a custom exercise whose muscle is changed in Hevy keeps its old muscle here until another unknown exercise makes us read the list again.
- the content policy allows forms to go to any localhost port, which only tests and local development need.
- leaving the page within moments of several quick look changes can lose the last one.
- npm reports 10 warnings in packages used only for building; none is in the built server. The offered fix downgrades Nuxt.
- unknown addresses and server faults show Nuxt's plain error page.
- ten slow key refreshes at once could hold every database connection for up to 10 seconds.
- leaving a muscle out and putting it back gives a new boss without using the weekly swap.
- the invite code is part of a web address when connecting, so it can appear in browser history and the host's request log.
- look changes made in the same instant, faster than the screen redraws, keep only the last one. Nobody can tap that fast.
- next to a long part name on a phone, the "Wear it" button moves to its own line.

## First days live

- a page left in view also asks Hevy for edits and deletions, at most every 2 minutes — Hevy reports only new workouts, so a deleted one kept counting until the lifter came back to the page — about one request to Hevy per open page every 2 minutes; some 360 pages in view at once would use up the 900 requests we allow ourselves in 5 minutes, and reads would then wait their turn.
- on the picture to share, whoever stands shrinks in whole pixel steps when there are many lines above — after a cleared gym the fighter's head hid "Title" and "Critical hit" — he is a little smaller on the biggest wins.
