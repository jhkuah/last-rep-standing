<script setup lang="ts">
import { renderRoom, ROOM } from '#shared/art/rooms'

/** A gym's wall, behind everything else in its parent. It ends `--floor-height` above the bottom. */
const { gym } = defineProps<{ gym: number }>()
const canvas = useTemplateRef('canvas')
const draw = () => canvas.value?.getContext('2d')?.putImageData(new ImageData(renderRoom(gym), ROOM.width, ROOM.height), 0, 0)
watch(() => gym, draw)
onMounted(draw)
</script>

<template>
  <canvas ref="canvas" aria-hidden="true" class="room" :width="ROOM.width" :height="ROOM.height" />
</template>

<style scoped>
.room {
  position: absolute; z-index: -1; top: 0; left: 0; width: 100%; height: calc(100% - var(--floor-height, 0px));
  object-fit: cover; object-position: center bottom; image-rendering: pixelated;
}
</style>
