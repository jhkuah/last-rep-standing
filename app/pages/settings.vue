<script setup lang="ts">
import type { MuscleGroup } from '#shared/game/types'

definePageMeta({ middleware: 'lifter' })
useHead({ title: 'Settings | Last Rep Standing' })

const UNITS = [['kg', 'Kilograms'], ['lb', 'Pounds']] as const
const MUSCLES: [MuscleGroup, string][] = [['legs', 'Legs'], ['back', 'Back'], ['chest', 'Chest'], ['shoulders', 'Shoulders'], ['arms', 'Arms'], ['core', 'Core']]

const { game, problem, setSettings } = useGame()
const saved = ref(false)
const gone = ref(false)
const failed = ref(false)
const dialog = useTemplateRef('dialog')

async function save(settings: Parameters<typeof setSettings>[0]) {
  saved.value = false
  saved.value = await setSettings(settings)
}
const toggle = (muscle: MuscleGroup, out: boolean) => {
  const others = (game.value?.excluded ?? []).filter(m => m !== muscle)
  return save({ excluded: out ? [...others, muscle] : others })
}
async function disconnect() {
  failed.value = false
  try { await $fetch('/api/account', { method: 'DELETE' }) }
  catch { failed.value = true; return }
  dialog.value?.close()
  gone.value = true
  game.value = null
  await refreshNuxtData('about')
}
</script>

<template>
  <div v-if="gone" class="mx-4 panel on-card grid max-w-prose gap-4" role="status">
    <h1 class="text-4xl">You're disconnected</h1>
    <p>Everything we stored about you is deleted.</p>
    <p>To remove the app in Hevy as well, open Hevy's settings, then Apps and AI plugins.</p>
    <NuxtLink to="/" class="button justify-self-start">Go to the start page</NuxtLink>
  </div>

  <div v-else-if="game" class="mx-4 panel on-card grid max-w-3xl gap-8">
    <h1 class="text-5xl">Settings</h1>

    <fieldset class="grid gap-1">
      <legend class="mb-1 font-pixel text-2xl font-bold">Weights</legend>
      <label v-for="[unit, text] in UNITS" :key="unit" class="flex min-h-11 items-center gap-3">
        <input type="radio" name="unit" :value="unit" :checked="game.unit === unit" class="size-5 accent-plate" @change="save({ unit })">{{ text }}
      </label>
    </fieldset>

    <fieldset class="grid gap-1">
      <legend class="mb-1 font-pixel text-2xl font-bold">Leave out a muscle</legend>
      <p class="mb-1 max-w-prose">Injured, or training around something? No boss will use a muscle you tick here. Its sets still do damage.</p>
      <div class="grid grid-cols-2 sm:grid-cols-3">
        <label v-for="[muscle, text] in MUSCLES" :key="muscle" class="flex min-h-11 items-center gap-3">
          <input type="checkbox" :checked="game.excluded.includes(muscle)" class="size-5 accent-plate" @change="toggle(muscle, ($event.target as HTMLInputElement).checked)">{{ text }}
        </label>
      </div>
    </fieldset>
    <p role="status" class="min-h-6 font-medium">{{ problem || (saved ? 'Saved' : '') }}</p>

    <section class="grid gap-3 border-t border-line pt-5">
      <h2 class="text-2xl">Disconnect from Hevy</h2>
      <p class="max-w-prose">You're connected as {{ game.username }}. Disconnecting deletes your fights, trophies, fighter and stored workouts. Hevy itself is not changed.</p>
      <button type="button" class="button justify-self-start" @click="dialog?.showModal()">Disconnect</button>
    </section>

    <dialog ref="dialog" aria-labelledby="sure" class="on-card m-auto max-w-md border-4 border-card-ink bg-card p-5 text-card-ink backdrop:bg-black/60">
      <div class="grid gap-4">
        <h2 id="sure" class="text-3xl">Delete everything?</h2>
        <p>Your fights, trophies and fighter are deleted now. This cannot be undone.</p>
        <p v-if="failed" role="alert" class="font-medium">That didn't work, and nothing was deleted. Try again.</p>
        <div class="flex flex-wrap gap-3">
          <button type="button" class="button button-main" @click="dialog?.close()">Keep my game</button>
          <button type="button" class="button" @click="disconnect">Delete everything</button>
        </div>
      </div>
    </dialog>
  </div>
</template>
