<script setup lang="ts">
import { type LootPart, partName } from '#shared/game/rewards'

/** A part someone left, to wear or take off. */
const { part } = defineProps<{ part: LootPart & { worn: boolean } }>()
defineEmits<{ wear: [on: boolean] }>()
const words = useId()
</script>

<template>
  <div role="group" :aria-labelledby="words" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
    <p :id="words">You keep his <strong>{{ partName(part.slot, part.part) }}</strong></p>
    <!-- the boss's part is the big prize -->
    <button type="button" class="button" :class="{ 'button-main': !part.worn && !part.buddy }" @click="$emit('wear', !part.worn)">{{ part.worn ? 'Take off' : 'Wear it' }}</button>
  </div>
</template>
