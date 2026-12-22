# Weekly Boss Fight Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build "Last Rep Standing", a web game where each week's Hevy workouts fight a boss made from the lifter's own training habits, with loot to wear for each win, and enter it in Hevy Labs.

**Architecture:** All game rules are pure functions in `shared/game`, used by the server, the demo page and the tests. The server stores workouts and recalculates every fight from them, so repeated or late data cannot corrupt a result. Hevy access sits behind one client module that a fake server replaces in tests.

**Tech Stack:** Node 24.24, Nuxt 4.7 (Vue 3, TypeScript), Tailwind 4 through `@tailwindcss/vite`, Drizzle 0.45 with `pg` in production and PGlite in development and tests, Vitest 5, Playwright 1.66, Railway.

**Spec:** `boss-fight-design.md` (core approved 22 December 2026; fighter, loot and titles kept in scope the same day, review D1). Art reference: `boss-parts/index.html`.

## Global Constraints

- Entries close 16 January 2027, 23:59 PST. Target submission: 14 January.
- Node `>=24.15` is required by Nuxt 4.7. Pin 24.24.0 for this project with Volta; do not change the machine default.
- Scopes: `read-workout` and `read-exercise` only. No request may write to Hevy.
- No AI provider, analytics or ad script. Fonts are self-hosted (`@fontsource/pixelify-sans`, `@fontsource/dm-sans`).
- No query, page or log compares or combines lifters.
- Fighter, loot and titles never affect `scoreWeek`, `createFight` or `RULES`. No experience points, daily streaks, lost items or paid loot.
- Copy says "no leg sets logged", never "you skipped". Loss text never blames.
- The site states it is independent of Hevy. Hevy's logo appears nowhere.
- Secrets live only in environment variables. Never log tokens, codes, secrets or workout contents.
- State-changing routes reject requests whose `Origin` is not `PUBLIC_URL`. The webhook is the exception; it uses its signature.
- Weights are stored in kg and converted only for display.
- `shared/` imports nothing from `server/` or `app/`, and never calls `Date.now()` or `Math.random()`. Time and seeds are arguments.
- Every list with one entry per boss (names, lines, signature parts, first loot) is typed `Record<BossId, ...>`, so a missing boss fails the type check.
- Commit after each task. End commit messages with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. **One gym visit logged as two workouts.** The set limit and critical-hit limit apply per calendar day, so splitting a session earns nothing extra. (Task 3)
2. **Sunday 23:30 workouts and clock changes.** A workout belongs to the week of its local start time, including in weeks with 23- or 25-hour days. (Task 1)
3. **Strange logs.** Missing reps, zero weight, a workout dated in the future or a five-hour cardio entry must not crash or win a fight. (Tasks 2 and 3)
4. **Connecting badly.** Declining, pressing back, refreshing the callback or connecting twice ends on a helpful page and one lifter record. (Task 11)
5. **Leaving out the muscle you are fighting over.** The boss changes at once and the weekly swap is not used up. (Task 10)

## Decisions this plan adds to the spec

| Gap in the spec | Decision |
|---|---|
| Weeks with no workouts would drag medians to zero | Medians use only weeks with at least one workout |
| Very light history gives almost no health | Health is never below 240 |
| "No new best" for the Plateaupus | The earliest of its sessions in the 42 days is still at least as strong as every later one. Weighted exercises only. |
| Goal and health could shift if old workouts are edited | Both are fixed when the fight is created. Damage is always recalculated. |
| Lifter travels mid-week | Each fight keeps the time zone it started with |
| Hevy does not document its error for revoked access | Any 400/401 when refreshing, `invalid_grant` included, shows "Connect again". Reconnecting within 7 days restores everything; after that the lifter is deleted. `invalid_client` deletes nothing, because it means our secret is wrong. (Review D5) |
| Hevy's documented exercise types differ from its catalogue | Checked 22 December 2026: built-in exercises use `bodyweight_weighted`, `bodyweight_assisted` and `short_distance_weight`. The documented names `bodyweight_reps` and `bodyweight_assisted_reps` are accepted too. |
| Order of `/v1/workouts` is not documented | Reading stops early only on a page that itself runs from new to old, so either order works. Checked on real Hevy 22 December 2026: newest first. |
| New workouts may not appear in `/v1/workouts/events` | Checked on real Hevy 22 December 2026: they do. Every sync still reads workouts that started in the last 3 days, because Hevy does not promise it. |
| Hevy does not document what a used or revoked refresh token answers | Checked on real Hevy 22 December 2026: both give `400 invalid_grant`, so they cannot be told apart and waiting 7 days before deleting is right. Using a token twice does not end the newer one. |

## File map

| Path | Responsibility |
|---|---|
| `shared/game/types.ts`, `rules.ts` | Types and every number in the rules |
| `shared/game/calendar.ts` | Weeks and days in a time zone |
| `shared/game/read-hevy.ts` | Hevy JSON to game workouts |
| `shared/game/score.ts` | Damage, armour, win |
| `shared/game/habits.ts` | Medians, usual sets, bests |
| `shared/game/bosses.ts` | Choosing a boss, building its fight |
| `shared/game/lines.ts` | What bosses say |
| `shared/game/rewards.ts` | Loot, titles, dressing the fighter |
| `shared/art/{layer,parts,look,render}.ts` | Pixel figures for bosses and fighter |
| `server/db/{schema,client}.ts` | Tables, connection, migrations |
| `server/lib/{config,secrets,hevy,sync,fights,webhook,worker}.ts` | Server logic, each testable without HTTP |
| `server/api/**`, `server/routes/oauth/callback.get.ts` | Thin handlers |
| `app/components/*`, `app/pages/*` | Screens |
| `scripts/check-hevy.mjs` | One-off, read-only check of real Hevy behaviour |
| `tests/**` | Mirrors the above, plus `tests/fake-hevy.ts` |

---

### Task 1: Project and calendar

**Files:** Create `package.json`, `nuxt.config.ts`, `vitest.config.ts`, `.gitignore`, `.env.example`, `shared/game/calendar.ts`. Test `tests/game/calendar.test.ts`.

**Interfaces — Produces:**
- `localDay(iso: string, timeZone: string): string` returns `YYYY-MM-DD`
- `weekStartOf(day: string): string` returns that week's Monday
- `addDays(day: string, n: number): string`, `daysBetween(a: string, b: string): number`
- `weekEndsAt(weekStart: string, timeZone: string): Date`, the instant the next Monday begins

- [ ] **Step 1: Set up the project.** `git init`, `volta pin node@24.24.0`, Nuxt 4 with TypeScript strict, Tailwind and Vitest. Scripts: `dev`, `build`, `test` (`vitest run`), `typecheck` (`nuxt typecheck`), `e2e`. `.gitignore` covers `.env`, `.data`, `.nuxt`, `.output`, `.gstack`.
- [ ] **Step 2: Write failing tests**

```ts
expect(localDay('2026-12-27T22:30:00Z', 'Europe/Madrid')).toBe('2026-12-27')
expect(localDay('2026-12-27T23:30:00Z', 'Europe/Madrid')).toBe('2026-12-28')
expect(localDay('2026-12-28T03:00:00Z', 'America/New_York')).toBe('2026-12-27')
expect(weekStartOf('2026-12-27')).toBe('2026-12-21')
expect(weekStartOf('2026-12-28')).toBe('2026-12-28')
expect(weekEndsAt('2026-12-21', 'Europe/Madrid').toISOString()).toBe('2026-12-27T23:00:00.000Z')
// clocks go forward on Sunday 28 March 2027 in Madrid
expect(weekEndsAt('2027-03-22', 'Europe/Madrid').toISOString()).toBe('2027-03-28T22:00:00.000Z')
```

- [ ] **Step 3:** Run `npm test`. Expected: FAIL, module not found.
- [ ] **Step 4:** Implement with `Intl.DateTimeFormat`; no date library.
- [ ] **Step 5:** Run `npm test && npm run typecheck && npm run build`. Expected: all pass.
- [ ] **Step 6:** Commit `feat: project setup and week calendar`.

### Task 2: Read Hevy workouts

**Files:** Create `shared/game/types.ts`, `shared/game/read-hevy.ts`. Test `tests/game/read-hevy.test.ts`, `tests/helpers.ts`.

**Interfaces — Produces:**

```ts
type MuscleGroup = 'legs' | 'back' | 'chest' | 'shoulders' | 'arms' | 'core' | 'other'
type ExerciseKind = 'weighted' | 'bodyweight' | 'assisted' | 'timed' | 'cardio' | 'other'
interface GameSet { kg: number | null; reps: number | null; seconds: number | null }
interface GameExercise { templateId: string; title: string; group: MuscleGroup; kind: ExerciseKind; sets: GameSet[] }
interface GameWorkout { id: string; title: string; startedAt: string; exercises: GameExercise[] }
interface TemplateInfo { id: string; group: MuscleGroup; kind: ExerciseKind }
```

- `readTemplate(t: HevyTemplate): TemplateInfo`
- `readWorkout(w: HevyWorkout, templates: Map<string, TemplateInfo>): GameWorkout`
- Test helpers: `ex(title, group, count, { kg = 50, reps = 8, kind = 'weighted' }?)` and `workout('2026-12-22T18:00', exercises, timeZone = 'Europe/Madrid')`

