<script setup lang="ts">
import { buildFoe } from '#shared/art/look'
import { clearedText } from '#shared/game/gyms'
import type { FightView } from '#shared/game/view'

/** This week's boss after his fall, next to the one who came early. The slot offers what he left. */
const { view } = defineProps<{ view: FightView | null }>()
const boss = computed(() => view && { name: view.name, figure: buildFoe({ ...view.setup, owner: view.owner }) })
</script>

<template>
  <!-- always there, so a win is read out when it happens -->
  <div aria-live="polite">
    <section v-if="view && boss" class="panel on-card beaten" aria-labelledby="beaten" :style="gymStyle(view.gym)">
      <div class="wall"><FigureSprite :figure="boss.figure" pose="defeated" :label="`${boss.name}, defeated`" class="w-full" /></div>
      <div class="grid min-w-0 content-start gap-2">
        <h2 id="beaten" class="text-3xl wrap-anywhere">You beat {{ boss.name }}</h2>
        <p>“{{ view.line }}”</p>
        <p v-if="view.clears" class="font-bold">{{ clearedText(view.gym) }}</p>
      </div>
      <div class="actions"><slot /></div>
    </section>
  </div>
</template>

<style scoped>
.beaten { display: grid; grid-template-columns: 6rem minmax(0, 1fr); gap: 0.75rem 1rem; }
.wall { align-self: start; overflow: hidden; background: linear-gradient(var(--floor), var(--floor)) bottom / 100% 1rem no-repeat, var(--wall); }
.actions { grid-column: 1 / -1; display: grid; gap: 0.75rem; }
@media (width >= 64rem) {
  .beaten { grid-template-columns: 6rem minmax(0, 1fr) minmax(0, 24rem); }
  .actions { grid-column: auto; align-content: center; }
}
</style>
