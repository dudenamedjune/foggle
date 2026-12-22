import { describe, expect, it } from 'vitest'
import { checkBundleBudget } from './check-bundle-budget.mjs'

describe('bundle budget', () => {
  it('keeps @foggle/core inside the gzip/raw budget with zero UI or Lit imports', () => {
    const result = checkBundleBudget({ checkPack: false })
    expect(result.failures).toEqual([])
    expect(result.dist.raw).toBeLessThanOrEqual(result.budgets.distRaw)
    expect(result.dist.gzip).toBeLessThanOrEqual(result.budgets.distGzip)
    expect(result.minified.gzip).toBeLessThanOrEqual(result.budgets.minGzip)
  })
})
