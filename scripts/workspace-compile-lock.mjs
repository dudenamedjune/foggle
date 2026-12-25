import { closeSync, mkdirSync, openSync, rmSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const LOCK_NAME = '.foggle-workspace-compile.lock'
const STALE_MS = 120_000
const WAIT_MS = 40
const TIMEOUT_MS = 120_000

function sleepMs(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

function lockPathFor(repoRoot) {
  return join(resolve(repoRoot), 'node_modules', LOCK_NAME)
}

function lockIsStale(lockPath) {
  try {
    return Date.now() - statSync(lockPath).mtimeMs > STALE_MS
  } catch {
    return false
  }
}

function tryAcquire(lockPath) {
  try {
    return openSync(lockPath, 'wx')
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'EEXIST') return undefined
    throw error
  }
}

function acquire(lockPath, deadline) {
  const fd = tryAcquire(lockPath)
  if (fd !== undefined) return fd
  if (lockIsStale(lockPath)) {
    rmSync(lockPath, { force: true })
    return acquire(lockPath, deadline)
  }
  if (Date.now() > deadline) throw new Error('timed out waiting for workspace compile lock')
  sleepMs(WAIT_MS)
  return acquire(lockPath, deadline)
}

export function withWorkspaceCompileLock(repoRoot, fn) {
  const lockPath = lockPathFor(repoRoot)
  mkdirSync(dirname(lockPath), { recursive: true })
  const fd = acquire(lockPath, Date.now() + TIMEOUT_MS)
  try {
    return fn()
  } finally {
    closeSync(fd)
    rmSync(lockPath, { force: true })
  }
}