Group mapping: legs = quadriceps, hamstrings, glutes, calves, abductors, adductors. Back = lats, upper_back, lower_back, traps. Arms = biceps, triceps, forearms. Core = abdominals. Chest and shoulders map to themselves. Everything else, or an unknown template, is `other`.

Kind mapping: `weight_reps` weighted; `reps_only` and `bodyweight_reps` bodyweight; `bodyweight_assisted_reps` assisted; `duration` and `weight_duration` timed; `distance_duration`, or muscle group `cardio`, cardio; anything else `other`.

- [ ] **Step 1: Write failing tests**
  - warm-up sets are dropped; `normal`, `failure` and `dropset` are kept
  - a set with no reps, duration or distance is dropped
  - cardio of 1,900 seconds becomes 3 sets; 5 hours also becomes 3; 599 seconds becomes 0
  - unknown template gives `group: 'other', kind: 'other'` and does not throw
  - `weight_kg: null` on a `weight_reps` set keeps the set with `kg: null`
- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement. **Step 4:** Run and see them pass.
- [ ] **Step 5:** Commit `feat: read Hevy workouts into game form`.

### Task 3: Score a week

**Files:** Create `shared/game/rules.ts`, `shared/game/score.ts`. Test `tests/game/score.test.ts`.

**Interfaces — Consumes:** Tasks 1 and 2. **Produces:**

```ts
// rules.ts
export const RULES = { set: 20, weakSet: 40, crit: 60, critsPerDay: 2, fresh: 20, limitExtra: 2,
  bestWindowDays: 28, floor: 0.5, recoveryFloor: 0.3, goalExtra: 3, goalMin: 4, goalMax: 16,
  health: 0.75, winkleHealth: 0.5, recoveryHealth: 0.5, minHealth: 240, emptyHealth: 480, recoveryEvery: 4 } as const

// types.ts
type BossId = 'gymtimidator' | 'winkle' | 'dodger' | 'benchula' | 'ghost' | 'plateaupus' | 'snowman' | 'past'
type WeakSpot = { type: 'group'; group: MuscleGroup } | { type: 'exercise'; templateId: string; title: string } | null
type Goal = { type: 'sets'; need: number } | { type: 'workouts'; need: number }
  | { type: 'lighterSets'; need: number; minReps: number; belowKg: number } | null
interface FightSetup { bossId: BossId; weekStart: string; timeZone: string; weak: WeakSpot; goal: Goal
  health: number; setLimit: number; seed: number; facts: Record<string, string | number | null> }
interface Crit { title: string; kg: number | null; reps: number | null; seconds: number | null }
interface WorkoutScore { id: string; title: string; damage: number; crits: Crit[] }
interface DayScore { day: string; rest: boolean; damage: number; workouts: WorkoutScore[] }
interface WeekScore { days: DayScore[]; fullDamage: number; damage: number; health: number; healthLeft: number
  goal: { need: number; have: number; broken: boolean } | null; won: boolean; finisherId: string | null }
```

- `scoreWeek(setup, workouts, opts: { recovery: boolean; now: Date }): WeekScore`. `workouts` includes history, which is needed for bests.
- `rawDamage(weekStart, weak, workouts, setLimit, timeZone): number`, full damage with no armour
- `estimatedMax(kg: number, reps: number): number`

Rules to pin: `days` lists Monday up to today and no later. Displayed damage is `Math.floor(full / 2)` while armour holds. The `workouts` goal counts training days, not entries. Recovery removes the goal and multiplies health by 0.5. The finisher is the first workout, in time order, after which the week counts as won.

- [ ] **Step 1: Write failing tests.** The first uses the spec's own example. Weak spot legs, `setLimit` 20, goal 13, health 1410, week 2026-12-21. History has every exercise at 50 kg × 8 within 28 days, bench at 80 kg × 8, and a workout on Saturday 19 December.

```ts
// Tue: 13 chest + 5 legs. Thu: 17 other sets + 1 bench at 80 kg x 9.
expect(score.days[1].damage).toBe(240)
expect(score.days[3].damage).toBe(220)
expect(score).toMatchObject({ fullDamage: 920, damage: 460, healthLeft: 950, won: false, goal: { need: 13, have: 5, broken: false } })
// then Sat: 8 legs + 9 other
expect(score).toMatchObject({ fullDamage: 1440, damage: 1440, healthLeft: 0, won: true, finisherId: sat.id })
```

  Further tests, each with exact numbers:
  - 30 chest sets in a day with limit 20 deal 400; 18 chest then 6 legs deal 6×40 + 14×20 = 520
  - two workouts of 15 sets on one day deal 400 in total, and at most 2 critical hits
  - a set at 49% of the 28-day best deals 0, at 50% deals 20; in recovery 30% deals 20
  - the example above in recovery gives `goal: null`, `health: 705` and `damage: 920`, not halved, so it is already won on Thursday
  - no critical hit for a first-ever exercise, for equalling a best, or for a best older than 28 days being the only history
  - weighted sets of 13 or more reps never crit
  - bodyweight, assisted and timed crits follow the spec's wording, one test each
  - a workout starting after `now` is ignored
  - order of the `workouts` array does not change the result
- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement. **Step 4:** Run and see them pass.
- [ ] **Step 5:** Commit `feat: score a week of training`.

### Task 4: Habits, bosses and balance

**Files:** Create `shared/game/habits.ts`, `shared/game/bosses.ts`. Test `tests/game/bosses.test.ts`, `tests/game/balance.test.ts`.

**Interfaces — Consumes:** Task 3. **Produces:**

```ts
interface BossContext { workouts: GameWorkout[]; weekStart: string; timeZone: string; excluded: MuscleGroup[]
  previousBossId: BossId | null; skip: BossId[]; seedKey: string }
```

- `createFight(ctx: BossContext): FightSetup`. Uses only workouts before `weekStart`.
- `canSwap(ctx, current: BossId): boolean`. False for `gymtimidator` and `past`.
- `hashSeed(text: string): number` over `seedKey + weekStart + bossId`
- `BOSS_NAMES: Record<BossId, string>`, as in the spec; the Ghost's name includes the exercise title

`facts` per boss: gymtimidator `{ workouts }`, winkle `{ workouts14, usual14 }`, dodger `{ daysSinceLegs, legSets, totalSets }`, benchula `{ chestSets, backSets }`, ghost `{ exercise, daysSince, timesBefore }`, plateaupus `{ exercise, bestKg, bestReps, sessions }`, snowman `{ daysSinceCore }`, past `{ usualWorkouts, usualSets }`. "Days since" is `null` if never logged.

- [ ] **Step 1: Write failing boss tests**
  - Six weeks of Mon/Tue/Thu/Fri, 18 sets a day, 10 leg sets a week, constant weights: dodger gives `health: 1260, setLimit: 20, goal: { type: 'sets', need: 13 }`
  - One test per boss showing it appears just inside its trigger, and one showing it does not just outside: winkle 60%, dodger 20% and 10 days, benchula 1.5×, ghost 4 times and 21 days, plateaupus 4 times and 42 days, snowman 28 days, gymtimidator 3 weeks
  - Gymtimidator with no workouts: `health: 480, goal: null, weak: null`
  - Plateaupus goal: `{ type: 'lighterSets', need: 3, minReps: usual + 3, belowKg: usual kg }`
  - The previous week's boss is passed over, except `gymtimidator` and `past`
  - Excluding legs removes the dodger, and any ghost or plateaupus whose exercise is a leg exercise
  - Leaving out every muscle group still gives a boss and never throws
  - Workouts on or after `weekStart` do not change the setup
- [ ] **Step 2: Write the balance test.** Port the five lifter types from the spec's table (3×12, 2×14, 4×18, 5×18 light on legs, 6×20 sets). Use the real functions, fixed seeds and 60 weeks per case, finishing within 30 seconds.

```ts
expect(win.junk - win.usual).toBeLessThanOrEqual(0.10)   // every type
expect(win.aim).toBeGreaterThanOrEqual(0.70)
expect(win.usual).toBeLessThanOrEqual(0.35)
expect(win.usualRecoveryEvery4).toBeLessThanOrEqual(0.60)  // Recovery pressed whenever allowed, weak spot ignored
expect(setsAfter26Weeks / setsBefore).toBeCloseTo(1, 1)
```

- [ ] **Step 3:** Run and see them fail. **Step 4:** Implement. **Step 5:** Run and see them pass. If the balance test fails, change only `RULES`, update the spec's numbers to match, and tell the user what changed.
- [ ] **Step 6:** Commit `feat: choose bosses from training habits`.

### Task 5: Boss lines

**Files:** Create `shared/game/lines.ts`. Test `tests/game/lines.test.ts`.

**Interfaces — Consumes:** `FightSetup`. **Produces:**
- `type Moment = 'ready' | 'hit' | 'armourBroken' | 'defeated' | 'escaped'`
- `lineFor(setup: FightSetup, moment: Moment, salt: number, unit: 'kg' | 'lb'): string`
- `showWeight(kg: number, unit): string`, pounds rounded to the nearest 0.5

