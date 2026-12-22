<script setup lang="ts">
import { partName } from '#shared/game/rewards'
import type { GameView } from '#shared/game/view'

/** Everything the gym buddies left in one week. Each button puts its part on or off. */
const { game, weekStart, title = 'From gym buddies' } = defineProps<{ game: GameView; weekStart: string; title?: string }>()
const { wear } = useGame()
const parts = computed(() => game.fighter.loot.filter(l => l.weekStart === weekStart && l.buddy))
const label = useId()
</script>

<template>
  <div v-if="parts.length" role="group" :aria-labelledby="label" class="grid gap-2">
    <p :id="label" class="text-card-quiet">{{ title }}</p>
    <div class="flex flex-wrap gap-2">
      <button v-for="l in parts" :key="l.buddy" type="button" class="button" :class="{ worn: l.worn }" :aria-pressed="l.worn" @click="wear(weekStart, !l.worn, l.buddy)">
        {{ partName(l.slot, l.part) }} <span class="sr-only">from {{ l.from }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.worn { background: var(--card-ink); color: var(--card); }
</style>
