import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const SOURCE_ROOTS = [
  'packages/core/src',
  'packages/react/src',
  'packages/audit/src',
  'demo/src',
  'dashboard/src',
]

const ASSIGN_OPS = new Set([
  ts.SyntaxKind.EqualsToken,
  ts.SyntaxKind.PlusEqualsToken,
  ts.SyntaxKind.MinusEqualsToken,
  ts.SyntaxKind.AsteriskEqualsToken,
  ts.SyntaxKind.SlashEqualsToken,
  ts.SyntaxKind.PercentEqualsToken,
  ts.SyntaxKind.BarBarEqualsToken,
  ts.SyntaxKind.AmpersandAmpersandEqualsToken,
  ts.SyntaxKind.QuestionQuestionEqualsToken,
])

const SUPPRESSION_RE = /(?:\beslint-disable\b|\bbiome-ignore\b|@ts-ignore\b|@ts-expect-error\b|@ts-nocheck\b)/g

function walkSourceFiles(dir) {
  if (!fs.existsSync(dir)) return []
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...walkSourceFiles(full))
      continue
    }
    if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      out.push(full)
    }
  }
  return out
}

function rootIdentifier(expr) {
  let current = expr
  while (
    ts.isPropertyAccessExpression(current) ||
    ts.isElementAccessExpression(current) ||
    ts.isNonNullExpression(current) ||
    ts.isParenthesizedExpression(current)
  ) {
    current = current.expression
  }
  return ts.isIdentifier(current) ? current.text : null
}

function collectParamNames(fnNode, inherited) {
  const next = new Set(inherited)
  for (const param of fnNode.parameters) {
    if (ts.isIdentifier(param.name)) next.add(param.name.text)
  }
  return next
}

function checkSuppressions(filePath, sf, text) {
  const violations = []
  const re = new RegExp(SUPPRESSION_RE.source, 'g')
  let match = re.exec(text)
  while (match !== null) {
    const line = sf.getLineAndCharacterOfPosition(match.index).line + 1
    violations.push({
      file: filePath,
      line,
      rule: 'no-lint-suppression',
      message: `Avoid "${match[0]}". Fix the underlying issue instead of suppressing checks.`,
    })
    match = re.exec(text)
  }
  return violations
}

/**
 * Checks a single TypeScript/TSX source file against the repo's standing code rules.
 * Returns an array of { file, line, rule, message } violations.
 */
export function checkSource(filePath, text) {
  const kind = filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const sf = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, kind)
  const violations = [...checkSuppressions(filePath, sf, text)]
  const lineOf = (node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1

  function visit(node, ifDepth, params) {
    if (ts.isIfStatement(node)) {
      if (ifDepth > 0) {
        violations.push({
          file: filePath,
          line: lineOf(node),
          rule: 'no-nested-if',
          message: 'Nested if statement. Use early returns, guard clauses, or extract a helper.',
        })
      }
      visit(node.expression, ifDepth, params)
      visit(node.thenStatement, ifDepth + 1, params)
      if (!node.elseStatement) return
      const elseDepth = ts.isIfStatement(node.elseStatement) ? ifDepth : ifDepth + 1
      visit(node.elseStatement, elseDepth, params)
      return
    }

    const nextIfDepth = ts.isFunctionLike(node) ? 0 : ifDepth
    const nextParams = ts.isFunctionLike(node) ? collectParamNames(node, params) : params

    if (ts.isBinaryExpression(node) && ASSIGN_OPS.has(node.operatorToken.kind)) {
      const root = rootIdentifier(node.left)
      if (root && nextParams.has(root)) {
        violations.push({
          file: filePath,
          line: lineOf(node),
          rule: 'no-param-mutation',
          message: `Parameter "${root}" is mutated. Return a new value instead of mutating arguments.`,
        })
      }
    }

    if (ts.isDeleteExpression(node)) {
      violations.push({
        file: filePath,
        line: lineOf(node),
        rule: 'no-delete-operator',
        message: 'Avoid the delete operator. Construct a new object without the omitted key.',
      })
    }

    if (node.kind === ts.SyntaxKind.AnyKeyword) {
      violations.push({
        file: filePath,
        line: lineOf(node),
        rule: 'no-explicit-any',
        message: 'Avoid explicit any. Use unknown with narrowing or a concrete type.',
      })
    }

    if (ts.isClassDeclaration(node) || ts.isClassExpression(node)) {
      violations.push({
        file: filePath,
        line: lineOf(node),
        rule: 'no-classes',
        message: 'Prefer pure functions and plain objects over classes.',
      })
    }

    if (ts.isSwitchStatement(node)) {
      const hasDefault = node.caseBlock.clauses.some(ts.isDefaultClause)
      if (!hasDefault) {
        violations.push({
          file: filePath,
          line: lineOf(node),
          rule: 'exhaustive-switch',
          message: 'Switch statement is missing a default clause (use a never exhaustiveness check).',
        })
      }
    }

    ts.forEachChild(node, (child) => visit(child, nextIfDepth, nextParams))
  }

  visit(sf, 0, new Set())
  return violations
}

export function checkRepo(repoRoot) {
  const files = SOURCE_ROOTS.flatMap((rel) => walkSourceFiles(path.join(repoRoot, rel))).sort()
  const violations = []
  for (const absPath of files) {
    const relPath = path.relative(repoRoot, absPath)
    const text = fs.readFileSync(absPath, 'utf8')
    violations.push(...checkSource(relPath, text))
  }
  return { filesScanned: files.length, violations }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMain) {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const { filesScanned, violations } = checkRepo(repoRoot)
  if (violations.length > 0) {
    for (const v of violations) {
      console.error(`${v.file}:${v.line} [${v.rule}] ${v.message}`)
    }
    console.error(`\n${violations.length} rule violation(s) across ${filesScanned} files.`)
    process.exit(1)
  }
  console.log(`code rules: ${filesScanned} source files clean`)
}
