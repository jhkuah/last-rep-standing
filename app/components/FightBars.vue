<script setup lang="ts">
import { type FightView, goalLabel } from '#shared/game/view'

const { view } = defineProps<{ view: FightView }>()

const PLATES = 12
const left = computed(() => (view.won ? 0 : view.score.healthLeft))
const plates = computed(() => Math.ceil(left.value / view.score.health * PLATES))
const goal = computed(() => view.score.goal)
const label = computed(() => goalLabel(view.setup))
const done = computed(() => Math.min(goal.value?.have ?? 0, goal.value?.need ?? 0))
</script>

<template>
  <div class="grid gap-4">
    <div>
      <p class="mb-1 flex justify-between gap-4"><span class="font-bold">Health</span><span class="tabular-nums">{{ left }} / {{ view.score.health }}</span></p>
      <div
        class="barbell" role="meter" aria-label="Health" aria-valuemin="0" :aria-valuemax="view.score.health" :aria-valuenow="left"
        :aria-valuetext="`${left} of ${view.score.health}`"
      >
        <span v-for="n in PLATES" :key="n" class="plate" :class="{ stripped: n > plates }" />
      </div>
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
      <p v-if="goal.broken" class="mt-1.5">Armour broken. Every set counts in full.</p>
      <p v-else-if="view.score.damage && !view.won" class="mt-1.5">
        Armour is halving your damage. Break it and {{ view.score.damage }} becomes {{ view.score.fullDamage }}.
      </p>
      <p v-else-if="!view.won" class="mt-1.5">Armour halves your damage until it breaks.</p>
    </div>
    <p v-else-if="view.recovery">Recovery week: no armour, and half the health.</p>
    <p v-else>No armour this time.</p>
  </div>
</template>

<style scoped>
/* A loaded bar. Damage strips plates from the right. */
.barbell {
  display: flex; align-items: center; gap: 2px; height: 2.75rem; padding: 0 0.75rem 0 1.5rem;
  background: linear-gradient(#9aa3aa 0 35%, #6d757c 35%) center / 100% 0.5rem no-repeat;
}
.plate { flex: 1; height: 100%; background: linear-gradient(90deg, #ffffff40 0 25%, #0000 25% 80%, #00000038 80%), var(--plate); transition: transform 0.35s ease-in, opacity 0.35s; }
.plate:nth-child(4n) { height: 78%; background-color: var(--floor); }
.stripped { transform: translateY(1.5rem) rotate(12deg); opacity: 0; }
.notch { flex: 1; height: 1.25rem; border: 2px solid var(--card-ink); }
.filled { background: var(--card-ink); }
@media (prefers-color-scheme: dark) { .plate:nth-child(4n) { background-color: #7c858c; } }
@media (prefers-reduced-motion: reduce) { .plate { transition: none; } }
</style>
