export function coreSpecifierFrom(stageRoot: string, stagedFile: string): string
export function rewriteCoreSpecifiers(source: string, specifier: string): string
export function leftoverFoggleFiles(stageRoot: string): string[]
export function hasUseClientDirective(source: string): boolean
export function cleanCompiledOutputs(repoRoot: string): void
export function stageNpmPackage(options?: {
  readonly repoRoot?: string
  readonly stageDir?: string
  readonly compile?: boolean
}): string
