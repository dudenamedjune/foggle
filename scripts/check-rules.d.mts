export interface RuleViolation {
  readonly file: string
  readonly line: number
  readonly rule: string
  readonly message: string
}

export function checkSource(filePath: string, text: string): RuleViolation[]
export function checkRepo(repoRoot: string): {
  readonly filesScanned: number
  readonly violations: RuleViolation[]
}