- [ ] **Step 1: Write failing tests:** every boss has at least 12 lines and at least 2 per moment. For every boss, moment and 50 salts, with facts both present and `null`, the result contains no `{`, `undefined`, `null` or `NaN`, does not match `/you (skipped|missed|failed)/i`, and is at most 90 characters. The same salt gives the same line. `showWeight(80, 'lb')` is `'176.5 lb'`.
- [ ] **Step 2:** Run and see them fail.
- [ ] **Step 3: Write the lines.** Dry, short and in character. The boss is the butt of the joke at least as often as the lifter. At least half of each boss's lines use a fact. Tone samples: Dodger "{daysSinceLegs} days. I've redecorated." Benchula "I vant to spot your bench." Winkle "Five more minutes. Or weeks." Never mention body size, weight, food or illness.
- [ ] **Step 4:** Run and see them pass. **Step 5:** Commit `feat: boss lines`.

### Task 6: Pixel boss library

**Files:** Create `shared/art/layer.ts`, `parts.ts`, `look.ts`, `render.ts`, `app/components/FigureSprite.vue`. Test `tests/art/boss.test.ts`.

**Interfaces — Produces:**

```ts
type GearSlot = 'hat' | 'top' | 'bottoms' | 'shoes' | 'arms' | 'extra'
type Slot = GearSlot | 'build' | 'head' | 'hair' | 'eyes' | 'mouth' | 'beard' | 'print'
interface Colours { skin: string; hair: string; top: string; bottoms: string; accent: string }
interface Figure { parts: Record<Slot, string>; colours: Colours
  gear: Partial<Record<GearSlot, Colours>> }   // won gear keeps its boss's colours; skin is always the wearer's
```

- `rollColours(seed: number, bossId: BossId | null): Colours`
- `buildBoss(bossId: BossId, seed: number): Figure`, with empty `gear`
- `renderFigure(figure, pose: 'ready' | 'hit' | 'defeated', frame: 0 | 1): Uint8ClampedArray`, 64 × 64 × 4. The ghost tail (`wisp`) draws no legs or shoes. Fur boots are white because they use the gear's hair colour.
- `<FigureSprite :figure :pose :size :label />`, with a text label and no movement under `prefers-reduced-motion`

Port the part drawings, signature table, exclusive parts, shading and colour checks from `boss-parts/index.html`. Bosses are gym guys with human skin and hair tones. Leave out the sampler's page, its
"Any colour" skin mode and "Anything goes".

- [ ] **Step 1: Write failing tests:** same input gives identical bytes; for 300 seeds per boss, signature parts from the spec's table are always present and exclusive parts never appear elsewhere; 1,000 colour rolls all pass the sampler's colour checks; the Snowman's hair is always `#e8f0f5`; no hat, hair or face shape covers any eye pixel; no opaque pixel touches the outer edge in `ready`; the three poses differ.
- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement. **Step 4:** Run and see them pass.
- [ ] **Step 5:** Commit `feat: pixel boss library`.

### Task 7: Fighter, loot and titles

**Files:** Create `shared/game/rewards.ts`. Modify `shared/art/parts.ts`. Test `tests/game/rewards.test.ts`, `tests/art/fighter.test.ts`.

**Interfaces — Consumes:** `FightSetup`, Task 6. **Produces:**

```ts
interface LootPart { weekStart: string; bossId: BossId; slot: GearSlot; part: string
  print: string | null; colours: Colours }   // print is set only for tops
interface FighterLook { build: string; head: string; hair: string; beard: string; skin: string; hairColour: string; outfitSeed: number }
```

- `pickLoot(setup: FightSetup, owned: LootPart[]): LootPart`
- `startingLook(seed: number): FighterLook`: average build, square face, crew cut, no beard, random human tones
- `fighterFigure(look: FighterLook): Figure`: that look with calm eyes, smirk, plain tank top, shorts, trainers, arms hanging, no hat, no extra
- `validLook(input: unknown): FighterLook | null`. Rejects unknown parts, boss-only parts and colours outside the offered tones.
- `dress(fighter: Figure, worn: LootPart[]): Figure`
- `titleFor(wins: number): { title: string; next: { title: string; wins: number } | null }`, using the spec's table

- [ ] **Step 1: Write failing tests**
  - first win: each boss gives the slot and part in the spec's table, and its colours equal `rollColours(setup.seed, bossId)`
  - later wins give a part of that week's boss whose slot and part are not owned; with all owned, one is still given, in the new colours
  - only gear slots are given, and never `none`; `arms` only when something is held (`bells`, `bar`, `shaker`, `phone`); the same setup and owned list always give the same part
  - titles at 0, 1, 2, 3, 39, 40 and 100 wins: Rookie, Regular, Regular, Spotter, Platform Hero, Gym Legend, Gym Legend; `next` is null at 40
  - `dress` changes only worn slots, and an empty list returns the starting fighter
  - every piece of gear renders on every build the player can choose without touching the canvas edge or covering the eyes
  - `validLook` refuses `topheavy`, `peak`, `long` beard and a green skin
- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement. **Step 4:** Run and see them pass.
- [ ] **Step 5:** Commit `feat: fighter, loot and titles`.

### Task 8: Fight screen and demo

**Files:** Create `app/assets/main.css`, `app/components/{FightStage,FightBars,DayLog,ReplayList}.vue`, `app/pages/demo.vue`, `shared/game/demo.ts`, `shared/game/view.ts`. Test `tests/game/view.test.ts`, `tests/e2e/demo.spec.ts`.

**Interfaces — Consumes:** Tasks 3 to 7. **Produces:**

```ts
interface FightView { setup: FightSetup; score: WeekScore; recovery: boolean; daysLeft: number
  line: string; hint: string; canSwap: boolean; won: boolean   // true if wonAt is set, even if score.won no longer is
  recoveryFrom: string | null }   // Monday it is available again; null when available now
interface PastFight { weekStart: string; bossId: BossId; name: string; seed: number; won: boolean; replayed: boolean
  finisherTitle: string | null; finisher: Crit | null }   // the winning workout and its best set
```

- `toFightView(setup, workouts, { recovery, now, unit, swapped, wonAt, recoveryFrom }): FightView`. Days left includes today. Screens read `won`, never `score.won`.
- `demoWorkouts(now: Date): GameWorkout[]`, 16 weeks for a made-up lifter who meets the Dodger, plus `demoSession(kind: 'legs' | 'push', now)`

Look: the sampler's palette (brick red page, tiled wall, dark floor, yellow for the main button), Pixelify Sans headings, DM Sans text. Contents and order follow the spec's Fight sketch, with the fighter on the left and the boss larger on the right. Bars carry text values, not colour alone.

- [ ] **Step 1: Write failing tests:** for the spec example the hint is `To win: 8 leg sets and 9 other sets. One workout can do it.`, and `daysLeft` is 4 on Thursday and 1 on Sunday. Once armour is broken the hint stops mentioning leg sets. When one day cannot do it, the last sentence is left out. With `wonAt` set and the winning workout removed, `won` is still true and the boss shows as defeated.
- [ ] **Step 2: Write a failing Playwright test at 375 px wide:** `/demo` shows the Dodger without signing in. "Log a push workout" lowers health and leaves armour. "Log a leg workout" raises the armour bar. Repeating reaches "Defeated" and offers the Dodger's tiny shorts; "Wear it" changes the fighter. No sideways scrolling, and no request leaves our own host.
- [ ] **Step 3:** Run both and see them fail. **Step 4:** Implement. **Step 5:** Run both and see them pass.
- [ ] **Step 6:** Look at the page at 375 px and 1280 px and fix what looks wrong. Show the user a screenshot.
- [ ] **Step 7:** Commit `feat: fight screen and demo`.

### Task 9: Storage and Hevy client

**Files:** Create `server/db/schema.ts`, `server/db/client.ts`, `server/lib/config.ts`, `server/lib/secrets.ts`, `server/lib/hevy.ts`, `tests/fake-hevy.ts`. Test `tests/server/{secrets,config,hevy}.test.ts`. Server tests use PGlite unless `TEST_DATABASE_URL` is set.

**Interfaces — Produces:**
- Tables, all but the first removed with their lifter:
  - `templates` (`id`, `lifter_id` null for built-in, `muscle_group`, `kind`)
  - `lifters` (`id`, `hevy_user_id` unique, `username`, `access_token`, `refresh_token`, `token_expires_at`, `time_zone`, `unit`, `excluded`, `fighter`, `connected_at`, `synced_at`, `sync_due_at`, `reconnect_since`)
  - `workouts` (`lifter_id` + `hevy_id` key, `started_at`, `data`)
  - `fights` (`lifter_id` + `week_start` key, `setup`, `recovery`, `swapped`, `replayed`, `won_at`, `closed_at`, `result` holding `finisherTitle` and `finisher`)
  - `loot` (`lifter_id` + `week_start` key, `boss_id`, `slot`, `part`, `print`, `colours`, `worn`)
- `openDb(url?: string): Promise<Db>`. PGlite in `.data/pg` when there is no URL, in memory for `memory://`. Runs migrations.
- `seal(text: string, key: Buffer): string`, `open(sealed: string, key: Buffer): string`, AES-256-GCM
- `createHevy({ db, config, fetch, now }): HevyClient`

```ts
interface HevyClient {
  exchangeCode(code: string): Promise<{ userId: string; username: string; tokens: TokenSet }>
  workoutsSince(lifterId: string, since: Date): Promise<HevyWorkout[]>
  workout(lifterId: string, id: string): Promise<HevyWorkout | null>   // null on 404
  eventsSince(lifterId: string, since: Date): Promise<HevyEvent[]>
  templates(lifterId: string): Promise<HevyTemplate[]>
}
class ReconnectError extends Error {}        // 400/401 on refresh, invalid_grant included
class HevyUnavailableError extends Error {}  // 429, 5xx, timeout after 10 s, invalid_client
```

