<script setup lang="ts">
import type { Unit } from '#shared/game/lines'
import type { DayScore } from '#shared/game/types'
import { critText } from '#shared/game/view'

const { days, unit } = defineProps<{ days: DayScore[]; unit: Unit }>()
const newestFirst = computed(() => days.toReversed())
const weekday = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })
</script>

<template>
  <ol class="grid gap-2">
    <li v-for="(d, i) in newestFirst" :key="d.day" class="grid grid-cols-[3rem_1fr] border-t border-line pt-2">
      <span class="font-bold">{{ weekday(d.day) }}</span>
      <ul v-if="d.workouts.length" class="grid gap-2">
        <li v-for="w in d.workouts" :key="w.id" class="min-w-0">
          <p class="flex justify-between gap-3"><span class="min-w-0 break-words">{{ w.title }}</span><span class="font-bold tabular-nums">{{ w.damage }}</span></p>
          <p v-for="c in w.crits" :key="c.title" class="text-sm">Critical hit: {{ critText(c, unit) }}</p>
        </li>
      </ul>
      <span v-else class="text-card-quiet">{{ i ? 'Rest' : 'Nothing yet today' }}</span>
    </li>
  </ol>
</template>
