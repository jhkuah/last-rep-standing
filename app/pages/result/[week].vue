<script setup lang="ts">
import { buildBoss } from '#shared/art/look'
import type { GameView } from '#shared/game/view'
import { critText } from '#shared/game/view'

definePageMeta({ middleware: 'lifter' })
useHead({ title: 'Result | Last Rep Standing' })

const week = computed(() => String(useRoute().params.week))
const find = ({ lastFight, trophies, replay }: GameView) => [...(lastFight ? [lastFight] : []), ...trophies, ...replay].find(f => f.weekStart === week.value)
</script>

<template>
  <GameGate v-slot="{ game }">
    <template v-for="fight in [find(game)]" :key="week">
      <div v-if="fight" class="grid gap-6">
        <section class="wall grid gap-4 p-4 text-ink">
          <h1 class="text-4xl sm:text-5xl lg:text-6xl">{{ fight.won ? `You beat ${fight.name}` : `${fight.name} got away` }}</h1>
          <div class="flex items-end justify-between sm:justify-start sm:gap-12">
            <figure v-if="fight.won" class="w-32 shrink-0 sm:w-64">
              <FigureSprite :figure="game.fighter.figure" :label="fighterLabel(game.fighter)" class="w-full" />
              <figcaption class="pt-1 text-center font-pixel font-medium text-white">{{ game.fighter.title }}</figcaption>
            </figure>
            <FigureSprite :figure="buildBoss(fight.bossId, fight.seed)" :pose="fight.won ? 'defeated' : 'ready'" :label="`${fight.name}, ${fight.won ? 'defeated' : 'standing'}`" class="mb-7 w-48 shrink-0 max-[359px]:-ml-8 sm:w-64" />
          </div>
        </section>
        <div class="mx-4 panel on-card grid items-start gap-8 lg:grid-cols-2">
          <section class="grid gap-4" aria-label="What happened">
            <p>Week of {{ dayLabel(fight.weekStart) }}<template v-if="fight.replayed">, replayed from before you connected</template>.</p>
            <template v-if="fight.won">
              <p v-if="fight.finisherTitle">The workout that finished him: <strong class="break-words">{{ fight.finisherTitle }}</strong>.</p>
              <p v-if="fight.finisher">Critical hit: {{ critText(fight.finisher, game.unit) }}.</p>
              <LootOffer :game="game" :week-start="fight.weekStart" />
            </template>
            <p v-else>That costs you nothing. Your parts and your title stay, and this week has its own boss.</p>
            <BuddyParts :game="game" :week-start="fight.weekStart" />
            <div class="flex flex-wrap gap-3">
              <NuxtLink to="/fight" class="button">Go to your fight</NuxtLink>
              <NuxtLink to="/trophies" class="button">See your trophies</NuxtLink>
            </div>
          </section>
          <SharePicture :fight="fight" :game="game" />
        </div>
      </div>
      <div v-else class="mx-4 panel on-card grid max-w-prose gap-4">
        <h1 class="text-4xl">No result for that week</h1>
        <p>Results are kept for your wins, your last week and the weeks we replayed.</p>
        <NuxtLink to="/fight" class="button justify-self-start">Go to your fight</NuxtLink>
      </div>
    </template>
  </GameGate>
</template>

<style scoped>
.wall {
  background:
    linear-gradient(var(--floor), var(--floor)) bottom / 100% 5.5rem no-repeat,
    repeating-linear-gradient(0deg, #0000 0 46px, #0001 46px 48px),
    repeating-linear-gradient(90deg, #0000 0 46px, #0001 46px 48px),
    var(--wall);
}
</style>
