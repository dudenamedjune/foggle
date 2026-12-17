export function format(value) {
  return `#${String(value).padStart(4, '0')}`
}
