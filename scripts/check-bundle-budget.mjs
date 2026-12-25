import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { withWorkspaceCompileLock } from './workspace-compile-lock.mjs'

const CORE_DIST_JS_RAW_BUDGET = 72_000
const CORE_DIST_JS_GZIP_BUDGET = 22_000
const CORE_MIN_RAW_BUDGET = 30_000
const CORE_MIN_GZIP_BUDGET = 11_000

const UI_PACKAGE_NAMES = new Set([
  'react',
  'react-dom',
  'lit',
  'preact',
  'vue',
  'svelte',
  '@lit/reactive-element',
  '@lit/react',
])

const UI_IMPORT = /(?:from|import)\s+['"](?:react(?:-dom)?|lit|@lit\/[^'"]+|preact|vue|svelte)['"]/

const FORBIDDEN_PACK_NAMES = [
  /^\.env(?:\..+)?$/,
  /\.pem$/,
  /\.key$/,
  /^\.npmrc$/,
]

function repoRootFrom(metaUrl) {
  return resolve(fileURLToPath(new URL('..', metaUrl)))
}

function listFiles(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) return listFiles(full)
    return [full]
  })
}

function gzipSize(buffer) {
  return gzipSync(buffer, { level: 9 }).length
}

function measureJsTree(dir) {
  const files = listFiles(dir).filter((file) => file.endsWith('.js'))
  return files.reduce(
    (totals, file) => {
      const data = readFileSync(file)
      return {
        raw: totals.raw + data.length,
        gzip: totals.gzip + gzipSize(data),
        files: totals.files + 1,
      }
    },
    { raw: 0, gzip: 0, files: 0 },
  )
}

function minifyCore(repoRoot) {
  const outfile = join(tmpdir(), 'foggle-core-budget.min.js')
  execFileSync(
    'pnpm',
    [
      'exec',
      'esbuild',
      'packages/core/src/index.ts',
      '--bundle',
      '--format=esm',
      '--platform=neutral',
      '--minify',
      `--outfile=${outfile}`,
    ],
    { cwd: repoRoot, stdio: 'pipe' },
  )
  const data = readFileSync(outfile)
  return { raw: data.length, gzip: gzipSize(data) }
}

function packageUiDeps(manifestPath) {
  if (!existsSync(manifestPath)) return ['missing package.json']
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const bags = [
    manifest.dependencies,
    manifest.peerDependencies,
    manifest.optionalDependencies,
    manifest.devDependencies,
  ]
  return bags.flatMap((bag) =>
    Object.keys(bag ?? {}).filter((name) => UI_PACKAGE_NAMES.has(name) || name.startsWith('@lit/')),
  )
}

const WEB_RANKING_MARKERS = [
  'resolveProfile',
  'scoreWidget',
  'createVitalsTracker',
  'examinationCurve',
  'positionBias',
  'WidgetConfig',
]

function rankingCodeHits(dir) {
  return listFiles(dir)
    .filter((file) => /\.(?:ts|js)$/.test(file))
    .flatMap((file) => {
      const text = readFileSync(file, 'utf8')
      return WEB_RANKING_MARKERS.some((marker) => text.includes(marker)) ? [file] : []
    })
}

function uiImportHits(dir) {
  return listFiles(dir)
    .filter((file) => /\.(?:ts|tsx|js|mjs)$/.test(file))
    .flatMap((file) => {
      const text = readFileSync(file, 'utf8')
      return UI_IMPORT.test(text) ? [file] : []
    })
}

function overBudget(label, actual, budget) {
  if (actual <= budget) return []
  return [`${label} ${actual} exceeds budget ${budget}`]
}

function forbiddenPackFile(rel) {
  const base = rel.split('/').pop() ?? rel
  if (rel === 'infra' || rel.startsWith('infra/')) return true
  return FORBIDDEN_PACK_NAMES.some((pattern) => pattern.test(base))
}

function absoluteSourceMap(file) {
  if (!file.endsWith('.map')) return false
  const text = readFileSync(file, 'utf8')
  return /"sources"\s*:\s*\[[^\]]*"(?:\/|[A-Za-z]:\\|file:)/.test(text)
}

