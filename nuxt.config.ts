import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2026-12-22',
  telemetry: false,
  devtools: { enabled: false },
  css: ['~/assets/main.css'],
  vite: { plugins: [tailwindcss()] },
  typescript: { strict: true },
  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: 'Last Rep Standing',
      meta: [{ name: 'description', content: 'A weekly boss fight powered by your own Hevy workouts.' }],
    },
  },
})
