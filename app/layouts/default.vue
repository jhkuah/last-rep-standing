<template>
  <div class="mx-auto flex min-h-dvh max-w-6xl flex-col">
    <header class="flex items-center justify-between gap-4 px-4 py-3">
      <NuxtLink to="/" class="font-pixel text-xl font-bold">Last Rep Standing</NuxtLink>
    </header>
    <main class="grow"><slot /></main>
    <footer class="px-4 py-6 text-sm">
      An independent project that uses the Hevy API. Not made, run or endorsed by Hevy.
    </footer>
  </div>
</template>
