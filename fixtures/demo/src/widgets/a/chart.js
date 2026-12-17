import { scale } from '../../lib/d3ish.js'

export function chart(value) {
  return Array.from({ length: 8 }, (_, i) => scale(value + i))
}
