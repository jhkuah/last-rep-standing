<script setup lang="ts">
import type { GameView } from '#shared/game/view'

/** The part a boss left, or with `buddy` that gym buddy's. Shows nothing when there is none. */
const { game, weekStart, buddy = 0 } = defineProps<{ game: GameView; weekStart: string; buddy?: number }>()
const { wear } = useGame()
const part = computed(() => game.fighter.loot.find(l => l.weekStart === weekStart && l.buddy === buddy))
</script>

<template>
  <WearPart v-if="part" :part="part" @wear="on => wear(weekStart, on, buddy)" />
</template>
