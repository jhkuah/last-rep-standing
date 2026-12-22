<script setup lang="ts">
import { buildFoe, type Figure } from '#shared/art/look'
import type { Pose } from '#shared/art/render'
import { bossName } from '#shared/game/bosses'
import { capital, GYMS } from '#shared/game/gyms'
import type { FightView } from '#shared/game/view'

const { view, fighter, fighterLabel, title } = defineProps<{ view: FightView; fighter: Figure; fighterLabel: string; title: string }>()

const name = computed(() => view.name)
const place = computed(() => {
  const { name: gym } = GYMS[view.gym]!
  return view.owner === null ? capital(gym) : `Owner of the ${gym}. Fights like ${bossName(view.setup)}.`
})
const boss = computed(() => buildFoe({ ...view.setup, owner: view.owner }))
const struck = useHit(() => view.score.damage)
const pose = computed<Pose>(() => (struck.value ? 'hit' : view.won ? 'defeated' : 'ready'))
</script>

<template>
  <!-- stays in view next to the longer panel -->
  <section class="arena relative text-ink lg:sticky lg:top-0 lg:h-[min(100vh,44rem)] lg:self-start" aria-labelledby="boss-name" :style="gymStyle(view.gym)">
    <GymRoom :gym="view.gym" />
    <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h1 id="boss-name" class="text-4xl sm:text-5xl lg:text-6xl">{{ name }}</h1>
      <p v-if="view.won" class="font-pixel text-2xl font-bold">Defeated</p>
      <p v-else-if="view.startsOn" class="font-medium">Starts Monday</p>
      <p v-else-if="view.daysLeft" class="font-medium">{{ view.daysLeft }} {{ view.daysLeft === 1 ? 'day' : 'days' }} left</p>
      <p v-else class="font-pixel text-2xl font-bold">Escaped</p>
      <p class="w-full font-medium">{{ place }}</p>
    </div>
    <p class="speech" aria-live="polite">{{ view.line }}</p>
    <div class="flex items-end justify-between">
      <figure class="w-32 shrink-0 sm:w-48 lg:w-64">
        <FigureSprite :figure="fighter" :label="fighterLabel" class="w-full" />
        <figcaption class="pt-1 text-center font-pixel font-medium text-white">{{ title }}</figcaption>
      </figure>
      <figure class="w-48 shrink-0 pb-7 max-[359px]:-ml-8 sm:w-72 lg:w-96" :class="{ 'walks-in': view.startsOn }">
        <FigureSprite :figure="boss" :pose="pose" :label="`${name}, ${view.won ? 'defeated' : 'standing'}`" class="w-full" />
      </figure>
    </div>
  </section>
</template>

<style scoped>
.arena {
  --floor-height: 5.5rem;
  display: flex; flex-direction: column; gap: 0.75rem; padding: 1rem; overflow: hidden; isolation: isolate;
  background: linear-gradient(var(--floor), var(--floor)) bottom / 100% var(--floor-height) no-repeat, var(--wall);
}
.speech {
  align-self: flex-end; margin-top: auto; max-width: 34ch; padding: 0.5rem 0.75rem; background: #fff; font-weight: 500;
  /* stepped corners, like the figures */
  clip-path: polygon(6px 0, calc(100% - 6px) 0, calc(100% - 6px) 6px, 100% 6px, 100% calc(100% - 6px), calc(100% - 6px) calc(100% - 6px), calc(100% - 6px) 100%, 6px 100%, 6px calc(100% - 6px), 0 calc(100% - 6px), 0 6px, 6px 6px);
}
/* a boss who comes early walks in, in steps like the rest of his movements */
.walks-in { animation: walk-in 0.9s steps(6, end); }
@keyframes walk-in { from { transform: translateX(110%); } }
@media (prefers-reduced-motion: reduce) { .walks-in { animation: none; } }
</style>