- `config` reads `HEVY_CLIENT_ID`, `HEVY_CLIENT_SECRET`, `SESSION_PASSWORD` (32+ characters), `TOKEN_KEY` (32 bytes, base64), `DATABASE_URL`, `PUBLIC_URL`, `PUBLIC_CONTACT`. It fails at start naming what is missing. `INVITE_CODE` is optional: while it is set, connecting needs it. `HEVY_API_BASE` and `HEVY_AUTH_BASE` are honoured only for localhost addresses.

Refreshing happens inside a transaction holding `pg_advisory_xact_lock(hashtext(lifterId))`. Tokens are read again after the lock is taken, and new tokens are saved before use. Code inside the lock uses only the connection that holds it. Requests share a budget of 900 per 5 minutes; callers wait their turn.

- [ ] **Step 0: Check real Hevy first (review D4).** Needs from the user: the OAuth app with the two scopes, a callback for this check, and its ID and secret typed into `.env` by the user, never into chat. If Hevy refuses a localhost callback, do Task 13, step 1 first. `scripts/check-hevy.mjs` (new, read-only) opens Hevy's consent page, then reports:
  - whether `/v1/workouts` is newest first by start time
  - whether a workout saved during the check appears in `/v1/workouts/events`
  - which `type` and muscle group values built-in exercises use
  - the status and error code for a refresh token used twice, and after the user removes access in Hevy (this step runs last, because it ends the connection)

  It prints order, labels and error codes only, never workouts or tokens. Write the four answers into "Decisions this plan adds to the spec", and correct Tasks 2, 9 and 10 before starting them or, for Task 2, in this task.
- [ ] **Step 1: Write failing tests**
  - sealed text differs each time, opens correctly, and a changed byte throws
  - the database never contains the raw token
  - ten parallel calls with an expired token cause exactly one refresh, and the fake server's single-use rule is never broken
  - `workoutsSince` asks for `pageSize=10` and stops after a page that is entirely older than `since`
  - each error class arises from its listed response; `invalid_client` never raises `ReconnectError`
  - the 901st request in a window waits (fake clock)
  - a refresh whose reply is lost (the fake server rotates the token, then drops the connection) gives `ReconnectError` on the next try and deletes nothing
  - starting without `TOKEN_KEY` fails with a message naming `TOKEN_KEY` and no other value
- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement. **Step 4:** Run and see them pass.
- [ ] **Step 5:** Commit `feat: storage and Hevy client`.

### Task 10: Sync, fights and webhook

**Files:** Create `server/lib/sync.ts`, `fights.ts`, `webhook.ts`, `worker.ts`, `server/plugins/worker.ts`, `server/api/hevy/webhook.post.ts`. Test `tests/server/{sync,fights,webhook}.test.ts`.

**Interfaces — Consumes:** Tasks 4, 7, 8 and 9. **Produces** (`deps` is `{ db, hevy, config }`):
- `syncLifter(deps, lifterId, now): Promise<'ok' | 'unavailable' | 'reconnect' | 'gone'>`
- `updateFights(deps, lifterId, now): Promise<void>`
- `swapBoss(deps, lifterId, now): Promise<boolean>`, `setRecovery(deps, lifterId, on, now): Promise<boolean>`, `setExcluded(deps, lifterId, groups, now)`
- `wearLoot(deps, lifterId, weekStart: string, on: boolean): Promise<boolean>`; wearing a part takes off any other in that slot
- `setLook(deps, lifterId, look: FighterLook): Promise<void>`
- `gameView(deps, lifterId, now): Promise<GameView>`
- `handleWebhook(deps, rawBody: string, signature: string | undefined, now): Promise<200 | 401>`
- `runDue(deps, now): Promise<number>`

```ts
interface GameView { status: 'loading' | 'ready' | 'reconnect'; username: string; unit: 'kg' | 'lb'; excluded: MuscleGroup[]
  updatedAt: string | null; stale: boolean; fight: FightView | null; replay: PastFight[]; trophies: PastFight[]
  lastFight: PastFight | null   // last finished week, won or not
  fighter: { figure: Figure; look: FighterLook; wins: number; title: string; next: { title: string; wins: number } | null
    loot: (LootPart & { worn: boolean })[] } }
```

Behaviour: the first sync reads 16 weeks; later ones read events since `synced_at` minus 5 minutes. Each sync deletes workouts older than 16 weeks. `updateFights` creates missing weeks oldest first, up to four finished weeks plus the current one, passing each week's boss to the next. Weeks that ended before `connected_at` are marked `replayed`. A finished week is recalculated until 48 hours after it ends, then closed. `won_at` is never cleared. The loot row is written in the transaction that first sets `won_at`. On connecting, only the most recent replayed win gives loot. `wins` counts fights that are won and not `replayed`. Once a fight is won its boss is fixed: swapping is refused, and leaving out a muscle applies from the next week. The webhook marks the lifter due before replying and does the work after. The worker runs every 60 seconds and handles lifters who are due or were last synced over 24 hours ago. One server instance is assumed, except for a short overlap while a new version starts. Recovery can be switched on only if none of the previous 3 weeks' fights used it; switching it off before the boss falls gives it back. If a workout uses an exercise we have not stored, the sync reads the exercise list again, once. If the first sync fails, `status` stays `loading` with `stale: true` and the worker keeps trying.

- [ ] **Step 1: Write failing tests**
  - connecting on a Wednesday with 16 weeks of data creates 4 replayed fights and 1 current one, which already counts Monday's workout
  - running sync twice, or receiving one webhook three times, leaves identical rows
  - an edit lowers damage; a deletion removes the workout; both arriving before the original still end correctly
  - a workout added 47 hours after the week ends turns a loss into a win; at 49 hours it does not; deleting the winning workout keeps the win
  - a wrong, missing or wrong-length signature returns 401 and changes nothing; an unknown user returns 200
  - `HevyUnavailableError` keeps the old fight with `stale: true`; `ReconnectError`, also from `invalid_grant`, shows `status: 'reconnect'` and keeps every row; reconnecting on day 6 restores trophies, loot and fighter; after 7 days every row is gone
  - swapping works once a week and keeps damage from earlier workouts
  - leaving out the current weak-spot muscle replaces the boss at once, with `swapped` still false
  - a win gives one loot row, also in a recovery week and in the 48-hour window; ten parallel syncs still give one; a loss gives none
  - deleting the winning workout keeps the loot
  - connecting with three replayed wins gives one part, from the latest, and `wins` is 0
  - Recovery works in week 1, is refused in weeks 2 to 4 and works in week 5; switched off before a win, it works again the same week; after a win it cannot be changed
  - two swaps at the same moment: one works, the other returns false
  - a lifter marked due before a restart is synced by the next `runDue`; one lifter's error does not stop the others; a lifter last synced 25 hours ago is synced, 23 hours ago is not
  - disconnecting while a sync runs leaves no rows for that lifter and no unhandled error
  - a workout with a newly created custom leg exercise counts as legs
  - after a win, `swapBoss` returns false and leaving out the muscle keeps the boss
- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement. **Step 4:** Run and see them pass.
- [ ] **Step 5:** Commit `feat: sync workouts and keep fights up to date`.

### Task 11: Connecting, settings and leaving

**Files:** Create `server/lib/session.ts`, `server/middleware/origin.ts`, `server/api/auth/start.get.ts`, `server/routes/oauth/callback.get.ts`, `server/api/{game.get,sync.post,settings.patch,account.delete,health.get}.ts`, `server/api/fight/{swap,recovery}.post.ts`, `server/api/fighter.patch.ts`, `app/pages/{index,connect,privacy,settings}.vue`. Test `tests/e2e/connect.spec.ts` against `tests/fake-hevy.ts`.

**Interfaces — Consumes:** Task 10. **Produces:** a session cookie (HttpOnly, Secure, SameSite=Lax) holding only our own lifter `id`, and the routes above returning `GameView` or 204.

- `/connect` explains, before the button: what is read (workouts and exercises, 16 weeks), why, that nothing in Hevy is changed, who receives it (our host only), how to disconnect, and that the game is independent of Hevy. The lifter ticks "Use my Hevy workouts to run my boss fights" before continuing. The time zone is sent along.
- While `INVITE_CODE` is set, `/connect` also asks for the code, and `/api/auth/start` checks it before sending anyone to Hevy, so a wrong code never uses an account slot. A lifter who is already signed in and reconnecting does not need it. The demo never asks. (Review D3)
- `/privacy` covers purpose, legal basis (consent), what is stored, 16-week retention, immediate deletion on disconnect, deletion 7 days after access ends in Hevy, the hosting provider, rights, and `PUBLIC_CONTACT`.
- `/settings` has kg/lb, leave out a muscle, and disconnect. Disconnect asks once, deletes everything, and explains how to remove the app in Hevy under "Apps and AI plugins".
- `POST /api/sync` does nothing if the last sync was under 2 minutes ago.

