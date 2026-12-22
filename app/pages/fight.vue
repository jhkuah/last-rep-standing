<script setup lang="ts">
import { DARE } from '#shared/game/dares'

definePageMeta({ middleware: 'lifter' })
useHead({ title: 'This week’s fight | Last Rep Standing' })

const { swap, swapDare, setRecovery } = useGame()
const swapped = ref(false)
const dareSwapped = ref(false)
</script>

<template>
  <GameGate v-slot="{ game, fight }">
    <BeatenBoss :view="game.beaten">
      <template v-if="game.beaten">
        <LootOffer :game="game" :week-start="game.beaten.setup.weekStart" />
        <NuxtLink :to="`/result/${game.beaten.setup.weekStart}`" class="button">See your result</NuxtLink>
      </template>
    </BeatenBoss>
    <div class="grid lg:grid-cols-[3fr_2fr]">
      <!-- a new boss is a new stage, so changing him never looks like a hit -->
      <FightStage :key="`${fight.setup.weekStart} ${fight.setup.seed} ${fight.recovery}`" :view="fight" :fighter="game.fighter.figure" :fighter-label="fighterLabel(game.fighter)" :title="game.fighter.title" />
      <div class="panel on-card grid content-start gap-5">
        <FightBars :view="fight" />
        <p class="text-lg font-medium" aria-live="polite">{{ fight.hint }}</p>

        <p v-if="fight.setup.bossId === 'gymtimidator' && !fight.won">
          New here? <NuxtLink to="/demo" class="font-medium underline underline-offset-4">Play the demo</NuxtLink> to see how a whole week can go.
        </p>

        <GymTour :wins="game.fighter.wins" class="border-t border-line pt-5" />

        <!-- the days, the gym buddies and the dare are this week's, also when the next boss is here -->
        <template v-for="week in [game.beaten ?? fight]" :key="week.setup.weekStart">
          <BuddyBox v-if="game.buddies" :buddies="game.buddies" :damage="week.score.fullDamage" />
          <DareBox v-if="game.dare" :dare="game.dare" @swap="swapDare().then(done => (dareSwapped = done))">
            <LootOffer :game="game" :week-start="week.setup.weekStart" :buddy="DARE" />
            <template #swapped><p role="status" :class="{ 'sr-only': !dareSwapped }">{{ dareSwapped ? 'That was this week’s swap.' : '' }}</p></template>
          </DareBox>
          <DayLog :days="week.score.days" :unit="game.unit" :beaten="game.buddies?.beaten ?? []" :early="fight.startsOn ? { name: fight.name, headStart: fight.score.headStart } : null">
            <template #part="{ buddy }"><LootOffer :game="game" :week-start="week.setup.weekStart" :buddy="buddy" /></template>
          </DayLog>
        </template>
        <UpdatedAt :at="game.updatedAt" :stale="game.stale" />

        <section v-if="!fight.won" class="grid gap-4 border-t border-line pt-5" aria-label="Change this fight">
          <div v-if="fight.canSwap" class="grid justify-items-start gap-1">
            <button type="button" class="button" @click="swap().then(done => (swapped = done))">{{ fight.owner === null ? 'Swap boss' : 'Swap his weak spot' }}</button>
            <p>{{ fight.owner === null ? 'Not him? Get another boss, once a week.' : 'Doesn’t suit you? He gets another one, once a week.' }}</p>
          </div>
          <p role="status" :class="{ 'sr-only': !swapped }">{{ swapped ? `${fight.owner === null ? 'A new boss is here' : 'He fights in another way now'}. That was ${fight.startsOn ? 'next' : 'this'} week’s swap.` : '' }}</p>
          <div class="grid justify-items-start gap-1">
            <button type="button" class="button" :disabled="!fight.recovery && !!fight.recoveryFrom" aria-describedby="recovery" @click="setRecovery(!fight.recovery)">
              {{ fight.recovery ? 'End Recovery week' : 'Start Recovery week' }}
            </button>
            <p id="recovery">
              <template v-if="fight.recovery">You get it back if you end it before you win.</template>
              <template v-else-if="fight.recoveryFrom">You can use it again from {{ dayLabel(fight.recoveryFrom) }}.</template>
              <template v-else>Taking it easy{{ fight.startsOn ? ' next week' : '' }}? Half the health and no armour, once every 4 weeks.</template>
            </p>
          </div>
        </section>
        <NuxtLink v-if="game.lastFight" :to="`/result/${game.lastFight.weekStart}`" class="inline-flex min-h-11 items-center justify-self-start font-medium underline underline-offset-4">Last week’s result</NuxtLink>
      </div>
    </div>
  </GameGate>
</template>
