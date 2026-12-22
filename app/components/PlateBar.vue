<script setup lang="ts">
/** A loaded bar. Damage strips plates from the right. */
const { value, max, label, plates = 12, small = false } = defineProps<{ value: number; max: number; label: string; plates?: number; small?: boolean }>()
const left = computed(() => Math.ceil(value / max * plates))
</script>

<template>
  <div
    class="barbell" :class="{ small }" role="meter" :aria-label="label" aria-valuemin="0" :aria-valuemax="max" :aria-valuenow="value"
    :aria-valuetext="`${value} of ${max}`"
  >
    <span v-for="n in plates" :key="n" class="plate" :class="{ stripped: n > left }" />
  </div>
</template>

<style scoped>
.barbell {
  display: flex; align-items: center; gap: 2px; height: 2.75rem; padding: 0 0.75rem 0 1.5rem;
  background: linear-gradient(#9aa3aa 0 35%, #6d757c 35%) center / 100% 0.5rem no-repeat;
}
.small { height: 1.5rem; padding: 0 0.5rem 0 0.75rem; background-size: 100% 0.375rem; }
.plate { flex: 1; height: 100%; background: linear-gradient(90deg, #ffffff40 0 25%, #0000 25% 80%, #00000038 80%), var(--plate); transition: transform 0.35s ease-in, opacity 0.35s; }
.plate:nth-child(4n) { height: 78%; background-color: var(--floor); }
.stripped { transform: translateY(1.5rem) rotate(12deg); opacity: 0; }
@media (prefers-color-scheme: dark) { .plate:nth-child(4n) { background-color: #7c858c; } }
@media (prefers-reduced-motion: reduce) { .plate { transition: none; } }
</style>
