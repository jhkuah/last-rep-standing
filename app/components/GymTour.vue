<script setup lang="ts">
import { capital, GYMS, placeAt, tourHint } from '#shared/game/gyms'

/** The road through the gyms. `open` shows every stop, otherwise they are a tap away. */
const { wins, open = false } = defineProps<{ wins: number; open?: boolean }>()
const stops = computed(() => GYMS.map(({ name, title, wins: needed }, gym) => {
  const cleared = wins >= needed
  const here = !cleared && gym === placeAt(wins).gym
  return { gym, name: capital(name), title, cleared, here, status: cleared ? 'Cleared' : here ? `${wins} of ${needed} ${needed === 1 ? 'win' : 'wins'}` : `${needed} wins` }
}))
const heading = useId()
</script>

<template>
  <section class="grid grid-cols-1 gap-3" :aria-labelledby="heading">
    <h2 :id="heading" class="text-3xl">Gym tour</h2>
    <ol class="flex gap-1" aria-hidden="true">
      <li v-for="s in stops" :key="s.gym" class="stop" :class="{ here: s.here, ahead: !s.here && !s.cleared }" :style="gymStyle(s.gym)">
        <GymRoom :gym="s.gym" />
        <svg v-if="s.cleared" viewBox="0 0 9 7" class="tick" shape-rendering="crispEdges"><path d="M0 3h2v1h1v1h1V4h1V3h1V2h1V1h1V0h1v2H8v1H7v1H6v1H5v1H4v1H3V6H2V5H1V4H0z" /></svg>
      </li>
    </ol>
    <p class="font-medium" aria-live="polite">{{ tourHint(wins) }}</p>
    <component :is="open ? 'div' : 'details'">
      <summary v-if="!open" class="flex min-h-11 w-fit cursor-pointer items-center font-medium underline underline-offset-4">See every stop</summary>
      <ol class="grid">
        <li v-for="s in stops" :key="s.gym" class="flex flex-wrap justify-between gap-x-4 border-t border-line py-2" :aria-current="s.here ? 'step' : undefined">
          <span :class="{ 'font-bold': s.here }">{{ s.name }}</span>
          <span class="tabular-nums" :class="s.here ? 'font-bold' : 'text-card-quiet'">{{ s.status }}<template v-if="!s.cleared">, {{ s.title }}</template></span>
        </li>
      </ol>
    </component>
  </section>
</template>

<style scoped>
.stop { position: relative; isolation: isolate; flex: 1; aspect-ratio: 1; display: grid; place-items: center; overflow: hidden; border: 2px solid var(--line); background: var(--wall); --floor-height: 18%; }
.stop::after { content: ''; position: absolute; z-index: -1; inset: auto 0 0; height: 18%; background: var(--floor); }
.here { border: 4px solid var(--card-ink); }
.ahead { opacity: 0.45; filter: grayscale(1); }
.tick { width: 60%; padding: 12%; background: var(--ink); fill: var(--hot); }
summary::marker { content: ''; }
summary::-webkit-details-marker { display: none; }
</style>
