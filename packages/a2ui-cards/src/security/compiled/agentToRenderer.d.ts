export interface CompiledValidate {
  (data: unknown): boolean
  errors?: ReadonlyArray<{ readonly message?: string }> | null
}

export const validate: CompiledValidate
