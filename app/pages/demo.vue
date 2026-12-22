<script setup lang="ts">
import { createFight } from '#shared/game/bosses'
import { buddiesFor, buddySeedFor } from '#shared/game/buddies'
import { addDays, weekStartOf } from '#shared/game/calendar'
import { DARE, type Dare, dareDone, dareView, pickDareLoot } from '#shared/game/dares'
import { DEMO_SEED, DEMO_ZONE, demoReplays, demoSession, demoWorkouts } from '#shared/game/demo'
import { dress, fighterFigure, type LootPart, pickBuddyLoot, pickLoot, startingLook, titleFor } from '#shared/game/rewards'
import type { FightSetup, GameWorkout } from '#shared/game/types'
import { toFightView } from '#shared/game/view'

useHead({ title: 'Demo fight | Last Rep Standing' })

const FIGHTER_SEED = 4243
/** The one dare that the buttons here can do. */
const REST: Dare = { kind: 'rest', gym: 0, prize: { slot: 'hat', part: 'shades' } }
const opened = useState('demo-opened', () => new Date().toISOString())
const today = new Date(opened.value)
const history = demoWorkouts(today)
const replays = demoReplays(today)
const monday = weekStartOf(opened.value.slice(0, 10))
const setup = createFight({ workouts: history, weekStart: monday, timeZone: DEMO_ZONE, excluded: [], previousBossId: replays[0]!.bossId, skip: [], seedKey: DEMO_SEED })

// The demo runs on its own clock: each choice uses up one day.
const day = ref(0)
const logged = ref<GameWorkout[]>([])
/** The numbers of the buddies whose parts are worn. The boss is 0, and the one who dares is 8. */
const wearing = ref<number[]>([])
const clock = (dayIndex: number, hour: number) => new Date(`${addDays(monday, dayIndex)}T${String(hour).padStart(2, '0')}:00:00Z`)

const show = (fight: FightSetup, wins: number) => toFightView(fight, [...history, ...logged.value], {
  recovery: false, now: clock(day.value, 12), unit: 'kg', swapped: true, wonAt: null, recoveryFrom: null, wins,
})
const view = computed(() => show(setup, 0))
/** Next week's boss. He comes when this one falls. */
const next = computed(() => {
  const arrived = logged.value.find(w => w.id === view.value.score.finisherId)?.startedAt
  return arrived ? show(createFight({
    workouts: [...history, ...logged.value], weekStart: addDays(monday, 7), timeZone: DEMO_ZONE, excluded: [], previousBossId: setup.bossId, skip: [], seedKey: DEMO_SEED,
    today: arrived.slice(0, 10), arrived,
  }), 1) : null
})
const stage = computed(() => next.value ?? view.value)
const buddySeed = buddySeedFor(DEMO_SEED, monday)
const buddies = computed(() => buddiesFor(setup, view.value.score, { recovery: false, seed: buddySeed, bossWon: view.value.won }))
const dare = computed(() => dareView(REST, { seed: buddySeed, unit: 'kg', canSwap: false, done: dareDone(REST, logged.value, { setup, until: clock(day.value, 12) }) }))
const loot = computed(() => {
  const parts: LootPart[] = []
  for (const buddy of buddies.value.beaten) parts.push(pickBuddyLoot(setup, buddy, parts))
  if (dare.value.done) parts.push(pickDareLoot(setup, REST, buddySeed))
  if (view.value.won) parts.push(pickLoot(setup, []))
  return parts.map(part => ({ ...part, worn: wearing.value.includes(part.buddy) }))
})
const fighter = computed(() => dress(fighterFigure(startingLook(FIGHTER_SEED)), loot.value.filter(l => l.worn)))
const over = computed(() => !view.value.daysLeft)

function log(kind: 'legs' | 'push') {
  logged.value.push(demoSession(kind, clock(day.value, 10)))
  day.value++
}
function wear({ buddy, slot }: LootPart, on: boolean) {
  const others = loot.value.filter(l => l.worn && l.slot !== slot).map(l => l.buddy)
  wearing.value = on ? [...others, buddy] : others
}
function startAgain() {
  day.value = 0
  logged.value = []
  wearing.value = []
}
</script>

<template>
  <div class="grid gap-4">
    <p class="max-w-prose px-4">
      A made-up lifter's week. Pick what they do each day and watch the boss and his gym buddies. In the real game your own Hevy workouts do this.
    </p>
    <BeatenBoss :view="next && view">
      <template v-for="part in loot" :key="part.buddy"><WearPart v-if="!part.buddy" :part="part" @wear="on => wear(part, on)" /></template>
    </BeatenBoss>
    <div class="grid lg:grid-cols-[3fr_2fr]">
      <FightStage :key="stage.setup.weekStart" :view="stage" :fighter="fighter" :fighter-label="fighterLabel({ loot })" :title="titleFor(view.won ? 1 : 0).title" />
      <div class="panel on-card grid content-start gap-5">
        <FightBars :view="stage" />
        <p class="text-lg font-medium" aria-live="polite">{{ stage.hint }}</p>

        <div v-if="!over" class="grid gap-2">
          <button type="button" class="button button-main" @click="log('legs')">Log a leg workout</button>
          <button type="button" class="button" @click="log('push')">Log a push workout</button>
          <button type="button" class="button" @click="day++">Rest a day</button>
        </div>
        <button v-else type="button" class="button" @click="startAgain">Start again</button>

        <GymTour :wins="view.won ? 1 : 0" class="border-t border-line pt-5" />
        <BuddyBox :buddies="buddies" :damage="view.score.fullDamage" />
        <DareBox :dare="dare">
          <template v-for="part in loot" :key="part.buddy"><WearPart v-if="part.buddy === DARE" :part="part" @wear="on => wear(part, on)" /></template>
        </DareBox>
        <DayLog :days="view.score.days" unit="kg" :beaten="buddies.beaten" :early="next && { name: next.name, headStart: next.score.headStart }">
          <template #part="{ buddy }">
            <template v-for="part in loot" :key="part.buddy"><WearPart v-if="part.buddy === buddy" :part="part" @wear="on => wear(part, on)" /></template>
          </template>
        </DayLog>
      </div>
    </div>
    <section class="grid gap-3 px-4 py-4" aria-labelledby="replays">
      <h2 id="replays" class="text-2xl">Their last 4 weeks</h2>
      <ReplayList :fights="replays" />
    </section>
  </div>
</template>
