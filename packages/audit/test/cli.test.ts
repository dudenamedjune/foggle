import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { withWorkspaceCompileLock } from '../../../scripts/workspace-compile-lock.mjs'
import { runCli } from '../src/cli.js'

function captureCli(argv: string[]): { code: number; stdout: string; stderr: string } {
  const stdout = vi.spyOn(process.stdout, 'write').mockReturnValue(true)
  const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true)
  const code = runCli(argv)
  const captured = {
    code,
    stdout: stdout.mock.calls.map((call) => String(call[0])).join(''),
    stderr: stderr.mock.calls.map((call) => String(call[0])).join(''),
  }
  stdout.mockRestore()
  stderr.mockRestore()
  return captured
}

describe('foggle-report help', () => {
  it('prints usage and exits 0 for --help', () => {
    const result = captureCli(['--help'])
    expect(result.code).toBe(0)
    expect(result.stdout).toContain('usage: foggle-report')
    expect(result.stdout).toContain('--metafile')
    expect(result.stdout).toContain('--help')
    expect(result.stderr).toBe('')
  })

  it('prints usage and exits 0 for -h', () => {
    const result = captureCli(['-h'])
    expect(result.code).toBe(0)
    expect(result.stdout).toContain('usage: foggle-report')
    expect(result.stderr).toBe('')
  })

  it('prints usage on stderr and exits 2 when required flags are missing', () => {
    const result = captureCli([])
    expect(result.code).toBe(2)
    expect(result.stderr).toContain('usage: foggle-report')
    expect(result.stdout).toBe('')
  })

  it('prints usage when the published bin is invoked through a symlink', () => {
    const repoRoot = fileURLToPath(new URL('../../..', import.meta.url)).replace(/\/$/, '')
    withWorkspaceCompileLock(repoRoot, () => {
      execFileSync('pnpm', ['exec', 'tsc', '-b'], { cwd: repoRoot })
      const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url))
      const dir = mkdtempSync(join(tmpdir(), 'foggle-bin-'))
      const link = join(dir, 'foggle-report')
      symlinkSync(cli, link)

      const help = spawnSync(process.execPath, [link, '--help'], { encoding: 'utf8' })
      expect(help.status, help.stderr).toBe(0)
      expect(help.stdout).toContain('usage: foggle-report')

      const short = spawnSync(process.execPath, [link, '-h'], { encoding: 'utf8' })
      expect(short.status, short.stderr).toBe(0)
      expect(short.stdout).toContain('usage: foggle-report')
    })
  })
})
