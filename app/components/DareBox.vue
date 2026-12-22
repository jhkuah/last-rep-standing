<script setup lang="ts">
import type { DareView } from '#shared/game/dares'
import { partName } from '#shared/game/rewards'

/** The week's dare. The slot is for the part it gave. */
const { dare } = defineProps<{ dare: DareView }>()
defineEmits<{ swap: [] }>()
const heading = useId()
</script>

<template>
  <section class="grid gap-4 border-t border-line pt-5" :aria-labelledby="heading" :style="gymStyle(dare.gym)">
    <h2 :id="heading" class="text-3xl">Weekly dare</h2>
    <div class="buddy">
      <div class="buddy-wall"><FigureSprite :figure="dare.figure" :label="dare.name" class="w-full" /></div>
      <div class="grid content-start gap-2">
        <h3 class="text-2xl">{{ dare.name }}</h3>
        <p>“{{ dare.line }}”</p>
        <p class="font-medium">{{ dare.task }}</p>
      </div>
    </div>
    <div class="grid gap-2" aria-live="polite">
      <template v-if="dare.done">
        <p class="font-bold">You did it.</p>
        <slot />
        <p>The next dare comes on Monday.</p>
      </template>
      <p v-else>Do it and you keep his {{ partName(dare.prize.slot, dare.prize.part) }}. The boss won’t notice.</p>
    </div>
    <div v-if="dare.canSwap" class="grid justify-items-start gap-1">
      <button type="button" class="button" @click="$emit('swap')">Swap dare</button>
      <p>Not for you? Get another one, once a week.</p>
    </div>
    <slot name="swapped" />
  </section>
</template>