- [ ] **Step 1: Write failing Playwright tests**
  - connect, wait for loading, and land on `/welcome` signed in
  - declining at Hevy lands on `/connect` with "No problem, nothing was connected" and a link to the demo
  - a wrong `state` is refused; refreshing the callback page or connecting twice still leaves one lifter
  - revoked access shows "Connect again"
  - disconnecting removes all rows and signs out
  - a `POST` from another origin gets 403
  - an unknown time zone name lands on `/connect` with a message, and nothing is stored
  - `/connect` and `/privacy` open without signing in, and the button is disabled until the box is ticked
  - with `INVITE_CODE` set, a wrong or missing code shows "That code doesn't work" and the fake Hevy server receives no request; the right code connects
  - with `INVITE_CODE` unset, no code is asked for
- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement. **Step 4:** Run and see them pass.
- [ ] **Step 5:** Commit `feat: connect with Hevy, settings and privacy`.

### Task 12: Real fight, first minute, results and trophies

**Files:** Create `app/pages/{welcome,fight,trophies}.vue`, `app/pages/result/[week].vue`, `app/composables/useGame.ts`, `app/lib/share-picture.ts`. Test `tests/e2e/play.spec.ts`, `tests/art/share-picture.test.ts`.

**Interfaces — Consumes:** `GameView`, Task 8 components. **Produces:**
- `useGame(): { game, refresh, swap, setRecovery, wear, setLook }`. Shows stored data at once, then syncs and refreshes, and checks again whenever the tab regains focus.
- `sharePictureText(fight: PastFight, title: string, opts: { weights: boolean; unit }): string[]`
- `drawSharePicture(canvas, fight, fighter: Figure, lines): Promise<Blob>`, a 1080 × 1350 PNG. The fighter and title appear only on wins.

- [ ] **Step 1: Write failing tests**
  - `/welcome` lists four past weeks and the current boss, with a "Fight" button
  - a webhook during play lowers health after refocus, without a reload, and the boss shows its hit pose once
  - swap and recovery work, and swap is then unavailable
  - with Hevy down, the page shows the last fight and "Updated 2 hours ago"
  - with no workouts, the Gymtimidator appears with a link to the demo
  - with Hevy down during the first sync, the page says "Hevy is busy. We'll keep trying." and the game appears without a reload once Hevy answers
  - after Recovery was used last week, its button is disabled and says when it returns
  - `/fight` links to last week's result, whether won or escaped
  - share text contains no digits followed by kg or lb unless weights are on
  - trophies lists wins only, with dates, and marks replayed weeks
  - a win shows its part on `/result/[week]`; "Wear it" changes the fighter there and on `/fight`, and it can be taken off on `/trophies`
  - changing skin tone, hair, beard, face or build on `/trophies` shows at once and is still there after a reload
  - the win picture's text includes the title; the escape picture's does not
- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement. **Step 4:** Run and see them pass.
- [ ] **Step 5:** Look at every page at 375 px and 1280 px, in light and dark, and fix what looks wrong.
- [ ] **Step 6:** Commit `feat: play, results and trophies`.

### Task 13: Go live and test with a real account

**Files:** Create `railway.json`, `README.md`. Modify what real data proves wrong.

**Needs from the user first:** the OAuth app from Task 9 updated with callback `https://<host>/oauth/callback`, webhook `https://<host>/api/hevy/webhook` and the two scopes; secrets entered in Railway by the user; a contact address for the privacy page; a yes to creating Railway services, which may cost money.

- [ ] **Step 1:** Deploy the app and Postgres as one instance, health check `/api/health`. Expected: 200 over HTTPS, and `/demo` works.
- [ ] **Step 1b: Test on a real Postgres before anyone connects.** PGlite has one connection, so it cannot show lock or pool faults. Run `TEST_DATABASE_URL=<temporary database> npm test -- tests/server` against a temporary `postgres:17`, in Docker on this Mac or on Railway, never the live database. Expected: all pass, including the ten parallel refreshes and the two parallel swaps.
- [ ] **Step 2:** The user connects their own account. Check the fight against their Hevy history by hand: set counts, weak spot, one critical hit.
- [ ] **Step 3: Confirm the four answers from Task 9, step 0** still hold in the deployed app, and correct the code and `tests/fake-hevy.ts` if not.
- [ ] **Step 4:** Save a workout in Hevy. Expected: the boss takes damage within a minute.
- [ ] **Step 5:** Run `npm test`, `npm run typecheck` and `npm run e2e`. Expected: all pass. Commit `chore: deploy and match real Hevy behaviour`.

### Task 14: Testers, tuning and entry

- [ ] **Step 1:** The user invites at most 5 testers, giving each the invite code, and requests integration review. With the user's own account that leaves 4 of the 10 slots for judges. Once Hevy approves the app, remove `INVITE_CODE`. (Review D3)
- [ ] **Step 2:** Ask each tester two questions: did the boss feel fair, and, from 11 January when their first full week is over, did it change what you trained? Never pool their workout data; Hevy's terms forbid it. Change `RULES` only with the balance test still passing.
- [ ] **Step 3:** Complete `README.md`: what it does, setup, environment variable names, testing instructions for judges (with the invite code if approval has not arrived), independence from Hevy. Check the repo's full history for secrets before it is shared.
- [ ] **Step 4:** Take three screenshots: fight, first minute, result. Use demo data only.
- [ ] **Step 5:** Final check from a signed-out browser on a phone and a laptop. The user submits by 14 January.

## Order and dates

| By | Tasks |
|---|---|
| 27 December | 1 to 13: playable on the user's account |
| 31 December | 14, step 1: testers in, review requested |
| 8 January | 14, step 2: numbers tuned |
| 14 January | 14, steps 3 to 5: submitted |

If time runs short, remove in the spec's order: Plateaupus, Ghost, Abdominal Snowman. Phone notifications are not planned here.

---

## Engineering review

Review target: this plan, with its spec `boss-fight-design.md`. Run with gstack `/plan-eng-review` on 22 December 2026.

### Scope record

- Feature answers: D1, "Keep all (recommended)". Fighter, loot and titles are built together with the core.
- Structure: D2, "Original arrangement (recommended)". About 85 files, as in the file map.
- Accepted scope: Tasks 1 to 14 as written, with no feature cut or deferred.
- Pending remedies: R1 deletion after a refresh error, R2 Recovery button timing, R3 account slots for judges, R4 showing a locked win, R5 test on a real database, R6 early check of real Hevy behaviour, R7 dates, R8 time zone check.

### Scope Challenge findings

1. `[CRITICAL] (confidence: 8/10) plan:458`: "The user invites testers (10 accounts at most before approval)". Hevy allows 10 connected accounts until it approves the app, and judges must test with their own accounts. Testers, or strangers opening the public link, can use every slot. (R3)
2. `[CRITICAL] (confidence: 8/10) plan:453`: "Confirm what Hevy's docs leave open" is step 3 of Task 13, after Tasks 9 to 12 are built on those unknowns. (R6)
3. `[INFORMATIONAL] (confidence: 9/10) plan:470`: "8 January | 14, step 2: numbers tuned". Testers join on Thursday 31 December, so their first full week ends on Sunday 10 January. Win rates can be tuned from each tester's four replayed weeks by 8 January; the question "did it change what you trained?" can only be asked from 11 January. Submission on 14 January is unaffected. (R7, factual correction, no behaviour change)

**Scope Challenge result:** scope accepted as-is. Findings 1 and 2 accepted (D3, D4), 3 recorded.

### 1. Architecture review

```
Browser ──> pages ──> api routes ──> lib/fights ──> shared/game (pure rules)
                          │              │
Hevy ──webhook──> 200 ──> lib/sync <── worker (every 60 s)
                          │      │
                 lib/hevy (only door to Hevy)      Postgres
                          └── refresh token, one lock per lifter ──┘
```

Trace of one refresh token (RT1 is replaced by RT2):

```
1 sync reads RT1 under the lock ........ RT1 saved
2 Hevy receives RT1, answers RT2 ....... RT1 no longer works
3 !! restart or lost reply here ........ RT2 gone, RT1 still saved
4 next sync sends RT1 .................. Hevy refuses it
5 plan: `invalid_grant` deletes the lifter ... trophies, gear, fighter gone for good
```

4. `[CRITICAL] (confidence: 8/10)` "`invalid_grant` deletes the lifter at once." The trace above ends in permanent loss through no fault of the player. A Hevy fault that invalidates tokens would do the same to everyone. (R1)
5. `[INFORMATIONAL] (confidence: 8/10)` "Refreshing happens inside a transaction holding `pg_advisory_xact_lock`". Each waiting call holds a database connection. If code inside the lock asks for a second connection, ten parallel calls can block each other for ever. Required to meet the approved rule that only one refresh runs at a time: use only the locked connection inside. (R5)

**Two shapes compared.** Chosen: store workouts, recalculate fights. Alternative: store only results and read Hevy on each visit. The alternative costs 4 to 10 Hevy requests per visit and shows nothing when Hevy is down, so the chosen shape hides more behind one call, `gameView`.

**Red flags checked:** split ownership found (`won_at` and the recalculated `won` can disagree, R4). Hand-synced list found: the boss list appears in names, lines, signature parts and first loot. Each must be typed `Record<BossId, ...>`, so a missing boss fails the build. No other flags.

Dispositions: 4 accepted (R1, D5). 5 required by the approved one-refresh rule, added to Task 9 (R5). Red flags: R4 below; the `Record<BossId, ...>` rule is added to Global Constraints.

### 2. Code quality review

