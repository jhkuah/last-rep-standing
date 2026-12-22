<script setup lang="ts">
import { buildBoss, type Figure } from '#shared/art/look'
import type { Pose } from '#shared/art/render'
import { bossName } from '#shared/game/bosses'
import type { FightView } from '#shared/game/view'

const { view, fighter, fighterLabel, title } = defineProps<{ view: FightView; fighter: Figure; fighterLabel: string; title: string }>()

const HIT_MS = 450
const name = computed(() => bossName(view.setup))
const boss = computed(() => buildBoss(view.setup.bossId, view.setup.seed))
const struck = ref(false)
const pose = computed<Pose>(() => (struck.value ? 'hit' : view.won ? 'defeated' : 'ready'))

let recover: ReturnType<typeof setTimeout> | undefined
watch(() => view.score.damage, (now, before) => {
  if (now <= before) return
  struck.value = true
  clearTimeout(recover)
  recover = setTimeout(() => (struck.value = false), HIT_MS)
})
onBeforeUnmount(() => clearTimeout(recover))
</script>

<template>
  <section class="arena text-ink" aria-labelledby="boss-name">
    <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h1 id="boss-name" class="text-4xl sm:text-5xl lg:text-6xl">{{ name }}</h1>
      <p v-if="view.won" class="font-pixel text-2xl font-bold">Defeated</p>
      <p v-else-if="view.daysLeft" class="font-medium">{{ view.daysLeft }} {{ view.daysLeft === 1 ? 'day' : 'days' }} left</p>
      <p v-else class="font-pixel text-2xl font-bold">Escaped</p>
    </div>
    <p class="speech" aria-live="polite">{{ view.line }}</p>
    <div class="flex items-end justify-between">
      <figure class="w-32 shrink-0 sm:w-48 lg:w-64">
        <FigureSprite :figure="fighter" :label="fighterLabel" class="w-full" />
        <figcaption class="pt-1 text-center font-pixel font-medium text-white">{{ title }}</figcaption>
      </figure>
      <figure class="w-48 shrink-0 pb-7 max-[359px]:-ml-8 sm:w-72 lg:w-96">
        <FigureSprite :figure="boss" :pose="pose" :label="`${name}, ${view.won ? 'defeated' : 'standing'}`" class="w-full" />
      </figure>
    </div>
  </section>
</template>

<style scoped>
.arena {
  display: flex; flex-direction: column; gap: 0.75rem; padding: 1rem; overflow: hidden;
  background:
    linear-gradient(var(--floor), var(--floor)) bottom / 100% 5.5rem no-repeat,
    repeating-linear-gradient(0deg, #0000 0 46px, #0001 46px 48px),
    repeating-linear-gradient(90deg, #0000 0 46px, #0001 46px 48px),
    var(--wall);
}
.speech {
  align-self: flex-end; margin-top: auto; max-width: 34ch; padding: 0.5rem 0.75rem; background: #fff; font-weight: 500;
  /* stepped corners, like the figures */
  clip-path: polygon(6px 0, calc(100% - 6px) 0, calc(100% - 6px) 6px, 100% 6px, 100% calc(100% - 6px), calc(100% - 6px) calc(100% - 6px), calc(100% - 6px) 100%, 6px 100%, 6px calc(100% - 6px), 0 calc(100% - 6px), 0 6px, 6px 6px);
}
</style>
