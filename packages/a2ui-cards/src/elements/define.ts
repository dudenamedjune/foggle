export function defineElement(tag: string, ctor: CustomElementConstructor): void {
  if (customElements.get(tag) !== undefined) return
  customElements.define(tag, ctor)
}
