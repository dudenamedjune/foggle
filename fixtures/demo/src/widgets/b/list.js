import { format } from '../../lib/format.js'

export function list() {
  return [1, 2, 3, 4, 5].map((n) => format(n * 10))
}
