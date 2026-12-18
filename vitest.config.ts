import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const alias = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@foggle\/core$/, replacement: alias('./packages/core/src/index.ts') },
      { find: /^@foggle\/attribution$/, replacement: alias('./packages/attribution/src/index.ts') },
      { find: /^foggle$/, replacement: alias('./packages/react/src/index.ts') },
    ],
  },
  esbuild: { jsx: 'automatic' },
  test: {
    include: ['packages/*/test/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
})
