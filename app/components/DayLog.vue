<script setup lang="ts">
import type { BuddiesView } from '#shared/game/buddies'
import type { Unit } from '#shared/game/lines'
import type { DayScore, HeadStart } from '#shared/game/types'
import { critText } from '#shared/game/view'

/** The `part` slot offers what a beaten gym buddy left. `early` is the boss who came before his week, and what already hit him. */
const { days, unit, beaten, early = null } = defineProps<{ days: DayScore[]; unit: Unit; beaten: BuddiesView['beaten']; early?: { name: string; headStart: HeadStart | null } | null }>()
const newestFirst = computed(() => days.toReversed())
/** What a workout took off the boss who came early. Undefined for those that hit this week's boss. */
const onEarly = (id: string) => early?.headStart?.byWorkout[id]
const tooMuch = (id: string) => onEarly(id) === 0 && early!.headStart!.full
const weekday = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })
</script>

<template>
  <ol class="grid gap-2">
    <li v-for="(d, i) in newestFirst" :key="d.day" class="grid grid-cols-[3rem_1fr] border-t border-line pt-2">
      <span class="font-bold">{{ weekday(d.day) }}</span>
      <ul v-if="d.workouts.length" class="grid gap-2">
        <li v-for="w in d.workouts" :key="w.id" class="min-w-0">
          <p class="flex justify-between gap-3"><span class="min-w-0 break-words">{{ w.title }}</span><span v-if="!tooMuch(w.id)" class="font-bold tabular-nums">{{ onEarly(w.id) ?? w.damage }}</span></p>
          <p v-if="early && onEarly(w.id) !== undefined" class="text-sm">{{ tooMuch(w.id) ? `${early.name} takes no more before Monday` : `A head start on ${early.name}` }}</p>
          <p v-for="c in w.crits" :key="c.title" class="text-sm">Critical hit: {{ critText(c, unit) }}</p>
        </li>
        <li v-for="b in beaten.filter(b => b.day === d.day)" :key="b.number" class="grid gap-1">
          <p>Beat {{ b.name }}</p>
          <slot name="part" :buddy="b.number" />
        </li>
      </ul>
      <span v-else class="text-card-quiet">{{ i ? 'Rest' : 'Nothing yet today' }}</span>
    </li>
  </ol>
</template>
