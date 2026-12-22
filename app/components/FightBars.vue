<script setup lang="ts">
import { type FightView, goalLabel } from '#shared/game/view'

const { view } = defineProps<{ view: FightView }>()

const left = computed(() => (view.won ? 0 : view.score.healthLeft))
const goal = computed(() => view.score.goal)
const label = computed(() => goalLabel(view.setup))
const done = computed(() => Math.min(goal.value?.have ?? 0, goal.value?.need ?? 0))
</script>

<template>
  <div class="grid gap-4">
    <div>
      <p class="mb-1 flex justify-between gap-4"><span class="font-bold">Health</span><span class="tabular-nums">{{ left }} / {{ view.score.health }}</span></p>
      <PlateBar :value="left" :max="view.score.health" label="Health" />
      <p v-if="!view.startsOn && !view.won && view.score.headStart?.damage" class="mt-1.5">You took {{ view.score.headStart.damage }} off him before Monday.</p>
    </div>

    <div v-if="goal">
      <p class="mb-1 flex justify-between gap-4">
        <span class="font-bold">Armour</span><span class="tabular-nums">{{ goal.have }} / {{ goal.need }} {{ label }}</span>
      </p>
      <div
        class="flex gap-1" role="meter" aria-label="Armour" aria-valuemin="0" :aria-valuemax="goal.need" :aria-valuenow="done"
        :aria-valuetext="`${goal.have} of ${goal.need} ${label}${goal.broken ? ', broken' : ''}`"
      >
        <span v-for="n in goal.need" :key="n" class="notch" :class="{ filled: n <= done }" />
      </div>
      <p v-if="view.startsOn" class="mt-1.5">His armour counts from Monday.</p>
      <p v-else-if="goal.broken" class="mt-1.5">Armour broken. Every set counts in full.</p>
      <p v-else-if="view.score.fullDamage > view.score.damage && !view.won" class="mt-1.5">
        Armour is halving your damage. Break it and {{ view.score.damage }} becomes {{ view.score.fullDamage }}.
      </p>
      <p v-else-if="!view.won" class="mt-1.5">Armour halves your damage until it breaks.</p>
    </div>
    <p v-else-if="view.recovery">Recovery week: no armour, and half the health.</p>
    <p v-else>No armour this time.</p>
  </div>
</template>

<style scoped>
.notch { flex: 1; height: 1.25rem; border: 2px solid var(--card-ink); }
.filled { background: var(--card-ink); }
</style>