function packHygieneFailures(stageRoot) {
  if (!existsSync(stageRoot)) return ['dist-npm is missing; run pnpm pack:npm first']
  const files = listFiles(stageRoot)
  const relativeFiles = files.map((file) => relative(stageRoot, file).split(sep).join('/'))
  const forbidden = relativeFiles.filter(forbiddenPackFile)
  const maps = files.filter(absoluteSourceMap).map((file) => relative(stageRoot, file).split(sep).join('/'))
  const coreUi = uiImportHits(join(stageRoot, 'dist/core'))
  return [
    ...forbidden.map((file) => `dist-npm contains forbidden file ${file}`),
    ...maps.map((file) => `dist-npm source map has an absolute path: ${file}`),
    ...coreUi.map((file) => `dist-npm core imports a UI/Lit module: ${file}`),
  ]
}

function ensureCoreDist(repoRoot) {
  const indexJs = join(repoRoot, 'packages/core/dist/index.js')
  if (existsSync(indexJs) && statSync(indexJs).isFile()) return
  execFileSync('pnpm', ['exec', 'tsc', '-b'], { cwd: repoRoot, stdio: 'inherit' })
}

function checkBundleBudgetUnlocked(repoRoot, options) {
  ensureCoreDist(repoRoot)
  const dist = measureJsTree(join(repoRoot, 'packages/core/dist'))
  const minified = minifyCore(repoRoot)
  const coreUiDeps = packageUiDeps(join(repoRoot, 'packages/core/package.json'))
  const coreUiImports = [
    ...uiImportHits(join(repoRoot, 'packages/core/src')),
    ...uiImportHits(join(repoRoot, 'packages/core/dist')),
  ]
  const rankingHits = rankingCodeHits(join(repoRoot, 'packages/core'))
  const packFailures =
    options.checkPack === false ? [] : packHygieneFailures(join(repoRoot, 'dist-npm'))

  const failures = [
    ...overBudget('@foggle/core dist JS raw bytes', dist.raw, CORE_DIST_JS_RAW_BUDGET),
    ...overBudget('@foggle/core dist JS gzip bytes', dist.gzip, CORE_DIST_JS_GZIP_BUDGET),
    ...overBudget('@foggle/core minified raw bytes', minified.raw, CORE_MIN_RAW_BUDGET),
    ...overBudget('@foggle/core minified gzip bytes', minified.gzip, CORE_MIN_GZIP_BUDGET),
    ...coreUiDeps.map((name) => `@foggle/core package.json depends on UI/Lit package ${name}`),
    ...coreUiImports.map((file) => `@foggle/core imports a UI/Lit module: ${relative(repoRoot, file)}`),
    ...rankingHits.map((file) => `@foggle/core contains web ranking code: ${relative(repoRoot, file)}`),
    ...packFailures,
  ]

  return {
    dist,
    minified,
    budgets: {
      distRaw: CORE_DIST_JS_RAW_BUDGET,
      distGzip: CORE_DIST_JS_GZIP_BUDGET,
      minRaw: CORE_MIN_RAW_BUDGET,
      minGzip: CORE_MIN_GZIP_BUDGET,
    },
    failures,
  }
}

export function checkBundleBudget(options = {}) {
  const repoRoot = resolve(options.repoRoot ?? repoRootFrom(import.meta.url))
  return withWorkspaceCompileLock(repoRoot, () => checkBundleBudgetUnlocked(repoRoot, options))
}

function report(result) {
  console.log(
    `@foggle/core dist JS: raw=${result.dist.raw} gzip=${result.dist.gzip} files=${result.dist.files}`,
  )
  console.log(`@foggle/core minified: raw=${result.minified.raw} gzip=${result.minified.gzip}`)
  console.log(
    `budgets: dist raw<=${result.budgets.distRaw} gzip<=${result.budgets.distGzip}; min raw<=${result.budgets.minRaw} gzip<=${result.budgets.minGzip}`,
  )
  if (result.failures.length === 0) {
    console.log('bundle budget: clean, zero UI/Lit dependencies')
    return
  }
  result.failures.forEach((failure) => console.error(failure))
  process.exitCode = 1
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMain) {
  const checkPack = !process.argv.includes('--skip-pack')
  report(checkBundleBudget({ checkPack }))
}
