<script setup lang="ts">
const { at, stale } = defineProps<{ at: string | null; stale: boolean }>()
// The browser's clock, so nothing shows until the page runs there.
const now = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
const tick = () => { now.value = Date.now() }
watch(() => at, () => { if (now.value) tick() })
onMounted(() => { tick(); timer = setInterval(tick, 30_000) })
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <p class="min-h-6 text-sm text-card-quiet">
    <template v-if="now && at">Updated {{ agoText(at, now) }}.</template>
    <template v-if="stale"> Hevy isn’t answering, so your newest workouts may be missing. We’ll keep trying.</template>
  </p>
</template>
