<script setup lang="ts">
useHead({ title: 'Privacy | Last Rep Standing' })
const { data: about } = await useFetch('/api/about', { key: 'about' })
</script>

<template>
  <article class="mx-4 panel on-card grid max-w-3xl gap-6">
    <h1 class="text-5xl">Privacy</h1>
    <p>This page says what Last Rep Standing knows about you, why, and how to end it. The demo needs none of it: it runs in your browser and stores nothing.</p>

    <section class="grid gap-2">
      <h2 class="text-2xl">What we store</h2>
      <ul class="grid list-disc gap-1 pl-5">
        <li>Your Hevy user number and username.</li>
        <li>Your workouts from the last 16 weeks: title, date, exercises, and each set's weight, reps, distance and time. Notes, descriptions and routines are left out.</li>
        <li>The muscle each of your own exercises trains.</li>
        <li>Your fights, dares, trophies, won parts, fighter, time zone and settings.</li>
        <li>The keys Hevy gives us to read your workouts, encrypted.</li>
      </ul>
      <p>One cookie keeps you signed in for up to 180 days. Another exists for at most 10 minutes while you are on Hevy's page. There are no tracking cookies.</p>
    </section>

    <section class="grid gap-2">
      <h2 class="text-2xl">Why, and what allows it</h2>
      <p>Only to run your boss fights. We do it because you agreed when you connected. You can take that back at any time by disconnecting.</p>
    </section>

    <section class="grid gap-2">
      <h2 class="text-2xl">Who else sees it</h2>
      <p>Railway hosts the game and its database, and handles the data only on our behalf. Nobody else gets it. We don't sell it, show ads, use analytics, train AI, or compare you with other lifters.</p>
    </section>

    <section class="grid gap-2">
      <h2 class="text-2xl">How long we keep it</h2>
      <ul class="grid list-disc gap-1 pl-5">
        <li>Workouts older than 16 weeks are deleted. Results of past fights stay while you are connected.</li>
        <li>Disconnect in Settings and everything about you is deleted at once.</li>
        <li>If you remove the app inside Hevy, everything is deleted 7 days after we notice, in case it was a fault and not a goodbye.</li>
      </ul>
    </section>

    <section class="grid gap-2">
      <h2 class="text-2xl">Your rights</h2>
      <p>You can ask for a copy of your data, a correction, or its deletion, and you can complain to your country's data protection authority. Write to <a :href="`mailto:${about?.contact}`" class="font-medium underline underline-offset-4">{{ about?.contact }}</a>.</p>
    </section>

    <p>Last Rep Standing is independent of Hevy. What Hevy itself does with your data is described in Hevy's own privacy policy.</p>
  </article>
</template>
