import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const demo = resolve(root, 'fixtures/demo')

const result = await build({
  absWorkingDir: demo,
  entryPoints: ['src/shell.js'],
  bundle: true,
  splitting: true,
  format: 'esm',
  outdir: 'dist',
  metafile: true,
  write: false,
  logLevel: 'silent',
})

const target = resolve(root, 'fixtures/generated/metafile.json')
mkdirSync(dirname(target), { recursive: true })
writeFileSync(target, JSON.stringify(result.metafile, null, 2))
console.log(`wrote ${target} (${Object.keys(result.metafile.inputs).length} inputs)`)