6. `[CRITICAL] (confidence: 9/10) spec`: "**Recovery week** button: no armour, half health. No limit on use." Pressing it during normal training wins 98 to 100% of simulated weeks without the weak spot, against 16 to 29% without it. The planned balance test does not cover this case. (R2)
7. `[INFORMATIONAL] (confidence: 9/10)` "`won_at` is never cleared", but `toFightView` receives no `won_at`. After a winning workout is deleted, the fight page would show a living boss for a week that is already won. The approved spec says "A win is never taken back", so the view must follow `won_at`. (R4)
8. `[INFORMATIONAL] (confidence: 8/10)` "The time zone is sent along." An unknown zone name makes `Intl.DateTimeFormat` throw on every later page. It must be checked before it is stored. (R8)
9. `[INFORMATIONAL] (confidence: 7/10)` "Disconnect asks once, deletes everything". A sync already running can write after the deletion. The approved rule needs those writes to fail quietly and leave nothing behind. (R9)

No shared-code extraction proposed: the server, demo and tests already use the same functions in `shared/game`.

Dispositions: 6 accepted (R2, D6). 7, 8 and 9 completed under approved rules (R4, R8, R9).

### 3. Test review

Nothing is built yet, so today no path is tested. The plan already named Vitest and Playwright. This review checked which paths had a planned test.

```
CODE PATHS
[+] calendar
  ├── [PLANNED] week and day in a time zone, clock changes
[+] read-hevy
  ├── [PLANNED] warm-ups, cardio cap, unknown exercise, missing numbers
[+] score
  ├── [PLANNED] damage, set limit, criticals, 50% floor, armour, finisher
  ├── [ADDED]   recovery: no armour, half health
[+] bosses
  ├── [PLANNED] each trigger just inside and just outside, no repeats
  ├── [ADDED]   every muscle left out
  ├── [ADDED]   balance, now with Recovery
[+] lines
  ├── [PLANNED] every boss, moment and missing fact
[+] art
  ├── [PLANNED] signature parts, edges, eyes, colours
[+] rewards
  ├── [PLANNED] first and later loot, titles, look checks
[+] view
  ├── [PLANNED] hint and days left
  ├── [ADDED]   win stays after its workout is deleted
[+] hevy
  ├── [PLANNED] one refresh for ten calls, error kinds, paging, budget
  ├── [ADDED]   reply lost in the middle of a refresh
  ├── [ADDED]   locks on a real Postgres
[+] config
  ├── [ADDED]   missing setting is named
[+] webhook
  ├── [PLANNED] bad signature, repeats, unknown user
[+] sync
  ├── [PLANNED] edits, deletions, late logging, parallel runs
  ├── [ADDED]   new custom exercise
  ├── [ADDED]   disconnect while syncing
[+] worker
  ├── [ADDED]   restart, one failure, 24-hour rule
[+] fights
  ├── [ADDED]   swap once, Recovery limit, two at once

USER FLOWS
[+] Demo
  ├── [PLANNED] play and win without an account  [→E2E] (browser)
[+] Connect
  ├── [PLANNED] accept, decline, go back, twice  [→E2E] (browser)
  ├── [ADDED]   invite code, right and wrong  [→E2E] (browser)
  ├── [ADDED]   unknown time zone  [→E2E] (headless)
[+] First minute
  ├── [PLANNED] four past weeks, then the current boss  [→E2E] (browser)
  ├── [ADDED]   Hevy down during the first sync  [→E2E] (browser)
[+] Fight
  ├── [PLANNED] workout arrives while the page is open  [→E2E] (browser)
  ├── [ADDED]   Recovery used last week  [→E2E] (browser)
  ├── [PLANNED] Hevy down, last known fight shown  [→E2E] (browser)
[+] Result
  ├── [PLANNED] win, wear it, share picture  [→E2E] (browser)
  ├── [ADDED]   reach last week after an escape  [→E2E] (browser)
[+] Lost access
  ├── [ADDED]   reconnect on day 6, deleted after day 7  [→E2E] (headless)
[+] Leave
  ├── [PLANNED] disconnect deletes everything  [→E2E] (browser)
[+] Any form
  ├── [PLANNED] sent from another site is refused  [→E2E] (headless)

Legend: [PLANNED] test was in the plan | [ADDED] gap found now, test added to its task
PATHS: 36 | planned before: 19 | gaps found: 17 | gaps left: 0
```

No AI feature, so no quality evals. No existing behaviour can regress. Tests made obsolete: none.

10. `[INFORMATIONAL] (confidence: 8/10)` "`status: 'loading' | 'ready' | 'reconnect'`". If Hevy fails during the very first sync there is no older fight to show, so the page would load for ever. (R10)
11. `[INFORMATIONAL] (confidence: 8/10)` "trophies lists wins only". Nothing links to `/result/[week]` once a new week starts, so a lost week's result cannot be reached. (R11)

Dispositions: all 17 gaps have a test in Tasks 3, 4, 8 to 13. 10 and 11 completed under approved rules.

### 4. Performance review

12. `[INFORMATIONAL] (confidence: 8/10)` "`templates(lifterId: string)`". The plan never says when the exercise list is read again, so an exercise created later would stay `other` and never count for its muscle. The spec's request count also left this list out; corrected. (R12)

No other issues. A page view recalculates at most 16 weeks of one lifter's workouts, about 100 rows at six workouts a week [estimated]. Every Hevy call has a 10-second limit. The worker handles lifters one after another, which suits the 10-account limit.

Dispositions: 12 completed under approved rules.

### Outside voice

Unavailable. The Codex command-line tool is not installed here. gstack's fallback is a second Claude reviewer in a separate agent, and this session starts agents only when the user asks, so it was not run. No second opinion is claimed.

## Decision ledger

### R3: How account slots are kept free for judges
Finding: 1, CRITICAL, confidence 8/10, plan:458, native reviewer
Plan baseline: original proposal, up to 10 testers, nothing reserved, no approval on record
Runtime evidence: Hevy Labs and developer pages read on 22 December 2026 state the 10-account limit and that judges use their own accounts. Unknown: how long review takes, how many judges connect, and whether disconnecting frees a slot.
Comparison grid:

| Choice | Current | A | B | C |
|---|---|---|---|---|
| R3 slots kept for judges until approval | 0 | 4, enforced by an invite code | 4, by agreement only | 0 |
| R3 work | none | one setting, one check on connect, two tests | wording in Task 14 | none |
| D1 scope, D2 layout | approved | unchanged | unchanged | unchanged |
| R1, R2, R4 to R8 | pending | pending | pending | pending |

Question D3:
D3 — How should we keep Hevy account slots free for the judges?

Project: weekly boss fight for Hevy, entries close 16 January.

ELI10: Until Hevy approves the app, only 10 Hevy accounts can connect. Judges must play with their own accounts. The plan lets testers fill all 10, and anyone who opens the public link could also take one. The demo needs no account, so it stays open to everyone in every option.

Stakes: if approval is not through by 16 January and the slots are gone, judges may not be able to play, and the entry could fail on that alone. I don't know how long Hevy's review takes or whether disconnecting frees a slot.

Recommendation: Invite code, because it is the only option that also stops strangers using up slots.

Net: a small extra step for testers and judges versus the risk that nobody can judge the game. Options differ in kind, so no completeness score.
Header: Judge access
Options:
A) Invite code (recommended)
You plus at most 5 testers, 4 slots left for judges. Connecting needs a code until Hevy approves the app, then the code is switched off. ✅ Strangers cannot take slots. ✅ Small job: one setting, one check, two tests. ❌ Fewer testers, and judges must enter a code from your testing instructions.
B) Limit testers only
You plus at most 5 testers, no code. ✅ Nothing extra to build. ❌ Anyone with the link can still use the 4 spare slots.
C) Keep as planned
Up to 10 accounts, first come, first served. ✅ Most tester feedback. ❌ Judges are locked out if slots are full and approval is late.

State: approved
Actual answer: D3, A) Invite code (recommended), 22 December 2026
Accepted scope: optional `INVITE_CODE` setting checked before the redirect to Hevy, two tests, at most 5 testers, code removed after approval. Tasks 9, 11 and 14.
History: none

### R6: When real Hevy behaviour is checked
Finding: 2, CRITICAL, confidence 8/10, plan:453, native reviewer
Plan baseline: original proposal, checked in Task 13 after Tasks 9 to 12, no approval on record
Runtime evidence: Hevy's docs describe `/v1/workouts/events` as "updates or deletes" and do not say whether new workouts appear. They do not state the order of `/v1/workouts` or the error for a revoked or reused refresh token. Unknown until tested.
Comparison grid:

| Choice | Current | A | B | C |
|---|---|---|---|---|
| R6 when checked | Task 13 | before Task 9 | now | Task 13 |
| R6 how | finished app | small read-only script through the user's OAuth app | Hevy connection already in this app | finished app |
| R6 open questions answered early | 0 of 4 | 4 of 4 | up to 3 of 4 | 0 of 4 |
| R3 invite code | approved, D3 | unchanged | unchanged | unchanged |
| D1 scope, D2 layout | approved | unchanged | unchanged | unchanged |
| R1, R2, R4, R5, R8 | pending | pending | pending | pending |

Question D4:
D4 — When should we check how Hevy really behaves?

Project: weekly boss fight for Hevy, entries close 16 January.

