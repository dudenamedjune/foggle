import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { stageNpmPackage } from '../../../scripts/build-npm-package.mjs'

describe('core and pack:npm stay free of Lit', () => {
  it('keeps @foggle/core free of Lit and UI dependencies', () => {
    const manifest = JSON.parse(readFileSync(join(process.cwd(), 'packages/core/package.json'), 'utf8')) as {
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
    }
    const names = [...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.devDependencies ?? {})]
    expect(names.some((name) => name === 'lit' || name.includes('a2ui'))).toBe(false)
  })

  it('stages an npm tarball with no Lit or a2ui-cards files', () => {
    const stageDir = stageNpmPackage({ compile: true })
    const packed = JSON.stringify(JSON.parse(readFileSync(join(stageDir, 'package.json'), 'utf8')))
    expect(packed).not.toContain('lit')
    expect(packed).not.toContain('a2ui')
    const coreIndex = readFileSync(join(stageDir, 'dist/core/index.js'), 'utf8')
    expect(coreIndex).not.toContain('lit')
    expect(coreIndex).not.toContain('a2ui')
  })
})
