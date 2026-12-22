<script setup lang="ts">
import { buildBoss } from '#shared/art/look'
import { bossName } from '#shared/game/bosses'
import { partName } from '#shared/game/rewards'

definePageMeta({ middleware: 'lifter' })
useHead({ title: 'Your first boss | Last Rep Standing' })
</script>

<template>
  <GameGate v-slot="{ game, fight }">
    <div class="grid gap-8 px-4">
      <section class="grid gap-4" aria-labelledby="replays">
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