ELI10: Hevy's docs leave four things unsaid: the order workouts arrive in, whether new workouts show up in its list of changes, how built-in exercises are labelled, and what error comes back when access ends. The plan guesses, builds four tasks on those guesses, then checks near the end.

Stakes: a wrong guess found on 27 December means redoing sync code just before testers join. Found early, it is a small correction.

Recommendation: Early script, because it answers all four before the code that depends on them is written, and you need to create the OAuth app anyway.

Net: you do one setup step sooner versus risking rework at the deadline. Options differ in kind, so no completeness score.
Header: Hevy check
Options:
A) Early script (recommended)
Before Task 9 you create the OAuth app and approve access on Hevy's own page. A small read-only script then checks all four. It prints only order, labels and error codes, never your workouts. ✅ Answers 4 of 4. ❌ You must create the app a few days sooner, which means accepting Hevy's terms then.
B) Use connected Hevy now
I read some of your workouts through the Hevy connection already in this app. ✅ No setup, can happen today. ❌ Cannot test the access-ended error, and your workout details would appear in this conversation.
C) Keep as planned
Check in Task 13 with the finished app. ✅ Nothing changes now. ❌ Mistakes surface last, after four tasks are built on them.

State: approved
Actual answer: D4, A) Early script (recommended), 22 December 2026
Accepted scope: Task 9, step 0, with `scripts/check-hevy.mjs`; Task 13, step 3 becomes a confirmation.
History: none

### R1: How long a player's game is kept when Hevy access ends unexpectedly
Finding: 4, CRITICAL, confidence 8/10, plan "`invalid_grant` deletes the lifter at once", native reviewer
Plan baseline: original proposal. `invalid_grant` deletes at once; other 400/401 refresh errors delete after 48 hours. Spec: "Access was revoked in Hevy: 'Connect again' page. Their data is deleted."
Runtime evidence: Hevy's docs say each refresh token works once and the old one stops working. Other services answer a reused token with `invalid_grant` (Calendly documents this). What Hevy answers is unknown until Task 9, step 0. Hevy's terms require deletion "without undue delay" when a connection ends.
Comparison grid:

| Choice | Current | A | B | C |
|---|---|---|---|---|
| R1 wait after any refresh refusal | 0 for `invalid_grant`, 48 hours for others | 7 days | 48 hours | 0 for `invalid_grant`, 48 hours for others |
| Disconnect inside our game | deletes at once | unchanged | unchanged | unchanged |
| R3 invite code, R6 early check | approved, D3 and D4 | unchanged | unchanged | unchanged |
| D1 scope, D2 layout | approved | unchanged | unchanged | unchanged |
| R2, R4, R5, R8 | pending | pending | pending | pending |

Question D5:
D5 — If Hevy access ends unexpectedly, how long do we keep a player's game?

Project: weekly boss fight for Hevy, entries close 16 January.

ELI10: Hevy's sign-in tokens each work once. If our server restarts at the wrong moment, the new token is lost, and Hevy may then answer as if the player had left. The plan deletes that player at once: trophies, gear and fighter, with no way back. We cannot reliably tell a real goodbye from an accident.

Stakes: deletion cannot be undone. On the other side, someone who really removed access in Hevy has their data kept a little longer, and Hevy's terms ask for deletion "without undue delay". Disconnecting inside our game still deletes everything at once in every option.

Recommendation: Wait 7 days, because players return at least weekly for the new boss, so they will see "Connect again" in time.

Net: protection from permanent accidental loss versus holding some data a few days longer. Options differ in kind, so no completeness score.
Header: Lost access
Options:
A) Wait 7 days (recommended)
The game shows "Connect again". Reconnecting within 7 days restores everything, otherwise all of it is deleted. The privacy page says so. ✅ Covers a weekly player. ✅ One rule for every sign-in error. ❌ Data of someone who really left stays up to 7 days.
B) Wait 48 hours
Same, but 48 hours. ✅ Data goes sooner. ❌ Someone who opens the game only at weekends can still lose everything.
C) Delete at once, as planned
No waiting when Hevy says access ended. ✅ Strictest on privacy. ❌ One badly timed restart can wipe a player's trophies for good.

State: approved
Actual answer: D5, A) Wait 7 days (recommended), 22 December 2026
Accepted scope: every refused refresh waits 7 days before deletion; reconnecting restores the game; privacy page states it. Tasks 9, 10 and 11, and the spec.
History: earlier values were 0 (`invalid_grant`) and 48 hours (other refusals)

### R2: How often the Recovery button can be used
Finding: 6, CRITICAL, confidence 9/10, spec "No limit on use", native reviewer
Plan baseline: approved with the core design on 22 December 2026: no armour, half health, no limit on use. Reopened because a new simulation contradicts the design's goal.
Runtime evidence: `recovery_check.py`, made-up lifters, 240 weeks per type. Normal training that ignores the weak spot wins 16 to 29% of weeks. With Recovery on, 98 to 100%, after 40 to 50% of the week's workouts. Using it every fourth week gives 37 to 47% overall (calculated from those rates).
Comparison grid:

| Choice | Current | A | B | C |
|---|---|---|---|---|
| R2 how often | no limit | once every 4 weeks | no limit | no limit |
| R2 what a recovery win gives | gear and title progress | gear and title progress | nothing | gear and title progress |
| Armour and health in recovery | none, half | unchanged | unchanged | unchanged |
| Losing | costs nothing | unchanged | unchanged | unchanged |
| R1, R3, R6 | approved, D5, D3, D4 | unchanged | unchanged | unchanged |
| D1 scope, D2 layout | approved | unchanged | unchanged | unchanged |
| R4, R5, R8 | covered by approved rules | unchanged | unchanged | unchanged |

Question D6:
D6 — How should we stop the Recovery button being a free win?

Project: weekly boss fight for Hevy, entries close 16 January.

ELI10: Recovery week removes the boss's armour and halves its health, so a light week can still win. You approved it with no limit. I tested pressing it during normal training, without touching the weak spot. In simulated weeks, wins jumped from 16 to 29% up to 98 to 100%, usually by midweek.

Stakes: the point of the game is training what you avoid. With this button always there, nobody needs to. A judge who presses it could see the boss fall on the spot.

Recommendation: Once every 4 weeks, because it keeps an easy week fully rewarded and still leaves the boss worth fighting. Losing costs nothing, so anyone ill or injured for longer loses nothing by skipping weeks.

Net: a limit on the easy week versus a game that can always be won without its main idea. Options differ in kind, so no completeness score.
Header: Recovery
Options:
A) Once every 4 weeks (recommended)
Same button and same rewards, available if none of the last 3 weeks used it. ✅ Ignoring the weak spot then wins about 37 to 47% overall. ✅ Needs no new stored data. ❌ Two easy weeks in a row means the second uses normal rules.
B) No limit, no rewards
Use it any week, but a recovery win gives no gear and does not count towards titles. ✅ Always available. ❌ Resting costs you gear, which nudges people to train when they should rest.
C) Keep as designed
No limit, full rewards. ✅ Nothing to change, and players only fool themselves. ❌ The boss can be beaten every week without training the weak spot.

State: approved
Actual answer: D6, A) Once every 4 weeks (recommended), 22 December 2026
Accepted scope: `recoveryEvery: 4`, refusal in the 3 weeks after use, given back if switched off before a win, balance test, button text. Tasks 3, 4, 8, 10 and 12, and the spec.
History: approved without a limit in the core design, 22 December 2026; replaced by D6

### Work covered by rules already approved

No question was asked for these. Each only completes a rule approved with the core design or above.

| ID | Approved rule | Added to |
|---|---|---|
| R4 locked win is shown | "A win is never taken back" | Task 8 |
| R5 real Postgres test, one connection inside the lock | "only one refresh per lifter runs at a time" | Tasks 9 and 13 |
| R7 tester question from 11 January | dates unchanged | Task 14, step 2 |
| R8 time zone checked | time zone "taken from their browser" | Task 11 |
| R9 no rows after disconnecting | "Disconnecting deletes everything" | Task 10 |
| R10 first sync fails | "We retry later" | Tasks 10 and 12 |
| R11 last week's result can be reached | Result screen: "Win or escape" | Tasks 10 and 12 |
| R12 new custom exercises are recognised | weak spots use the exercise's muscle group | Task 10 |

Approval readiness: PASS. Checked D1, D2, R1 (D5), R2 (D6), R3 (D3), R6 (D4), and R4, R5, R7 to R12 against the rules quoted above.

## Review outputs

### NOT in scope

- Codes per person for invites: one shared code is enough for 5 testers and the judges.
- Running several servers at once: 10 accounts need one.
- Email or phone reminders to reconnect: not in this version, and email would need another permission.
- A collection page, rematch lines and friend profiles: already listed as "Possible later" in the spec.

### What already exists

- `boss-parts/index.html` holds the finished drawings, signature parts and colour checks. Task 6 ports them instead of redrawing.
- The balance simulation behind the spec's table is ported in Task 4. It was a scratch script and is not kept in the project.
- Everything else is new. No code was found that the plan rebuilds without need.

### Failure modes

