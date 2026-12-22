<script setup lang="ts">
import { buildBoss } from '#shared/art/look'
import type { PastFight } from '#shared/game/view'

const { fights, keep = null } = defineProps<{ fights: PastFight[]; /** Name of the part won in the most recent win. */ keep?: string | null }>()
const lastWin = computed(() => fights.find(f => f.won)?.weekStart)
</script>

<template>
  <ol class="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
    <li v-for="f in fights" :key="f.weekStart" class="flex items-center gap-3 bg-brick-deep p-2">
      <FigureSprite :figure="buildBoss(f.bossId, f.seed)" :pose="f.won ? 'defeated' : 'ready'" :size="64" label="" aria-hidden="true" class="shrink-0" />
      <p class="min-w-0">
        <span class="block font-pixel text-lg leading-tight font-medium wrap-anywhere">{{ f.name }}</span>
        <span>{{ f.won ? 'Defeated' : 'Escaped' }}</span>
        <span v-if="keep && f.weekStart === lastWin" class="block">You keep: {{ keep }}</span>
      </p>
    </li>
  </ol>
</template>
