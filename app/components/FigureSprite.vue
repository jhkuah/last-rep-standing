<script setup lang="ts">
import type { Figure } from '#shared/art/look'
import { type Pose, renderFigure, SIZE } from '#shared/art/render'

/** Without `size` the parent decides the width. Multiples of 64 keep the pixels even. */
const { figure, pose = 'ready', size, label } = defineProps<{ figure: Figure; pose?: Pose; size?: number; label: string }>()

const canvas = useTemplateRef('canvas')
const frame = ref<0 | 1>(0)
const BOB_MS = 520

function draw() {
  canvas.value?.getContext('2d')?.putImageData(new ImageData(renderFigure(figure, pose, frame.value), SIZE, SIZE), 0, 0)
}
watch([() => figure, () => pose, frame], draw)

let bobbing: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  draw()
  const still = window.matchMedia('(prefers-reduced-motion: reduce)')
  bobbing = setInterval(() => {
    if (pose === 'ready' && !still.matches) frame.value = frame.value ? 0 : 1
  }, BOB_MS)
})
onBeforeUnmount(() => clearInterval(bobbing))
</script>

<template>
  <canvas
    ref="canvas" role="img" :aria-label="label" :width="SIZE" :height="SIZE" class="figure" :class="`figure-${pose}`"
    :style="size ? { width: `${size}px` } : undefined"
  />
</template>

<style scoped>
.figure { image-rendering: pixelated; max-width: 100%; aspect-ratio: 1; }
.figure-hit { transform: translateX(6%) rotate(4deg); }
.figure-defeated { transform: translateY(16%) rotate(90deg); }
</style>
