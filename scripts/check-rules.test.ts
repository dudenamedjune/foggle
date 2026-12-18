import { describe, expect, it } from 'vitest'
import { checkSource } from './check-rules.mjs'

describe('check-rules AST gate', () => {
  it('flags nested ifs and accepts flat guard clauses and else-if chains', () => {
    const bad = `
      function f(a: boolean, b: boolean) {
        if (a) {
          if (b) return 1
        }
        return 0
      }
    `
    expect(checkSource('sample.ts', bad).map((v) => v.rule)).toEqual(['no-nested-if'])

    const good = `
      function f(a: boolean, b: boolean) {
        if (!a) return 0
        if (b) return 1
        return 2
      }
      function g(x: number) {
        if (x < 0) return -1
        else if (x === 0) return 0
        else return 1
      }
    `
    expect(checkSource('sample.ts', good)).toEqual([])
  })

  it('flags parameter mutations and accepts returning new values', () => {
    const bad = `
      function addReason(reasons: Record<string, string>, id: string) {
        reasons[id] = 'pinned'
      }
    `
    expect(checkSource('sample.ts', bad).map((v) => v.rule)).toEqual(['no-param-mutation'])

    const good = `
      function addReason(reasons: Readonly<Record<string, string>>, id: string) {
        return { ...reasons, [id]: 'pinned' }
      }
    `
    expect(checkSource('sample.ts', good)).toEqual([])
  })

  it('flags delete operator and accepts immutable destructuring', () => {
    const bad = `
      function drop(obj: Record<string, unknown>, key: string) {
        const copy = { ...obj }
        delete copy[key]
        return copy
      }
    `
    expect(checkSource('sample.ts', bad).map((v) => v.rule)).toEqual(['no-delete-operator'])

    const good = `
      function drop(obj: Readonly<Record<string, unknown>>, key: string) {
        const { [key]: _removed, ...rest } = obj
        return rest
      }
    `
    expect(checkSource('sample.ts', good)).toEqual([])
  })

  it('flags lint and typecheck suppressions', () => {
    const bad = `
      // eslint-disable-next-line no-console
      // @ts-ignore
      // @ts-expect-error
      console.debug('hi')
    `
    expect(checkSource('sample.ts', bad).map((v) => v.rule)).toEqual([
      'no-lint-suppression',
      'no-lint-suppression',
      'no-lint-suppression',
    ])
  })

  it('flags explicit any and classes', () => {
    const badAny = `export function f(x: any) { return x }`
    expect(checkSource('sample.ts', badAny).map((v) => v.rule)).toEqual(['no-explicit-any'])

    const badClass = `export class Box { value = 1 }`
    expect(checkSource('sample.ts', badClass).map((v) => v.rule)).toEqual(['no-classes'])
  })

  it('flags switch statements missing a default clause', () => {
    const bad = `
      function label(kind: 'a' | 'b') {
        switch (kind) {
          case 'a': return 1
          case 'b': return 2
        }
      }
    `
    expect(checkSource('sample.ts', bad).map((v) => v.rule)).toEqual(['exhaustive-switch'])

    const good = `
      function label(kind: 'a' | 'b') {
        switch (kind) {
          case 'a': return 1
          case 'b': return 2
          default: {
            const exhaustive: never = kind
            return exhaustive
          }
        }
      }
    `
    expect(checkSource('sample.ts', good)).toEqual([])
  })
})
