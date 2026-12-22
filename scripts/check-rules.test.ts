import { describe, expect, it } from 'vitest'
import { checkRepo, checkSource } from './check-rules.mjs'

const rulesOf = (code: string, file = 'sample.ts') => checkSource(file, code).map((v) => v.rule)

describe('check-rules AST gate', () => {
  it('flags nested ifs and accepts flat guard clauses and else-if chains', () => {
    const bad = [
      'function f(a: boolean, b: boolean) {',
      '  if (a) {',
      '    if (b) return 1',
      '  }',
      '  return 0',
      '}',
    ].join('\n')
    expect(rulesOf(bad)).toEqual(['no-nested-if'])

    const good = [
      'function f(a: boolean, b: boolean) {',
      '  if (!a) return 0',
      '  if (b) return 1',
      '  return 2',
      '}',
      'function g(x: number) {',
      '  if (x < 0) return -1',
      '  else if (x === 0) return 0',
      '  else return 1',
      '}',
    ].join('\n')
    expect(rulesOf(good)).toEqual([])
  })

  it('flags parameter mutations and accepts returning new values', () => {
    expect(rulesOf("function add(reasons: Record<string, string>, id: string) { reasons[id] = 'pinned' }")).toEqual([
      'no-param-mutation',
    ])
    expect(
      rulesOf('function add(reasons: Readonly<Record<string, string>>, id: string) { return { ...reasons, [id]: 1 } }'),
    ).toEqual([])
  })

  it('flags mutating method calls, increments, Object.assign and destructured parameter writes', () => {
    expect(rulesOf('function f(p: number[]) { p.push(1) }')).toEqual(['no-param-mutation'])
    expect(rulesOf('function f(p: number[]) { p.sort() }')).toEqual(['no-param-mutation'])
    expect(rulesOf('function f(p: number[]) { p.splice(0, 1) }')).toEqual(['no-param-mutation'])
    expect(rulesOf('function f(p: number) { p++ }')).toEqual(['no-param-mutation'])
    expect(rulesOf('function f(p: { n: number }) { --p.n }')).toEqual(['no-param-mutation'])
    expect(rulesOf('function f(p: object) { Object.assign(p, { a: 1 }) }')).toEqual(['no-param-mutation'])
    expect(rulesOf('function f({ a }: { a: number }, [b]: number[]) { a = 1; b.push(2) }')).toEqual([
      'no-param-mutation',
      'no-param-mutation',
    ])
    expect(rulesOf('function f(p: number[]) { const q = p; q.reverse() }')).toEqual(['no-param-mutation'])

    expect(rulesOf('function f(p: readonly number[]) { return [...p, 1].toSorted() }')).toEqual([])
    expect(rulesOf('function f(p: object) { return Object.assign({}, p) }')).toEqual([])
    expect(rulesOf('function f() { const local: number[] = []; local.push(1); local.sort() }')).toEqual([])
  })

  it('flags delete operator and accepts immutable destructuring', () => {
    const bad = 'function drop(o: Record<string, unknown>, k: string) { const c = { ...o }; delete c[k]; return c }'
    expect(rulesOf(bad)).toEqual(['no-delete-operator'])
    const good = 'function drop(o: Readonly<Record<string, unknown>>, k: string) { const { [k]: _r, ...rest } = o; return rest }'
    expect(rulesOf(good)).toEqual([])
  })

  it('flags suppressions in comments only, not in strings, templates, regexes or JSX text', () => {
    const bad = [
      '// eslint-disable-next-line no-console',
      '// @ts-ignore',
      '// @ts-expect-error',
      "console.debug('hi')",
    ].join('\n')
    expect(rulesOf(bad)).toEqual(['no-lint-suppression', 'no-lint-suppression', 'no-lint-suppression'])
    expect(rulesOf('/* eslint-disable */\nconst a = 1')).toEqual(['no-lint-suppression'])
    expect(rulesOf('const a = 1 // biome-ignore lint: reason')).toEqual(['no-lint-suppression'])

    expect(rulesOf('const s = "// @ts-ignore"')).toEqual([])
    expect(rulesOf("const s = 'eslint-disable-next-line'")).toEqual([])
    expect(rulesOf('const s = `@ts-expect-error`')).toEqual([])
    expect(rulesOf('const r = /@ts-nocheck/')).toEqual([])
    expect(rulesOf('const e = <div title="@ts-ignore">eslint-disable</div>', 'sample.tsx')).toEqual([])
  })

  it('flags explicit any and accepts unknown or concrete types', () => {
    expect(rulesOf('export function f(x: any) { return x }')).toEqual(['no-explicit-any'])
    expect(rulesOf('export function f(x: unknown) { return x }')).toEqual([])
    expect(rulesOf('const label = "any"')).toEqual([])
  })

  it('flags classes and accepts functions, objects and Error subclasses', () => {
    expect(rulesOf('export class Box { value = 1 }')).toEqual(['no-classes'])
    expect(rulesOf('const Box = class extends Array {}')).toEqual(['no-classes'])
    expect(rulesOf('export class CustomError extends Error {}')).toEqual([])
    expect(rulesOf('export class CardText extends LitElement {}')).toEqual([])
    expect(rulesOf('export class OverviewCard extends FoggleCardBase {}')).toEqual([])
    expect(rulesOf('export function makeBox() { return { value: 1 } }')).toEqual([])
  })

  it('requires a never check in the default clause, not just a default clause', () => {
    const noDefault = [
      "function label(kind: 'a' | 'b') {",
      '  switch (kind) {',
      "    case 'a': return 1",
      "    case 'b': return 2",
      '  }',
      '}',
    ].join('\n')
    expect(rulesOf(noDefault)).toEqual(['exhaustive-switch'])

    const plainDefault = [
      "function label(kind: 'a' | 'b') {",
      '  switch (kind) {',
      "    case 'a': return 1",
      "    case 'b': return 2",
      '    default: return 0',
      '  }',
      '}',
    ].join('\n')
    expect(rulesOf(plainDefault)).toEqual(['exhaustive-switch'])

    const neverDefault = [
      "function label(kind: 'a' | 'b') {",
      '  switch (kind) {',
      "    case 'a': return 1",
      "    case 'b': return 2",
      '    default: {',
      '      const exhaustive: never = kind',
      '      return exhaustive',
      '    }',
      '  }',
      '}',
    ].join('\n')
    expect(rulesOf(neverDefault)).toEqual([])
    expect(rulesOf('switch (kind) { default: kind satisfies never }')).toEqual([])
  })

  it('flags as never and <never> casts in a default clause because they skip the exhaustiveness check', () => {
    expect(rulesOf('switch (kind) { default: kind as never }')).toEqual(['exhaustive-switch'])
    expect(rulesOf('switch (kind) { default: <never>kind }')).toEqual(['exhaustive-switch'])
  })

  it('scans scripts/, including the gate itself, and skips test files', () => {
    const { filesScanned, violations } = checkRepo(new URL('..', import.meta.url).pathname)
    expect(violations).toEqual([])
    expect(filesScanned).toBeGreaterThan(46)
  })
})
