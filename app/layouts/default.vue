<script setup lang="ts">
const { data: about } = await useFetch('/api/about', { key: 'about' })
const LINKS = [['/fight', 'Fight'], ['/trophies', 'Trophies'], ['/settings', 'Settings']] as const
</script>

<template>
  <div class="mx-auto flex min-h-dvh max-w-6xl flex-col">
    <a href="#content" class="button absolute top-2 left-4 z-10 -translate-y-20 focus:translate-y-0">Skip to the page</a>
    <header class="flex flex-wrap items-center justify-between gap-x-6 px-4 py-2">
      <NuxtLink to="/" class="inline-flex min-h-11 items-center font-pixel text-xl font-bold">Last Rep Standing</NuxtLink>
      <nav v-if="about?.connected" aria-label="Game" class="flex gap-5">
        <NuxtLink v-for="[to, text] in LINKS" :key="to" :to="to" class="inline-flex min-h-11 items-center font-medium underline-offset-8 hover:underline" active-class="underline decoration-hot decoration-4">{{ text }}</NuxtLink>
      </nav>
    </header>
    <main id="content" class="grow pb-4"><slot /></main>
    <footer class="flex flex-wrap gap-x-6 px-4 py-6 text-sm">
      <p class="py-3">An independent project that uses the Hevy API. Not made, run or endorsed by Hevy.</p>
      <NuxtLink to="/privacy" class="py-3 underline underline-offset-4">Privacy</NuxtLink>
      <NuxtLink to="/demo" class="py-3 underline underline-offset-4">Demo</NuxtLink>
    </footer>
  </div>
</template>
