<script setup lang="ts">
import { type FighterLook, LOOK_CHOICES } from '#shared/game/rewards'

const { look } = defineProps<{ look: FighterLook }>()
const emit = defineEmits<{ change: [look: FighterLook] }>()

const NAMES: Record<string, string> = { dad: 'Dad bod', chin: 'Big chin', buzz: 'Buzz cut', crew: 'Crew cut', flattop: 'Flat top' }
const HAIR_NAMES = ['Black', 'Dark brown', 'Brown', 'Light brown', 'Blond', 'Red', 'Grey', 'Midnight']
const SHAPES = [['build', 'Build'], ['head', 'Face'], ['hair', 'Hair'], ['beard', 'Beard']] as const
const COLOURS = [['skin', 'Skin'], ['hairColour', 'Hair colour']] as const
const nameOf = (option: string) => NAMES[option] ?? option[0]!.toUpperCase() + option.slice(1)
const pick = (part: Partial<FighterLook>) => emit('change', { ...look, ...part })
const roll = () => pick({ outfitSeed: crypto.getRandomValues(new Uint32Array(1))[0]! })
</script>

<template>
  <div class="grid gap-5">
    <fieldset v-for="[key, title] in SHAPES" :key="key">
      <legend class="mb-1 font-bold">{{ title }}</legend>
      <div class="flex flex-wrap gap-2">
        <label v-for="option in LOOK_CHOICES[key]" :key="option" class="choice">
          <input type="radio" class="sr-only" :name="key" :value="option" :checked="look[key] === option" @change="pick({ [key]: option })">
          <span class="flex min-h-11 items-center border-2 border-line px-3">{{ nameOf(option) }}</span>
        </label>
      </div>
    </fieldset>
    <fieldset v-for="[key, title] in COLOURS" :key="key">
      <legend class="mb-1 font-bold">{{ title }}</legend>
      <div class="flex flex-wrap gap-2">
        <label v-for="(option, i) in LOOK_CHOICES[key]" :key="option" class="choice">
          <input type="radio" class="sr-only" :name="key" :value="option" :checked="look[key] === option" :aria-label="key === 'skin' ? `Tone ${i + 1} of ${LOOK_CHOICES.skin.length}` : HAIR_NAMES[i]" @change="pick({ [key]: option })">
          <span class="swatch" :style="{ background: option }" />
        </label>
      </div>
    </fieldset>
    <div class="grid justify-items-start gap-1">
      <button type="button" class="button" @click="roll">Roll new colours</button>
      <p>Random colours for your shirt, shorts and shoes. Parts you won keep their own.</p>
    </div>
  </div>
</template>

<style scoped>
.choice { position: relative; cursor: pointer; }
.choice :checked + span { border-color: var(--card-ink); background: var(--card-ink); color: var(--card); font-weight: 700; }
.choice .swatch { display: block; width: 2.75rem; height: 2.75rem; border: 2px solid var(--line); }
.choice :checked + .swatch { border-width: 4px; outline: 2px solid var(--card); outline-offset: -8px; }
.choice :focus-visible + span { outline: 3px solid #2b6fd6; outline-offset: 2px; }
</style>
