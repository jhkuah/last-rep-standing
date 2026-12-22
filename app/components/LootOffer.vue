<script setup lang="ts">
import { partName } from '#shared/game/rewards'
import type { GameView } from '#shared/game/view'

/** The part won in one week, to wear or take off. Shows nothing when that week gave none. */
const { game, weekStart } = defineProps<{ game: GameView; weekStart: string }>()
const { wear } = useGame()
const part = computed(() => game.fighter.loot.find(l => l.weekStart === weekStart))
</script>

<template>
  <div v-if="part" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
    <p>You keep his <strong>{{ partName(part.slot, part.part) }}</strong>.</p>
    <button type="button" class="button" :class="{ 'button-main': !part.worn }" @click="wear(weekStart, !part.worn)">{{ part.worn ? 'Take off' : 'Wear it' }}</button>
  </div>
</template>
