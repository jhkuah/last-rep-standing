<script setup lang="ts">
useHead({ title: 'Connect with Hevy | Last Rep Standing' })

const PROBLEMS: Record<string, string> = {
  declined: 'No problem, nothing was connected. You can still play the demo below.',
  again: 'That visit to Hevy took too long or came from another window. Start again here.',
  invite: 'That code doesn’t work. Check it and try again.',
  zone: 'We couldn’t read your time zone, which decides when your week starts. Check your device’s settings and try again.',
  agree: 'Tick the box first, so we know you want us to read your workouts.',
  busy: 'Hevy isn’t answering right now. Try again in a few minutes.',
}
const { data: about } = await useFetch('/api/about', { key: 'about' })
const route = useRoute()
const problem = computed(() => PROBLEMS[String(route.query.problem ?? '')])
const agreed = ref(false)
const timeZone = ref('')
onMounted(() => { timeZone.value = Intl.DateTimeFormat().resolvedOptions().timeZone })
</script>

<template>
  <div class="grid gap-6 px-4">
    <h1 class="text-5xl">Connect with Hevy</h1>
    <p v-if="problem" role="alert" class="max-w-prose border-4 border-hot bg-brick-deep p-3 font-medium">{{ problem }}</p>

    <div class="panel on-card grid max-w-3xl gap-6">
      <dl class="grid gap-4">
        <div>
          <dt class="font-bold">What we read</dt>
          <dd>Your workouts from the last 16 weeks and new ones as you save them, your exercise list, and your username. Hevy also offers us your profile picture. We don't keep it.</dd>
        </div>
        <div>
          <dt class="font-bold">Why</dt>
          <dd>To pick your bosses, work out your damage and replay your last four weeks.</dd>
        </div>
        <div>
          <dt class="font-bold">What we change in Hevy</dt>
          <dd>Nothing. We only have permission to read.</dd>
        </div>
        <div>
          <dt class="font-bold">Who gets it</dt>
          <dd>Only this game and Railway, the company that hosts it. No ads, no analytics, no AI, and no other lifter sees your training.</dd>
        </div>
        <div>
          <dt class="font-bold">How to stop</dt>
          <dd>Disconnect in Settings and everything is deleted at once. The <NuxtLink to="/privacy" class="underline underline-offset-4">privacy page</NuxtLink> has the details.</dd>
        </div>
      </dl>
      <p>Last Rep Standing is an independent project. Hevy did not make it and does not run it.</p>

      <form action="/api/auth/start" method="get" class="grid gap-4 border-t border-line pt-5">
        <input type="hidden" name="timeZone" :value="timeZone">
        <label class="flex min-h-11 items-center gap-3 font-medium">
          <input v-model="agreed" type="checkbox" name="agree" value="yes" class="size-6 shrink-0 accent-plate">
          Use my Hevy workouts to run my boss fights
        </label>
        <div v-if="about?.needsInvite" class="grid gap-1">
          <label for="invite" class="font-medium">Invite code</label>
          <input id="invite" name="invite" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="invite-help" class="min-h-11 max-w-xs border-2 border-card-ink bg-card px-3">
          <p id="invite-help" class="text-sm text-card-quiet">Hevy lets a new app connect only a few accounts, so for now you need a code. The demo needs none.</p>
        </div>
        <div class="flex flex-wrap gap-3">
          <button type="submit" class="button button-main" :disabled="!agreed">Continue to Hevy</button>
          <NuxtLink to="/demo" class="button">Play the demo</NuxtLink>
        </div>
      </form>
    </div>
  </div>
</template>
