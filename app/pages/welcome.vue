<script setup lang="ts">
import { buildBoss } from '#shared/art/look'
import { bossName } from '#shared/game/bosses'
import { partName } from '#shared/game/rewards'
import type { PastFight } from '#shared/game/view'

definePageMeta({ middleware: 'lifter' })
useHead({ title: 'Your first boss | Last Rep Standing' })

/** The Gymtimidator stands in while there is too little history to choose from. */
const tooNew = (replay: PastFight[]) => replay.every(f => f.bossId === 'gymtimidator' && !f.won)
</script>

<template>
  <GameGate v-slot="{ game, fight }">
    <div class="grid gap-8 px-4">
      <section v-if="tooNew(game.replay)" class="grid gap-4">
        <h1 class="text-4xl sm:text-5xl">Your first boss</h1>
        <p class="max-w-prose">There are too few workouts in your Hevy account to replay your last weeks. This week counts from now.</p>
      </section>
      <section v-else class="grid gap-4" aria-labelledby="replays">
        <h1 id="replays" class="text-4xl sm:text-5xl">Your last 4 weeks</h1>
        <p class="max-w-prose">Here is how your recent weeks would have gone. They're practice: your titles start counting now.</p>
        <ReplayList :fights="game.replay" :keep="game.fighter.loot[0] ? partName(game.fighter.loot[0].slot, game.fighter.loot[0].part) : null" />
      </section>
      <section class="panel on-card flex flex-wrap items-center gap-x-6 gap-y-3" aria-labelledby="now">
        <FigureSprite :figure="buildBoss(fight.setup.bossId, fight.setup.seed)" label="" aria-hidden="true" class="w-32 bg-wall sm:w-48" />
        <div class="grid gap-3">
          <p>Now fighting</p>
          <h2 id="now" class="text-4xl">{{ bossName(fight.setup) }}</h2>
          <p class="max-w-prose">{{ fight.line }}</p>
          <NuxtLink to="/fight" class="button button-main justify-self-start">Fight</NuxtLink>
        </div>
      </section>
    </div>
  </GameGate>
</template>
