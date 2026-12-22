<script setup lang="ts">
import { buildFoe } from '#shared/art/look'
import { GYMS, placeAt } from '#shared/game/gyms'
import type { GameView } from '#shared/game/view'

definePageMeta({ middleware: 'lifter' })
useHead({ title: 'Trophies | Last Rep Standing' })
const { setLook } = useGame()

/** Weeks without a trophy in which a gym buddy left something, newest first. */
const otherWeeks = ({ fighter, trophies }: GameView) =>
  [...new Set(fighter.loot.filter(l => l.buddy && !trophies.some(t => t.weekStart === l.weekStart)).map(l => l.weekStart))].reverse()
</script>

<template>
  <GameGate v-slot="{ game }">
    <div class="grid gap-4 lg:grid-cols-[2fr_3fr] lg:items-start lg:px-4">
      <!-- stays in view, so every change shows at once -->
      <section class="sticky top-0 z-10 flex items-center gap-4 bg-floor text-white lg:top-4 lg:grid lg:gap-0" aria-label="Your fighter" :style="gymStyle(placeAt(game.fighter.wins).gym)">
        <div class="wall grid shrink-0 justify-items-center lg:pt-4"><GymRoom :gym="placeAt(game.fighter.wins).gym" /><FigureSprite :figure="game.fighter.figure" :label="fighterLabel(game.fighter)" class="w-32 lg:w-80" /></div>
        <div class="grid gap-1 lg:justify-items-center lg:p-4">
          <p class="font-pixel text-2xl leading-none font-bold">{{ game.fighter.title }}</p>
          <p v-if="game.fighter.next">{{ game.fighter.next.wins - game.fighter.wins }} more {{ game.fighter.next.wins - game.fighter.wins === 1 ? 'win' : 'wins' }} to {{ game.fighter.next.title }}</p>
          <p v-else>That’s the highest title there is.</p>
        </div>
      </section>

      <div class="grid gap-4 px-4 lg:px-0">
        <section class="panel on-card grid gap-4">
          <h1 id="trophies" class="text-5xl">Trophies</h1>
          <p v-if="!game.trophies.length">None yet. Beat a boss and he goes up here, with a piece of his outfit for you to wear.</p>
          <ol v-else aria-labelledby="trophies" class="grid">
            <li v-for="f in game.trophies" :key="f.weekStart" class="grid grid-cols-[4rem_1fr] items-center gap-x-4 gap-y-1 border-t border-line py-3">
              <FigureSprite :figure="buildFoe(f)" pose="defeated" :size="64" label="" aria-hidden="true" class="self-start" />
              <div class="grid min-w-0 gap-1">
                <NuxtLink :to="`/result/${f.weekStart}`" class="font-pixel text-2xl leading-tight font-bold wrap-anywhere underline-offset-4 hover:underline">{{ f.name }}</NuxtLink>
                <p class="text-card-quiet">Week of {{ dayLabel(f.weekStart) }}{{ f.replayed ? ', replayed' : '' }}</p>
                <p v-if="f.clears">Cleared the {{ GYMS[f.gym]!.name }}</p>
                <LootOffer :game="game" :week-start="f.weekStart" />
                <BuddyParts :game="game" :week-start="f.weekStart" />
              </div>
            </li>
          </ol>
          <p v-if="game.trophies.some(f => f.replayed)" class="text-sm text-card-quiet">Replayed weeks are from before you connected. They don’t count towards your title.</p>
        </section>
        <GymTour :wins="game.fighter.wins" open class="panel on-card" />
        <section v-if="otherWeeks(game).length" class="panel on-card grid gap-4" aria-labelledby="buddies">
          <h2 id="buddies" class="text-3xl">From gym buddies</h2>
          <p>Parts from weeks when the boss got away, or is still standing.</p>
          <ol class="grid">
            <li v-for="week in otherWeeks(game)" :key="week" class="border-t border-line py-3">
              <BuddyParts :game="game" :week-start="week" :title="`Week of ${dayLabel(week)}`" />
            </li>
          </ol>
        </section>
        <section class="panel on-card grid gap-4">
          <h2 class="text-3xl">Change your look</h2>
          <FighterLooks :look="game.fighter.look" @change="setLook" />
        </section>
      </div>
    </div>
  </GameGate>
</template>

<style scoped>
.wall { position: relative; isolation: isolate; background: var(--wall); }
/* keeps what has focus clear of the fighter above */
.panel :deep(:is(a, button, input)) { scroll-margin-top: 10rem; }
</style>
