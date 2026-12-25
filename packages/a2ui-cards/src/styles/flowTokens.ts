import { css } from 'lit'

export const flowCardStyles = css`
  :host {
    display: block;
    width: 100%;
    min-width: 0;
    container-type: inline-size;
    container-name: foggle-card;
    font-family: var(--foggle-font-sans, "Inter", sans-serif);
    color: var(--foggle-on-surface, #F3F4F6);
    -webkit-font-smoothing: antialiased;
    color-scheme: dark;
    --foggle-canvas: #0A0B0E;
    --foggle-surface: #111318;
    --foggle-surface-canvas-box: #090B0F;
    --foggle-surface-elevated: #151821;
    --foggle-surface-highest: #1E222B;
    --foggle-on-surface: #F3F4F6;
    --foggle-on-surface-variant: #C3C8D2;
    --foggle-muted: #9AA1AE;
    --foggle-primary: #6F9BFF;
    --foggle-on-primary: #0A0B0E;
    --foggle-primary-hover: #85ABFF;
    --foggle-outline: #5B6373;
    --foggle-outline-variant: #1F2430;
    --foggle-hairline: rgba(255, 255, 255, 0.08);
    --foggle-ok: #34D399;
    --foggle-warn: #E2BE79;
    --foggle-err: #F08A8A;
    --foggle-gold: #E8C56B;
    --foggle-bar: #5B87E8;
    --foggle-bar-snag: #C98282;
    --foggle-track: #1C2029;
    --foggle-radius-card: 14px;
    --foggle-focus-ring: #6F9BFF;
  }

  :host-context([data-theme="light"]),
  :host([data-theme="light"]) {
    color-scheme: light;
    --foggle-canvas: #F4F5F7;
    --foggle-surface: #FFFFFF;
    --foggle-surface-canvas-box: #F2F4F8;
    --foggle-surface-elevated: #F6F7F9;
    --foggle-surface-highest: #E6E9EF;
    --foggle-on-surface: #111318;
    --foggle-on-surface-variant: #3E4552;
    --foggle-muted: #555D6D;
    --foggle-primary: #1D4ED8;
    --foggle-on-primary: #FFFFFF;
    --foggle-primary-hover: #1E40AF;
    --foggle-outline: #687182;
    --foggle-outline-variant: #D6DBE4;
    --foggle-hairline: rgba(17, 19, 24, 0.10);
    --foggle-ok: #047857;
    --foggle-warn: #8A5200;
    --foggle-err: #B91C1C;
    --foggle-gold: #8A5A00;
    --foggle-bar: #2563EB;
    --foggle-bar-snag: #B91C1C;
    --foggle-track: #E5E7EB;
    --foggle-focus-ring: #1D4ED8;
  }

  @media (prefers-color-scheme: light) {
    :host(:not([data-theme="dark"])) {
      color-scheme: light;
      --foggle-canvas: #F4F5F7;
      --foggle-surface: #FFFFFF;
      --foggle-surface-canvas-box: #F2F4F8;
      --foggle-surface-elevated: #F6F7F9;
      --foggle-surface-highest: #E6E9EF;
      --foggle-on-surface: #111318;
      --foggle-on-surface-variant: #3E4552;
      --foggle-muted: #555D6D;
      --foggle-primary: #1D4ED8;
      --foggle-on-primary: #FFFFFF;
      --foggle-primary-hover: #1E40AF;
      --foggle-outline: #687182;
      --foggle-outline-variant: #D6DBE4;
      --foggle-hairline: rgba(17, 19, 24, 0.10);
      --foggle-ok: #047857;
      --foggle-warn: #8A5200;
      --foggle-err: #B91C1C;
      --foggle-gold: #8A5A00;
      --foggle-bar: #2563EB;
      --foggle-bar-snag: #B91C1C;
      --foggle-track: #E5E7EB;
      --foggle-focus-ring: #1D4ED8;
    }
  }

  :host-context([data-theme="dark"]),
  :host([data-theme="dark"]) {
    color-scheme: dark;
    --foggle-canvas: #0A0B0E;
    --foggle-surface: #111318;
    --foggle-surface-canvas-box: #090B0F;
    --foggle-surface-elevated: #151821;
    --foggle-surface-highest: #1E222B;
    --foggle-on-surface: #F3F4F6;
    --foggle-on-surface-variant: #C3C8D2;
    --foggle-muted: #9AA1AE;
    --foggle-primary: #6F9BFF;
    --foggle-on-primary: #0A0B0E;
    --foggle-primary-hover: #85ABFF;
    --foggle-outline: #5B6373;
    --foggle-outline-variant: #1F2430;
    --foggle-hairline: rgba(255, 255, 255, 0.08);
    --foggle-ok: #34D399;
    --foggle-warn: #E2BE79;
    --foggle-err: #F08A8A;
    --foggle-gold: #E8C56B;
    --foggle-bar: #5B87E8;
    --foggle-bar-snag: #C98282;
    --foggle-track: #1C2029;
    --foggle-focus-ring: #6F9BFF;
  }

  *, *::before, *::after { box-sizing: border-box; }

  .card-surface,
  .card-editorial {
    background: var(--foggle-surface, #111318);
    border: 1px solid var(--foggle-outline-variant, #1F2430);
    border-radius: var(--foggle-radius-card, 14px);
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    width: 100%;
    min-width: 0;
  }
  .card-editorial { gap: 20px; }
  .card-editorial.tight { gap: 12px; }

  .live-line {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    line-height: 18px;
    color: var(--foggle-muted, #9AA1AE);
  }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex: none;
    display: inline-block;
  }
  .dot.ok { background: var(--foggle-ok, #34D399); }
  .dot.gold { background: var(--foggle-gold, #E8C56B); }
  .dot.unused { background: #6B7486; }
  .dot.err { background: var(--foggle-err, #F08A8A); }
  .dot.warn { background: var(--foggle-warn, #E2BE79); }
  .dot.neutral { background: var(--foggle-muted, #9AA1AE); }

  .hero-h1 {
    margin: 0;
    font-size: 28px;
    line-height: 34px;
    font-weight: 700;
    letter-spacing: -0.025em;
    color: var(--foggle-on-surface, #F3F4F6);
  }

  .kpi-row {
    display: flex;
    align-items: flex-start;
    gap: 0;
    width: 100%;
  }
  .kpi-item {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding-right: 28px;
    min-width: 0;
  }
  .kpi-item + .kpi-item {
    padding-left: 28px;
    border-left: 1px solid var(--foggle-hairline, rgba(255,255,255,0.08));
  }
  .kpi-num {
    font-size: 20px;
    line-height: 24px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
    color: var(--foggle-on-surface, #F3F4F6);
    white-space: nowrap;
  }
  .kpi-lbl {
    font-size: 13px;
    line-height: 18px;
    color: var(--foggle-muted, #9AA1AE);
    overflow-wrap: anywhere;
  }

  .gp-panel {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(240px, 1.25fr);
    align-items: center;
    gap: 20px;
    width: 100%;
    min-width: 0;
    padding-top: 4px;
    border-top: 1px solid var(--foggle-hairline, rgba(255,255,255,0.08));
  }
  .gp-copy {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
  }
  .gp-title {
    font-size: 13px;
    line-height: 18px;
    font-weight: 500;
    color: var(--foggle-muted, #9AA1AE);
  }
  .gp-score {
    font-size: 36px;
    line-height: 40px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.03em;
    color: var(--foggle-gold, #E8C56B);
  }
  .gp-sub {
    margin: 0;
    font-size: 13px;
    line-height: 19px;
    color: var(--foggle-on-surface-variant, #C3C8D2);
  }
  .gp-legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 14px;
    padding-top: 2px;
    font-size: 12px;
    line-height: 16px;
    color: var(--foggle-muted, #9AA1AE);
  }
  .gp-leg-item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
  }
  .gp-canvas-wrap {
    width: 100%;
    height: 152px;
    border-radius: 12px;
    background: var(--foggle-surface-canvas-box, #090B0F);
    border: 1px solid var(--foggle-hairline, rgba(255,255,255,0.06));
    overflow: hidden;
    position: relative;
  }
  .gp-canvas-wrap canvas {
    width: 100%;
    height: 100%;
    display: block;
    pointer-events: none;
  }

  .section-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }
  .section-title {
    margin: 0;
    font-size: 15px;
    line-height: 22px;
    font-weight: 600;
    color: var(--foggle-on-surface, #F3F4F6);
  }
  .section-count {
    font-size: 13px;
    line-height: 18px;
    color: var(--foggle-muted, #9AA1AE);
  }
  .hl-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
  }
  .hl-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 110px minmax(104px, auto);
    align-items: center;
    gap: 16px;
    padding: 16px 0;
    border-top: 1px solid var(--foggle-hairline, rgba(255,255,255,0.08));
  }
  .hl-copy {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }
  .hl-eyebrow {
    font-size: 12px;
    line-height: 16px;
    color: var(--foggle-muted, #9AA1AE);
  }
  .hl-title {
    font-size: 15px;
    line-height: 21px;
    font-weight: 600;
    color: var(--foggle-on-surface, #F3F4F6);
  }
  .hl-desc {
    margin: 0;
    font-size: 13px;
    line-height: 18px;
    color: var(--foggle-muted, #9AA1AE);
  }
  .spark {
    width: 110px;
    height: 32px;
    display: block;
    overflow: visible;
  }
  .spark .area { fill-opacity: 0.12; stroke: none; }
  .spark .line {
    fill: none;
    stroke-width: 1.75;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .spark.ok .area { fill: var(--foggle-ok); }
  .spark.err .area { fill: var(--foggle-err); }
  .spark.warn .area { fill: var(--foggle-warn); }
  .spark.ok .line { stroke: var(--foggle-ok); }
  .spark.err .line { stroke: var(--foggle-err); }
  .spark.warn .line { stroke: var(--foggle-warn); }
  .hl-status {
    justify-self: end;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 13px;
    line-height: 18px;
    font-weight: 500;
    white-space: nowrap;
  }
  .hl-status.ok { color: var(--foggle-ok, #34D399); }
  .hl-status.err { color: var(--foggle-err, #F08A8A); }
  .hl-status.warn { color: var(--foggle-warn, #E2BE79); }

  .path-block {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .block-label {
    margin: 0;
    font-size: 13px;
    line-height: 18px;
    font-weight: 500;
    color: var(--foggle-on-surface-variant, #C3C8D2);
  }
  .path-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .path-row {
    display: grid;
    grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
    font-size: 13px;
    line-height: 18px;
  }
  .path-name {
    color: var(--foggle-on-surface-variant, #C3C8D2);
    overflow-wrap: anywhere;
  }
  .score-ring {
    width: 96px;
    height: 96px;
    display: block;
    justify-self: end;
  }
  .score-ring .track { stroke: var(--foggle-track, #1C2029); stroke-width: 8; }
  .score-ring .fill { stroke: var(--foggle-gold, #E8C56B); stroke-width: 8; stroke-linecap: round; }
  .spark.neutral .area { fill: var(--foggle-bar); }
  .spark.neutral .line { stroke: var(--foggle-bar); }
  .hl-status.neutral { color: var(--foggle-on-surface-variant, #C3C8D2); }
  .path-bar {
    width: 100%;
    height: 6px;
    display: block;
  }
  .path-bar .track { fill: var(--foggle-track, #1C2029); }
  .path-bar .fill { fill: var(--foggle-bar, #5B87E8); }
  .path-bar.snag .fill { fill: var(--foggle-bar-snag, #C98282); }
  .path-pct {
    text-align: right;
    font-variant-numeric: tabular-nums;
    font-weight: 500;
    color: var(--foggle-on-surface, #F3F4F6);
  }
  .path-note {
    margin: 2px 0 0;
    font-size: 13px;
    line-height: 19px;
    color: var(--foggle-muted, #9AA1AE);
  }

  .pills-block {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .pills-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .pill-btn {
    min-height: 44px;
    padding: 10px 12px;
    border-radius: 10px;
    border: 1px solid var(--foggle-outline, #5B6373);
    background: var(--foggle-surface-elevated, #151821);
    color: var(--foggle-on-surface, #F3F4F6);
    font: 500 13px/18px var(--foggle-font-sans, sans-serif);
    text-align: left;
    cursor: pointer;
  }
  .pill-btn:hover { background: var(--foggle-surface-highest, #1E222B); }

  .btn-primary {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 48px;
    width: 100%;
    padding: 12px 18px;
    border: 1px solid transparent;
    border-radius: 10px;
    background: var(--foggle-primary, #6F9BFF);
    color: var(--foggle-on-primary, #0A0B0E);
    font: 600 14px/20px var(--foggle-font-sans, sans-serif);
    letter-spacing: -0.005em;
    cursor: pointer;
    text-decoration: none;
  }
  .btn-primary:hover { background: var(--foggle-primary-hover, #85ABFF); }
  .btn-secondary {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 44px;
    min-width: 44px;
    padding: 10px 14px;
    border: 1px solid var(--foggle-outline, #5B6373);
    border-radius: 10px;
    background: transparent;
    color: var(--foggle-on-surface, #F3F4F6);
    font: 500 13px/18px var(--foggle-font-sans, sans-serif);
    cursor: pointer;
    text-decoration: none;
    white-space: nowrap;
  }
  .btn-primary:focus-visible,
  .btn-secondary:focus-visible,
  .pill-btn:focus-visible {
    outline: 2px solid var(--foggle-focus-ring, #6F9BFF);
    outline-offset: 2px;
  }
  .cta-caption {
    margin: 0;
    font-size: 12px;
    line-height: 16px;
    color: var(--foggle-muted, #9AA1AE);
    text-align: center;
  }

  .ent-rows {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
  }
  .ent-rows li {
    display: flex;
    align-items: baseline;
    gap: 12px;
    padding: 10px 0;
    border-top: 1px solid var(--foggle-hairline, rgba(255,255,255,0.08));
    font-size: 13px;
    line-height: 19px;
    color: var(--foggle-on-surface-variant, #C3C8D2);
  }
  .ent-tag {
    flex: none;
    min-width: 68px;
    font-size: 12px;
    font-weight: 600;
    color: var(--foggle-on-surface, #F3F4F6);
  }
  .ent-rows-loading li span {
    color: transparent;
    background: var(--foggle-surface-highest, #1E222B);
    border-radius: 6px;
    position: relative;
    overflow: hidden;
  }
  .ent-rows-loading li span::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(90deg, transparent, rgba(255,255,255,0.05), transparent);
    transform: translateX(-100%);
    animation: foggle-shimmer 1.4s ease-in-out infinite;
  }
  .actions-row {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .actions-row .btn-primary { flex: 1 1 200px; width: auto; }

  .skel {
    background: var(--foggle-surface-highest, #1E222B);
    border-radius: 6px;
    position: relative;
    overflow: hidden;
    display: block;
  }
  .skel-copy {
    color: transparent;
    background: var(--foggle-surface-highest, #1E222B);
    border-radius: 6px;
  }
  .skel::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(90deg, transparent, rgba(255,255,255,0.05), transparent);
    transform: translateX(-100%);
    animation: foggle-shimmer 1.4s ease-in-out infinite;
  }
  @keyframes foggle-shimmer { 100% { transform: translateX(100%); } }
  @media (prefers-reduced-motion: reduce) {
    .skel::after { animation: none; display: none; }
    .ent-rows-loading li span::after { animation: none; display: none; }
    .btn-primary, .pill-btn { transition: none; }
  }

  .state-title {
    margin: 0;
    font-size: 16px;
    line-height: 22px;
    font-weight: 600;
    color: var(--foggle-on-surface, #F3F4F6);
  }
  .state-copy {
    margin: 0;
    font-size: 13px;
    line-height: 19px;
    color: var(--foggle-muted, #9AA1AE);
  }

  .skel-w-32 { width: 32px; }
  .skel-w-52 { width: 52px; }
  .skel-w-54 { width: 54px; }
  .skel-w-56 { width: 56px; }
  .skel-w-62 { width: 62px; }
  .skel-w-64 { width: 64px; }
  .skel-w-68 { width: 68px; }
  .skel-w-74 { width: 74px; }
  .skel-w-76 { width: 76px; }
  .skel-w-84 { width: 84px; }
  .skel-w-86 { width: 86px; }
  .skel-w-92 { width: 92px; }
  .skel-w-104 { width: 104px; }
  .skel-w-96 { width: 96px; }
  .skel-h-96 { height: 96px; border-radius: 50%; }
  .skel-w-110 { width: 110px; }
  .skel-w-128 { width: 128px; }
  .skel-w-140 { width: 140px; }
  .skel-w-150 { width: 150px; }
  .skel-w-155 { width: 155px; }
  .skel-w-160 { width: 160px; }
  .skel-w-190 { width: 190px; }
  .skel-w-210 { width: 210px; }
  .skel-w-220 { width: 220px; }
  .skel-w-240 { width: 240px; }
  .skel-w-280 { width: 280px; }
  .skel-w-360 { width: 360px; max-width: 90%; }
  .skel-w-90p { width: 90%; max-width: 95%; }
  .skel-w-95p { width: 95%; }
  .skel-w-full { width: 100%; }
  .skel-h-6 { height: 6px; border-radius: 999px; }
  .skel-h-16 { height: 16px; }
  .skel-h-18 { height: 18px; }
  .skel-h-19 { height: 19px; }
  .skel-h-21 { height: 21px; }
  .skel-h-22 { height: 22px; }
  .skel-h-24 { height: 24px; }
  .skel-h-32 { height: 32px; }
  .skel-h-34 { height: 34px; }
  .skel-h-36 { height: 36px; }
  .skel-h-38 { height: 38px; }
  .skel-h-40 { height: 40px; }
  .skel-h-44 { height: 44px; border-radius: 10px; }
  .skel-h-48 { height: 48px; border-radius: 10px; }
  .skel-h-56 { height: 56px; border-radius: 10px; }
  .skel-h-57 { height: 57px; }
  .skel-h-174 { height: 174px; border-radius: 12px; }
  .skel-end { justify-self: end; }
  .skel-center { margin: 0 auto; }
  .skel-flex { flex: 1; }

  @container foggle-card (max-width: 320px) {
    .pills-grid { grid-template-columns: 1fr; }
  }
  @container foggle-card (max-width: 460px) {
    .hero-h1 { font-size: 26px; line-height: 32px; }
    .kpi-item { padding-right: 16px; }
    .kpi-item + .kpi-item { padding-left: 16px; }
    .gp-panel {
      grid-template-columns: 1fr;
      gap: 16px;
    }
    .hl-row {
      grid-template-columns: minmax(0, 1fr) auto;
      row-gap: 8px;
    }
    .spark { grid-column: 1 / -1; width: 100%; height: 28px; }
    .hl-row .path-bar { grid-column: 1 / -1; width: 100%; }
    .actions-row { flex-direction: column; align-items: stretch; }
    .actions-row .btn-primary { flex: 0 0 auto; min-height: 48px; width: 100%; }
    .actions-row .btn-secondary { flex: 0 0 auto; width: 100%; }
  }
`
