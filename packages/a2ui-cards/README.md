# `@foggle/a2ui-cards`

Lit 3 custom elements for Foggle A2UI v1.0 analytics cards. The same elements mount in Lit, React, and Angular hosts with no per-framework wrappers, no MCP App iframe, and no Sunpeak MCP App Inspector.

Four chat-host cards ship as Flow's Slice 1 visual system:

- `<foggle-overview-card>`
- `<foggle-widget-rank-card>`
- `<foggle-si-brief-card>`
- `<foggle-entitlement-card>` (informational only; `upgradeUrl` is `https:`-only)

Each card accepts `surfaceId`, `state`, `dataModel`, and `upgradeUrl`. Interactive buttons emit `foggle-action` with `{ bubbles: true, composed: true }`. Styles use `--foggle-*` M3 tokens, Dark and Light parity, and `@container foggle-card (max-width: 420px)`.

The package also keeps the A2UI v1.0 payload builder and validator for the four analytics cards plus the `foggle_members` confirmation card.

## Install in a host

```ts
import { registerFoggleA2uiElements, buildConformanceCard } from '@foggle/a2ui-cards'

registerFoggleA2uiElements()
const card = buildConformanceCard(result)
```

Mount a Flow card:

```html
<foggle-overview-card surface-id="foggle_get_conformance_acme"></foggle-overview-card>
```

Or mount the generic A2UI surface and set `messages` to `card.messages`. Listen for `foggle-action` on Flow cards and `a2ui-action` on the generic surface.

Harnesses that only show text should render `card.fallbackText`.

## Host CSP

Lit applies component CSS with `adoptedStyleSheets`, which a strict `style-src` policy allows. Do not inject A2UI styles as raw `<style>` tags.

Recommended host policy:

```
default-src 'none';
script-src 'self';
style-src 'self';
img-src https:;
media-src https:;
connect-src https:;
base-uri 'none';
form-action 'none';
frame-ancestors 'none';
```

`style-src 'unsafe-inline'` is not required for these elements. If a host adds extra CSS as a `<style>` tag, that host must supply a nonce or hash.

Hosts set theme with `data-theme="dark" | "light"` and may override `--foggle-*` tokens on the card element.

## Security (NISTY F11)

Shadow DOM encapsulates style. It is not an XSS boundary. Every A2UI payload field is untrusted.

- Incoming messages are validated against the A2UI v1.0 agent-to-renderer schema before render.
- Unknown component types are rejected.
- Payload data never goes through `unsafeHTML`, `unsafeSVG`, `innerHTML`, or `insertAdjacentHTML`.
- Markdown uses a strict allowlist tokenizer. Raw HTML is stripped and never executed.
- `url`, `src`, and `href` accept `https:` only. `openUrl` also accepts `mailto:`. `javascript:`, `data:`, `vbscript:`, `blob:`, and plain `http:` are blocked.
- Entitlement `upgradeUrl` is `https:`-only and falls back to `https://foggle.dev/pricing`. There is no in-chat checkout.
- `openUrl` runs only after a trusted user activation (`event.isTrusted`) and is `rendererOnly`.
- Style values must match an allowlist. Raw CSS strings are rejected. Image `fit` maps to CSS classes in `adoptedStyleSheets`, never inline `style` attributes.
- JSON parsing uses own-property checks. `__proto__`, `constructor`, and `prototype` keys are rejected on string and object inputs, including `updateDataModel` paths.
- Payloads are capped by byte size on both string and object inputs, plus message count, component count, tree depth, and string length.
- Surfaces fail closed when rendered nodes exceed 512 or a template list expands past 32 items.

## Package boundary

This package depends on `@foggle/core` for shared types such as `LoadMode`. `@foggle/core` and `pnpm pack:npm` stay free of Lit and UI dependencies.
