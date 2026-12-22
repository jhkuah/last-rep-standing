<script setup lang="ts">
import { buildBoss } from '#shared/art/look'
import { BOSS_NAMES } from '#shared/game/bosses'
import type { BossId } from '#shared/game/types'

const { data: about } = await useFetch('/api/about', { key: 'about' })
const SEEDS: Record<BossId, number> = { dodger: 11, benchula: 4, winkle: 7, gymtimidator: 21, plateaupus: 3, ghost: 15, snowman: 9, past: 30 }
const bosses = (Object.keys(SEEDS) as BossId[]).map(id => ({ id, name: BOSS_NAMES[id], figure: buildBoss(id, SEEDS[id]) }))
</script>

<template>
  <div class="grid gap-8">
    <section class="grid gap-5 px-4 pt-4 lg:pt-8">
      <h1 class="max-w-[16ch] text-5xl sm:text-6xl lg:text-7xl">Beat this week's boss with your real workouts</h1>
      <p class="max-w-prose text-lg">
        Every Monday a gym guy turns up, picked from how you train. Every set you log in Hevy hits him, and one of his gym buddies too. The boss takes a good week. A buddy takes one normal workout. Beat either and you keep a piece of his outfit.
      </p>
      <div class="flex flex-wrap gap-3">
        <NuxtLink v-if="about?.connected" to="/fight" class="button button-main">Go to your fight</NuxtLink>
        <template v-else>
          <NuxtLink to="/demo" class="button button-main">Play the demo</NuxtLink>
          <NuxtLink to="/connect" class="button">Connect with Hevy</NuxtLink>
        </template>
      </div>
    </section>

    <section class="wall px-2 pt-6 pb-4 text-ink" aria-labelledby="bosses">
      <h2 id="bosses" class="px-2 text-3xl">Who might be waiting</h2>
      <ul class="grid grid-cols-2 gap-y-2 pt-4 sm:grid-cols-4">
        <li v-for="b in bosses" :key="b.id" class="grid justify-items-center text-center">
          <FigureSprite :figure="b.figure" label="" aria-hidden="true" class="w-32 lg:w-48" />
          <span class="w-full bg-floor px-1 py-2 font-pixel text-lg leading-tight font-medium text-white">{{ b.name }}</span>
        </li>
      </ul>
    </section>

    <section class="grid gap-6 px-4 sm:grid-cols-2 lg:grid-cols-3">
      <div>
        <h2 class="mb-2 text-2xl">He knows your habits</h2>
        <p>More than ten days with no legs logged can bring the Leg Day Dodger. His armour halves your damage until you do the one thing he is counting on you not to do.</p>
      </div>
      <div>
        <h2 class="mb-2 text-2xl">Every set is a hit</h2>
        <p>Beat your best from the last 28 days for a critical hit. Rest days make the next workout stronger. Two sets past your usual day, more sets do nothing, so junk volume won't help.</p>
      </div>
      <div>
        <h2 class="mb-2 text-2xl">You keep his shorts</h2>
        <p>Dress your fighter in what you win. When a boss falls, the next walks in, and later workouts give you a head start on him. Lose, and it costs you nothing.</p>
      </div>
      <div>
        <h2 class="mb-2 text-2xl">Seven gyms, one arena</h2>
        <p>Your wins take you from a garage gym to the arena. Every gym after the garage has an owner to beat before you move on, and every gym you clear earns you a title.</p>
      </div>
      <div>
        <h2 class="mb-2 text-2xl">I dare you to rest</h2>
        <p>Each week a gym buddy dares you to do something you rarely do: take two days off, warm up, go lighter, or say hello to a lift you left behind. Never to lift heavier or train more.</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.wall {
  background: repeating-linear-gradient(0deg, #0000 0 46px, #0001 46px 48px), repeating-linear-gradient(90deg, #0000 0 46px, #0001 46px 48px), var(--wall);
}
</style>
