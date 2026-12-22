<script setup lang="ts">
import { DARE } from '#shared/game/dares'
import type { GameView, PastFight } from '#shared/game/view'
import { drawSharePicture, PICTURE, sharePictureText } from '~/lib/share-picture'

const { fight, game } = defineProps<{ fight: PastFight; game: GameView }>()
const canvas = useTemplateRef('canvas')
const weights = ref(false)
const file = ref('')
const failed = ref(false)
const lines = computed(() => sharePictureText(fight, game.fighter.title, {
  weights: weights.value, unit: game.unit, buddies: game.fighter.loot.filter(l => l.weekStart === fight.weekStart && l.buddy && l.buddy !== DARE).length,
}))

let newest = 0
async function draw() {
  const mine = ++newest
  try {
    const blob = await drawSharePicture(canvas.value!, fight, game.fighter.figure, lines.value)
    if (mine !== newest) return
    URL.revokeObjectURL(file.value)
    file.value = URL.createObjectURL(blob)
    failed.value = false
  }
  catch { failed.value = true }
}
onMounted(draw)
// the words and the fighter come anew with every sync, usually unchanged
watch(() => JSON.stringify([lines.value, game.fighter.figure]), draw)
onBeforeUnmount(() => { newest++; URL.revokeObjectURL(file.value) })
</script>

<template>
  <section class="grid gap-4" aria-labelledby="share">
    <h2 id="share" class="text-3xl">Your picture</h2>
    <canvas ref="canvas" role="img" :aria-label="`Picture to share: ${lines.join('. ')}`" :width="PICTURE.width" :height="PICTURE.height" class="h-auto w-full max-w-sm" />
    <label v-if="fight.finisher?.kg" class="flex min-h-11 items-center gap-3"><input v-model="weights" type="checkbox" class="size-5 accent-plate">Show weights</label>
    <p v-if="failed" role="alert">Your browser couldn’t make the picture.</p>
    <a v-else-if="file" :href="file" :download="`last-rep-standing-${fight.weekStart}.png`" class="button button-main justify-self-start">Download picture</a>
    <p>Nothing is posted for you. Share it where you like.</p>
  </section>
</template>
