import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '#shared': fileURLToPath(new URL('./shared', import.meta.url)) } },
  // server tests run a real database, which is slow on a busy computer
  test: { include: ['tests/**/*.test.ts'], testTimeout: 20_000 },
})
