<script setup lang="ts">
import type { FightView, GameView } from '#shared/game/view'

defineSlots<{ default: (props: { game: GameView; fight: FightView }) => unknown }>()
const game = useFreshGame()
</script>

<template>
  <slot v-if="game?.status === 'ready' && game.fight" :game="game" :fight="game.fight" />

  <div v-else-if="game?.status === 'reconnect'" class="mx-4 panel on-card grid max-w-prose gap-4">
    <h1 class="text-4xl">Connect again</h1>
    <p>Hevy no longer lets us read your workouts. Your trophies, fighter and fights are safe for 7 days. Connect within that time and you carry on where you were.</p>
    <NuxtLink to="/connect" class="button button-main justify-self-start">Connect with Hevy</NuxtLink>
  </div>

  <div v-else class="mx-4 panel grid max-w-prose gap-3" role="status">
    <h1 class="text-4xl">{{ game?.stale ? 'Hevy is busy' : 'Finding your boss' }}</h1>
    <p v-if="game?.stale">Hevy is busy. We'll keep trying. This page changes by itself when your workouts arrive.</p>
    <p v-else>Reading your last 16 weeks from Hevy. This takes a few seconds.</p>
  </div>
</template>
