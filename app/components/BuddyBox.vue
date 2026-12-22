<script setup lang="ts">
import { buildBuddy } from '#shared/art/look'
import type { BuddiesView } from '#shared/game/buddies'

/** The gym buddy who is there now, and the one who just fell. `damage` is everything done this week. */
const { buddies, damage } = defineProps<{ buddies: BuddiesView; damage: number }>()
const struck = useHit(() => damage)
const fallen = computed(() => buddies.latest && { ...buddies.latest, figure: buildBuddy(buddies.latest.seed, buddies.latest.gym) })
const next = computed(() => buddies.now && { ...buddies.now, figure: buildBuddy(buddies.now.seed, buddies.now.gym) })
</script>

<template>
  <section v-if="fallen || next" class="grid gap-4 border-t border-line pt-5" aria-labelledby="gym-buddy" :style="gymStyle((next ?? fallen)!.gym)">
    <h2 id="gym-buddy" class="text-3xl">Gym buddy</h2>
    <p v-if="!buddies.beaten.length">Your workouts hit him too. Beat him and you keep a piece of his outfit.</p>
    <div aria-live="polite" :class="{ contents: !fallen }">
      <div v-if="fallen" class="buddy">
        <div class="wall"><FigureSprite :figure="fallen.figure" :pose="struck ? 'hit' : 'defeated'" :label="`${fallen.name}, beaten`" class="w-full" /></div>
        <div class="grid content-start gap-1">
          <h3 class="text-2xl">You beat {{ fallen.name }}</h3>
          <p>“{{ fallen.line }}”</p>
        </div>
      </div>
    </div>
    <div v-if="next" class="buddy">
      <div class="wall"><FigureSprite :figure="next.figure" :pose="struck && !fallen ? 'hit' : 'ready'" :label="`${next.name}, standing`" class="w-full" /></div>
      <div class="grid content-start gap-2">
        <h3 class="text-2xl">{{ next.name }}</h3>
        <p>“{{ next.line }}”</p>
        <p class="flex justify-between gap-4"><span class="font-bold">Health</span><span class="tabular-nums">{{ next.healthLeft }} / {{ next.health }}</span></p>
        <PlateBar :key="next.number" small :plates="8" :value="next.healthLeft" :max="next.health" :label="`${next.name}’s health`" />
        <p class="font-medium" aria-live="polite">{{ next.hint }}</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.buddy { display: grid; grid-template-columns: 6rem minmax(0, 1fr); gap: 1rem; }
.wall { align-self: start; overflow: hidden; background: linear-gradient(var(--floor), var(--floor)) bottom / 100% 1rem no-repeat, var(--wall); }
</style>
