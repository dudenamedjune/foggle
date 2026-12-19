import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Assembles publish/: the exact tree GitHub Pages serves, and the tree
// `site/serve.mjs` previews locally. Always rebuilds the demo and Studio
// bundles first so no stale dist can leak into the deploy.
//
//   /           site/ landing (serve.mjs excluded)
//   /agent.md   site/agent.md, instructions for coding agents
//   /docs/      site/docs/ plus the repo guide at /docs/guide.md
//   /deck/      site/deck/ public product deck
//   /engineers/ site/engineers/ architecture and audit page
//   /brand/     site/brand/ Icon A, Foggy v2-C, and favicon files
//   /light/     site-light/ landing
//   /demo/      demo/dist (Northstar demo app)
//   /studio/    dashboard/dist (foggle Studio)
//   /README.md  and /spec/MVP.md, the doc links the landing pages use
//   /.nojekyll  skip Jekyll processing on Pages

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(root, 'publish')

for (const dir of ['demo', 'dashboard']) {
  console.log(`building ${dir} ...`)
  execSync('node build.mjs', { cwd: resolve(root, dir), stdio: 'inherit' })
}

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

cpSync(resolve(root, 'site'), out, {
  recursive: true,
  filter: (src) => !src.endsWith('serve.mjs'),
})
cpSync(resolve(root, 'docs/guide.md'), resolve(out, 'docs/guide.md'))
cpSync(resolve(root, 'site-light'), resolve(out, 'light'), { recursive: true })
cpSync(resolve(root, 'demo/dist'), resolve(out, 'demo'), { recursive: true })
cpSync(resolve(root, 'dashboard/dist'), resolve(out, 'studio'), { recursive: true })
cpSync(resolve(root, 'README.md'), resolve(out, 'README.md'))
mkdirSync(resolve(out, 'spec'), { recursive: true })
cpSync(resolve(root, 'spec/MVP.md'), resolve(out, 'spec/MVP.md'))
writeFileSync(resolve(out, '.nojekyll'), '')

console.log(`pages bundle -> ${out}`)
