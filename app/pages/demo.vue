<script setup lang="ts">
import { createFight } from '#shared/game/bosses'
import { addDays, weekStartOf } from '#shared/game/calendar'
import { DEMO_SEED, DEMO_ZONE, demoReplays, demoSession, demoWorkouts } from '#shared/game/demo'
import { dress, fighterFigure, partName, pickLoot, startingLook, titleFor } from '#shared/game/rewards'
import type { GameWorkout } from '#shared/game/types'
import { toFightView } from '#shared/game/view'

useHead({ title: 'Demo fight | Last Rep Standing' })

const FIGHTER_SEED = 4243
const opened = useState('demo-opened', () => new Date().toISOString())
const today = new Date(opened.value)
const history = demoWorkouts(today)
const replays = demoReplays(today)
const monday = weekStartOf(opened.value.slice(0, 10))
const setup = createFight({ workouts: history, weekStart: monday, timeZone: DEMO_ZONE, excluded: [], previousBossId: replays[0]!.bossId, skip: [], seedKey: DEMO_SEED })

// The demo runs on its own clock: each choice uses up one day.
const day = ref(0)
const logged = ref<GameWorkout[]>([])
const wearing = ref(false)
const clock = (dayIndex: number, hour: number) => new Date(`${addDays(monday, dayIndex)}T${String(hour).padStart(2, '0')}:00:00Z`)

const view = computed(() => toFightView(setup, [...history, ...logged.value], {
  recovery: false, now: clock(day.value, 12), unit: 'kg', swapped: true, wonAt: null, recoveryFrom: null,
}))
const loot = pickLoot(setup, [])
const lootName = partName(loot.slot, loot.part)
const fighter = computed(() => dress(fighterFigure(startingLook(FIGHTER_SEED)), wearing.value ? [loot] : []))
const over = computed(() => view.value.won || !view.value.daysLeft)

function log(kind: 'legs' | 'push') {
  logged.value.push(demoSession(kind, clock(day.value, 10)))
  // stay on the winning day, so the day list ends with the workout that won
  if (!view.value.won) day.value++
}
function startAgain() {
  day.value = 0
  logged.value = []
  wearing.value = false
}
</script>

<template>
  <div class="grid gap-4">
    <p class="max-w-prose px-4">
      A made-up lifter's week. Pick what they do each day and watch the boss. In the real game your own Hevy workouts do this.
    </p>
    <div class="grid lg:grid-cols-[3fr_2fr]">
      <FightStage :view="view" :fighter="fighter" :fighter-label="`Your fighter${wearing ? `, wearing ${lootName}` : ''}`" :title="titleFor(view.won ? 1 : 0).title" />
      <div class="panel on-card grid content-start gap-5">
        <FightBars :view="view" />
        <p class="text-lg font-medium" aria-live="polite">{{ view.hint }}</p>

        <div v-if="view.won" class="grid gap-3 border-2 border-card-ink p-3">
          <p>You keep his <strong>{{ lootName }}</strong>.</p>
          <button type="button" class="button button-main" @click="wearing = !wearing">{{ wearing ? 'Take off' : 'Wear it' }}</button>
        </div>
        <div v-if="!over" class="grid gap-2">
          <button type="button" class="button button-main" @click="log('legs')">Log a leg workout</button>
          <button type="button" class="button" @click="log('push')">Log a push workout</button>
          <button type="button" class="button" @click="day++">Rest a day</button>
        </div>
        <button v-else type="button" class="button" @click="startAgain">Start again</button>

        <DayLog :days="view.score.days" unit="kg" />
      </div>
    </div>
    <section class="grid gap-3 px-4 py-4" aria-labelledby="replays">
      <h2 id="replays" class="text-2xl">Their last 4 weeks</h2>
      <ReplayList :fights="replays" />
    </section>
  </div>
</template>
