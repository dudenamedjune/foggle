import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const alias = (p: string) => fileURLToPath(new URL(p, import.meta.url))

const resolve = {
  alias: [
    { find: /^@foggle\/core$/, replacement: alias('./packages/core/src/index.ts') },
    { find: /^@foggle\/audit$/, replacement: alias('./packages/audit/src/index.ts') },
    { find: /^@foggle\/a2ui-cards$/, replacement: alias('./packages/a2ui-cards/src/index.ts') },
    { find: /^foggle$/, replacement: alias('./packages/react/src/index.ts') },
  ],
}

const compiledOutputTests = [
  'scripts/build-npm-package.test.ts',
  'scripts/check-bundle-budget.test.ts',
  'packages/a2ui-cards/test/core-boundary.test.ts',
]

export default defineConfig({
  resolve,
  esbuild: { jsx: 'automatic' },
  test: {
    fileParallelism: false,
    projects: [
      {
        resolve,
        esbuild: { jsx: 'automatic' },
        test: {
          name: 'unit',
          include: ['packages/*/test/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
          exclude: compiledOutputTests,
          environment: 'node',
        },
      },
      {
        resolve,
        esbuild: { jsx: 'automatic' },
        test: {
          name: 'compiled-outputs',
          include: compiledOutputTests,
          environment: 'node',
        },
      },
    ],
  },
})