| Path | Realistic failure | Test | Player sees |
|---|---|---|---|
| Token refresh | Restart loses the new token | Tasks 9, 10 | "Connect again", nothing lost for 7 days |
| Token refresh | Calls block each other | Task 13, step 1b | Last known fight |
| First sync | Hevy is down | Task 12 | "Hevy is busy. We'll keep trying." |
| Webhook | Server restarts after replying | Task 10 | Damage within a minute of restart |
| Connect | All 10 slots used | Task 11 | Code request, and the demo stays open |
| Connect | Unknown time zone | Task 11 | Message on the connect page |
| Disconnect | Sync still running | Task 10 | Signed out, nothing left behind |
| New exercise | Not in the stored list | Task 10 | Correct muscle after the next sync |

Critical gaps left open: 0. One was found, the silent deletion after a lost token, and D5 closes it.

### Worktree parallelization strategy

| Step | Modules touched | Depends on |
|---|---|---|
| Rules (Tasks 1 to 5) | `shared/game` | none |
| Art and loot (6, 7) | `shared/art`, `shared/game` | Task 3 types |
| Hevy check, storage, client (9) | `server`, `scripts` | Task 2, OAuth app |
| Demo (8) | `app`, `shared/game` | rules, art |
| Sync, connect, play (10 to 12) | `server`, `app` | 8 and 9 |
| Live and entry (13, 14) | hosting | all |

Lane A: 1 to 5, then 6 to 8. Lane B: 9, once Task 2 and the OAuth app exist. Join before 10; 10 to 14 run in order. Conflict to watch: Tasks 7 and 8 both add to `shared/game`, so they stay in one lane. With one session building, run all tasks in order.

## Implementation Tasks

Each comes from a finding above and is already written into the plan task named. All are small. No hours are given, because there is no basis for them yet.

- [ ] **T1 (P1)** — connect — Add the invite code and cap testers at 5
  - Surfaced by: R3, D3
  - Where: Tasks 9, 11, 14. Files: `server/lib/config.ts`, `server/api/auth/start.get.ts`, `app/pages/connect.vue`
  - Verify: `npm run e2e -- connect`
- [ ] **T2 (P1)** — hevy — Check real Hevy behaviour before writing the client
  - Surfaced by: R6, D4
  - Where: Task 9, step 0. Files: `scripts/check-hevy.mjs`
  - Verify: four answers written into the plan
- [ ] **T3 (P1)** — hevy, sync — Keep a player's game for 7 days after any refused refresh
  - Surfaced by: R1, D5
  - Where: Tasks 9 to 11. Files: `server/lib/hevy.ts`, `server/lib/sync.ts`, `app/pages/privacy.vue`
  - Verify: `npm test -- tests/server`
- [ ] **T4 (P1)** — game rules — Limit Recovery to once every 4 weeks
  - Surfaced by: R2, D6
  - Where: Tasks 3, 4, 8, 10, 12. Files: `shared/game/rules.ts`, `server/lib/fights.ts`
  - Verify: `npm test -- balance fights`
- [ ] **T5 (P1)** — database — Use one connection inside the lock and test on a real Postgres
  - Surfaced by: R5
  - Where: Tasks 9, 13. Files: `server/lib/hevy.ts`
  - Verify: `TEST_DATABASE_URL=... npm test -- tests/server`
- [ ] **T6 (P2)** — fight view — Show a locked win as won
  - Surfaced by: R4
  - Where: Task 8. Files: `shared/game/view.ts`
  - Verify: `npm test -- view`
- [ ] **T7 (P2)** — connect — Refuse unknown time zones before storing them
  - Surfaced by: R8
  - Where: Task 11. Files: `server/api/auth/start.get.ts`
  - Verify: `npm run e2e -- connect`
- [ ] **T8 (P2)** — sync — Leave no rows when a player disconnects during a sync
  - Surfaced by: R9
  - Where: Task 10. Files: `server/lib/sync.ts`
  - Verify: `npm test -- sync`
- [ ] **T9 (P2)** — first minute — Show a message when the first sync fails, and keep trying
  - Surfaced by: R10
  - Where: Tasks 10, 12. Files: `server/lib/sync.ts`, `app/pages/welcome.vue`
  - Verify: `npm run e2e -- play`
- [ ] **T10 (P2)** — fight page — Link to last week's result, won or escaped
  - Surfaced by: R11
  - Where: Tasks 10, 12. Files: `server/lib/fights.ts`, `app/pages/fight.vue`
  - Verify: `npm run e2e -- play`
- [ ] **T11 (P2)** — sync — Read the exercise list again when an exercise is new
  - Surfaced by: R12
  - Where: Task 10. Files: `server/lib/sync.ts`
  - Verify: `npm test -- sync`
- [ ] **T12 (P2)** — game rules — Make a missing boss entry fail the type check
  - Surfaced by: Architecture red flag
  - Where: Global Constraints. Files: `shared/game/bosses.ts`, `shared/game/lines.ts`, `shared/game/rewards.ts`, `shared/art/parts.ts`
  - Verify: `npm run typecheck`

## Reality rows

| premise | claim | receipt | verdict |
|---|---|---|---|
| Accounts | Only ten accounts connect before approval | boss-fight-design.md:365 | verified on Hevy's Labs and developer pages |
| Judges | Judges use their own Hevy accounts | boss-fight-design.md:351 | verified in the Labs rules |
| Tokens | Each refresh token works once | boss-fight-design.md:294 | verified in Hevy's docs |
| Node | Nuxt needs a newer Node than the installed one | docs/superpowers/plans/2026-12-22-weekly-boss-fight.md:16 | verified in the npm registry |
| Fight sums | The worked example adds up | docs/superpowers/plans/2026-12-22-weekly-boss-fight.md:170 | verified by recalculation |
| Order | `/v1/workouts` is newest first | docs/superpowers/plans/2026-12-22-weekly-boss-fight.md:355 | unverified until Task 9, step 0 |
| Events | New workouts appear in events | docs/superpowers/plans/2026-12-22-weekly-boss-fight.md:356 | unverified until Task 9, step 0 |
| Labels | Built-in exercise types match the mapping | docs/superpowers/plans/2026-12-22-weekly-boss-fight.md:121 | unverified until Task 9, step 0 |
| Refusal | Which error a dead token gives | docs/superpowers/plans/2026-12-22-weekly-boss-fight.md:358 | unverified until Task 9, step 0 |
| Review | Approval arrives before judging | boss-fight-design.md:370 | unverified, only Hevy can say |
| Slots | Disconnecting frees a slot | boss-fight-design.md:369 | unverified, only Hevy can say |

REALITY: premise-table finding table above, unverified=6 docs/superpowers/plans/2026-12-22-weekly-boss-fight.md:355
REALITY: already-done pass new project with no earlier code or history docs/superpowers/plans/2026-12-22-weekly-boss-fight.md:81
REALITY: surface-check pass Node release, Nuxt type check command and Railway tool all exist docs/superpowers/plans/2026-12-22-weekly-boss-fight.md:81
REALITY: binding-decisions pass no earlier decisions on record, and the approved Recovery rule was reopened by asking boss-fight-design.md:79
REALITY: numbers finding Recovery made normal weeks nearly always winnable, now limited boss-fight-design.md:98
REALITY: deferred-asks pass no linked issue boss-fight-design.md:320
REALITY: pr-count pass one new repository, one commit per task docs/superpowers/plans/2026-12-22-weekly-boss-fight.md:28
REALITY: transaction-semantics finding refresh holds a connection while waiting on Hevy, so only that connection is used docs/superpowers/plans/2026-12-22-weekly-boss-fight.md:352
REALITY: prior-art pass no patched or copied libraries docs/superpowers/plans/2026-12-22-weekly-boss-fight.md:9
REALITY: contract-assumptions finding four Hevy behaviours are assumed and are checked first docs/superpowers/plans/2026-12-22-weekly-boss-fight.md:354
REALITY: dependency-fallback pass demo works without Hevy, and invite code covers late approval docs/superpowers/plans/2026-12-22-weekly-boss-fight.md:425
REALITY: obligation-tiers pass priorities are in Implementation Tasks, and the cut order is fixed docs/superpowers/plans/2026-12-22-weekly-boss-fight.md:501

## Suppressed findings

None.

## Completion summary

- Step 0: Scope Challenge — scope accepted as-is
- Reality rows: 12/12 applicable rows emitted, 6 unverified premises
- Architecture Review: 2 issues found
- Code Quality Review: 4 issues found
- Test Review: diagram produced, 17 gaps identified, all given a test
- Performance Review: 1 issue found
- NOT in scope: written
- What already exists: written
- TODOS.md updates: None
- Failure modes: 0 critical gaps left open
- Unresolved decisions: 0 in this review
- Outside voice: Codex, unavailable (not installed); in-session fallback not run
- Parallelization: 2 lanes, 1 parallel / 1 sequential
- Lake Score: N/A

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 0 | not run | none |
| Outside Review | Codex, from `/plan-eng-review` | Independent 2nd opinion | 0 | unavailable | none |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 1 | ISSUES OPEN | 24 issues, 0 critical gaps, all mapped to plan tasks |
| Design Review | `/plan-design-review` | UI/UX gaps | 0 | not run | none |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | not run | none |

- **OUTSIDE COVERAGE:** Codex, plan review, unavailable because it is not installed. No findings and no second opinion claimed.
- **VERDICT:** every engineering finding is answered and written into the plan. gstack keeps the status at ISSUES OPEN until the listed tasks are built. Eng review required again on the finished code (`/review`).

NO UNRESOLVED DECISIONS
