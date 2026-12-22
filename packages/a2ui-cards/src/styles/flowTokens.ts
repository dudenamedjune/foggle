import { css } from 'lit'

export const flowCardStyles = css`
  :host {
    display: block;
    width: 100%;
    min-width: 0;
    container-type: inline-size;
    container-name: foggle-card;
    font-family: var(--foggle-font-sans, "Inter", sans-serif);
    color: var(--foggle-on-surface, #ECEEF2);
    -webkit-font-smoothing: antialiased;
    color-scheme: dark;
  }

  :host-context([data-theme="light"]),
  :host([data-theme="light"]) {
    color-scheme: light;
    --foggle-surface: #FFFFFF;
    --foggle-surface-elevated: #F6F7F9;
    --foggle-surface-highest: #E6E9EF;
    --foggle-on-surface: #111318;
    --foggle-on-surface-variant: #3E4552;
    --foggle-muted: #555D6D;
    --foggle-primary: #1D4ED8;
    --foggle-on-primary: #FFFFFF;
    --foggle-primary-hover: #1E40AF;
    --foggle-outline: #6E7787;
    --foggle-outline-variant: #D0D5DE;
    --foggle-ok: #065F46;
    --foggle-ok-bg: rgba(4, 120, 87, 0.10);
    --foggle-warn: #7A4600;
    --foggle-warn-bg: rgba(154, 91, 0, 0.10);
    --foggle-err: #B91C1C;
    --foggle-err-bg: rgba(185, 28, 28, 0.10);
    --foggle-gold: #8A5A00;
    --foggle-focus-ring: #1D4ED8;
  }

  :host-context([data-theme="dark"]),
  :host([data-theme="dark"]) {
    color-scheme: dark;
    --foggle-surface: #111318;
    --foggle-surface-elevated: #161920;
    --foggle-surface-highest: #1E222B;
    --foggle-on-surface: #ECEEF2;
    --foggle-on-surface-variant: #B4BBC8;
    --foggle-muted: #9AA1AE;
    --foggle-primary: #6B9EFF;
    --foggle-on-primary: #0A0B0E;
    --foggle-primary-hover: #82AEFF;
    --foggle-outline: #6B7382;
    --foggle-outline-variant: #2A2F3A;
    --foggle-ok: #34D399;
    --foggle-ok-bg: rgba(52, 211, 153, 0.12);
    --foggle-warn: #E5C07B;
    --foggle-warn-bg: rgba(229, 192, 123, 0.12);
    --foggle-err: #F59B9B;
    --foggle-err-bg: rgba(245, 155, 155, 0.12);
    --foggle-gold: #E8C56B;
    --foggle-focus-ring: #6B9EFF;
  }

  @media (prefers-color-scheme: light) {
    :host(:not([data-theme="dark"])) {
      color-scheme: light;
      --foggle-surface: #FFFFFF;
      --foggle-surface-elevated: #F6F7F9;
      --foggle-surface-highest: #E6E9EF;
      --foggle-on-surface: #111318;
      --foggle-on-surface-variant: #3E4552;
      --foggle-muted: #555D6D;
      --foggle-primary: #1D4ED8;
      --foggle-on-primary: #FFFFFF;
      --foggle-primary-hover: #1E40AF;
      --foggle-outline: #6E7787;
      --foggle-outline-variant: #D0D5DE;
      --foggle-ok: #065F46;
      --foggle-ok-bg: rgba(4, 120, 87, 0.10);
      --foggle-warn: #7A4600;
      --foggle-warn-bg: rgba(154, 91, 0, 0.10);
      --foggle-err: #B91C1C;
      --foggle-err-bg: rgba(185, 28, 28, 0.10);
      --foggle-gold: #8A5A00;
      --foggle-focus-ring: #1D4ED8;
    }
  }

  *, *::before, *::after { box-sizing: border-box; }

  .card {
    background: var(--foggle-surface, #111318);
    border: 1px solid var(--foggle-outline-variant, #2A2F3A);
    border-radius: var(--foggle-radius-card, 16px);
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    width: 100%;
    min-width: 0;
    overflow: hidden;
  }

  .card-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    min-width: 0;
  }
  .head-copy {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .eyebrow {
    font-size: 11px;
    line-height: 16px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--foggle-muted, #9AA1AE);
  }
  .title {
    margin: 0;
    font-size: 16px;
    line-height: 22px;
    font-weight: 600;
    letter-spacing: -0.015em;
    color: var(--foggle-on-surface, #ECEEF2);
  }
  .subtitle {
    margin: 0;
    font-size: 13px;
    line-height: 19px;
    color: var(--foggle-on-surface-variant, #B4BBC8);
  }
  .meta-pill {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: var(--foggle-radius-pill, 999px);
    background: var(--foggle-surface-elevated, #161920);
    border: 1px solid var(--foggle-outline-variant, #2A2F3A);
    font-family: var(--foggle-font-mono, monospace);
    font-size: 11px;
    line-height: 16px;
    font-weight: 500;
    color: var(--foggle-on-surface-variant, #B4BBC8);
    white-space: nowrap;
  }

  .badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 9px;
    border-radius: 6px;
    font-size: 12px;
    line-height: 16px;
    font-weight: 600;
    white-space: nowrap;
  }
  .badge-glyph {
    width: 7px;
    height: 7px;
    flex: none;
    display: inline-block;
  }
  .badge.ok { color: var(--foggle-ok); background: var(--foggle-ok-bg); }
  .badge.ok .badge-glyph { border-radius: 50%; background: currentColor; }
  .badge.warn { color: var(--foggle-warn); background: var(--foggle-warn-bg); }
  .badge.warn .badge-glyph { border-radius: 1px; transform: rotate(45deg); background: currentColor; }
  .badge.err { color: var(--foggle-err); background: var(--foggle-err-bg); }
  .badge.err .badge-glyph { border-radius: 1px; background: currentColor; }
  .badge.neutral { color: var(--foggle-on-surface-variant); background: var(--foggle-surface-highest); }
  .badge.neutral .badge-glyph { border-radius: 50%; border: 1.5px solid currentColor; }

  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
  }
  .kpi-tile {
    background: var(--foggle-surface-elevated, #161920);
    border: 1px solid var(--foggle-outline-variant, #2A2F3A);
    border-radius: var(--foggle-radius-inner, 10px);
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .kpi-label {
    font-size: 12px;
    line-height: 16px;
    color: var(--foggle-muted, #9AA1AE);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .kpi-value {
    font-family: var(--foggle-font-mono, monospace);
    font-variant-numeric: tabular-nums;
    font-size: 20px;
    line-height: 26px;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: var(--foggle-on-surface, #ECEEF2);
  }
  .kpi-value.gold { color: var(--foggle-gold); }
  .kpi-value.err { color: var(--foggle-err); }
  .kpi-note {
    font-size: 12px;
    line-height: 16px;
    color: var(--foggle-on-surface-variant, #B4BBC8);
  }

  .rank-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .rank-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 12px;
    border-radius: var(--foggle-radius-inner, 10px);
    background: var(--foggle-surface-elevated, #161920);
    border: 1px solid var(--foggle-outline-variant, #2A2F3A);
    min-width: 0;
  }
  .rank-main {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    flex: 1;
  }
  .rank-name {
    font-size: 14px;
    line-height: 20px;
    font-weight: 600;
    color: var(--foggle-on-surface, #ECEEF2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .rank-meta {
    font-size: 12px;
    line-height: 16px;
    color: var(--foggle-muted, #9AA1AE);
    font-family: var(--foggle-font-mono, monospace);
    font-variant-numeric: tabular-nums;
  }
  .rank-right {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: none;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .btn-primary {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 48px;
    padding: 12px 18px;
    border: 1px solid transparent;
    border-radius: var(--foggle-radius-inner, 10px);
    background: var(--foggle-primary, #6B9EFF);
    color: var(--foggle-on-primary, #0A0B0E);
    font: 600 14px/20px var(--foggle-font-sans, sans-serif);
    letter-spacing: -0.005em;
    cursor: pointer;
    text-decoration: none;
    flex: 1 1 auto;
    transition: background-color 140ms ease;
  }
  .btn-primary:hover { background: var(--foggle-primary-hover, #82AEFF); }
  .btn-primary:focus-visible,
  .btn-secondary:focus-visible,
  summary:focus-visible {
    outline: 2px solid var(--foggle-focus-ring, #6B9EFF);
    outline-offset: 2px;
  }
  .btn-secondary {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 44px;
    min-width: 44px;
    padding: 10px 14px;
    border: 1px solid var(--foggle-outline, #6B7382);
    border-radius: var(--foggle-radius-inner, 10px);
    background: transparent;
    color: var(--foggle-on-surface, #ECEEF2);
    font: 500 13px/18px var(--foggle-font-sans, sans-serif);
    cursor: pointer;
    text-decoration: none;
    white-space: nowrap;
  }
  .btn-secondary:hover {
    background: var(--foggle-surface-elevated, #161920);
  }

  .si-strip {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding-top: 2px;
  }
  .si-marks-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    color: var(--foggle-muted, #9AA1AE);
  }
  .si-mark {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
  }
  .si-mark svg { width: 15px; height: 15px; display: block; }
  .si-plus {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: 1px solid var(--foggle-outline, #6B7382);
    color: var(--foggle-muted, #9AA1AE);
  }
  .si-caption {
    margin: 0;
    font-size: 12px;
    line-height: 16px;
    color: var(--foggle-muted, #9AA1AE);
    text-align: center;
  }

  details.brief-preview {
    border: 1px solid var(--foggle-outline-variant, #2A2F3A);
    border-radius: var(--foggle-radius-inner, 10px);
    background: var(--foggle-surface-elevated, #161920);
    overflow: hidden;
  }
  details.brief-preview summary {
    list-style: none;
    min-height: 44px;
    padding: 10px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    cursor: pointer;
    font-size: 13px;
    font-weight: 500;
    color: var(--foggle-on-surface, #ECEEF2);
  }
  details.brief-preview summary::-webkit-details-marker { display: none; }
  .brief-code {
    margin: 0;
    padding: 12px 14px;
    border-top: 1px solid var(--foggle-outline-variant, #2A2F3A);
    font-family: var(--foggle-font-mono, monospace);
    font-size: 12px;
    line-height: 18px;
    color: var(--foggle-on-surface-variant, #B4BBC8);
    white-space: pre-wrap;
    word-break: break-word;
  }

  .ent-list {
    margin: 0;
    padding: 12px 14px;
    list-style: none;
    border-radius: var(--foggle-radius-inner, 10px);
    background: var(--foggle-surface-elevated, #161920);
    border: 1px solid var(--foggle-outline-variant, #2A2F3A);
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-size: 13px;
    line-height: 19px;
    color: var(--foggle-on-surface-variant, #B4BBC8);
  }
  .ent-list li {
    display: flex;
    align-items: baseline;
    gap: 8px;
  }
  .ent-tag {
    flex: none;
    font-family: var(--foggle-font-mono, monospace);
    font-size: 11px;
    font-weight: 600;
    color: var(--foggle-on-surface, #ECEEF2);
    min-width: 66px;
  }

  .skel-block {
    background: var(--foggle-surface-highest, #1E222B);
    border-radius: 6px;
    position: relative;
    overflow: hidden;
    display: inline-block;
  }
  .skel-block::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(90deg, transparent, rgba(255,255,255,0.05), transparent);
    transform: translateX(-100%);
    animation: foggle-shimmer 1.4s ease-in-out infinite;
  }
  @keyframes foggle-shimmer {
    100% { transform: translateX(100%); }
  }
  @media (prefers-reduced-motion: reduce) {
    .skel-block::after { animation: none; display: none; }
    .btn-primary { transition: none; }
  }

  .state-body {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 14px;
    border-radius: var(--foggle-radius-inner, 10px);
    background: var(--foggle-surface-elevated, #161920);
    border: 1px solid var(--foggle-outline-variant, #2A2F3A);
  }
  .state-heading {
    margin: 0;
    font-size: 14px;
    line-height: 20px;
    font-weight: 600;
    color: var(--foggle-on-surface, #ECEEF2);
  }
  .state-text {
    margin: 0;
    font-size: 13px;
    line-height: 19px;
    color: var(--foggle-on-surface-variant, #B4BBC8);
  }

  .skel-flex { flex: 1; }
  .skel-w-64 { width: 64px; }
  .skel-w-68 { width: 68px; }
  .skel-w-72 { width: 72px; }
  .skel-w-76 { width: 76px; }
  .skel-w-78 { width: 78px; }
  .skel-w-82 { width: 82px; }
  .skel-w-86 { width: 86px; }
  .skel-w-90 { width: 90px; }
  .skel-w-92 { width: 92px; }
  .skel-w-94 { width: 94px; }
  .skel-w-96 { width: 96px; }
  .skel-w-104 { width: 104px; }
  .skel-w-110 { width: 110px; }
  .skel-w-118 { width: 118px; }
  .skel-w-132 { width: 132px; }
  .skel-w-136 { width: 136px; }
  .skel-w-140 { width: 140px; }
  .skel-w-142 { width: 142px; }
  .skel-w-150 { width: 150px; }
  .skel-w-180 { width: 180px; }
  .skel-w-190 { width: 190px; }
  .skel-w-205 { width: 205px; }
  .skel-w-210 { width: 210px; }
  .skel-w-230 { width: 230px; }
  .skel-w-240 { width: 240px; }
  .skel-w-260 { width: 260px; }
  .skel-w-265 { width: 265px; }
  .skel-w-88p { width: 88%; }
  .skel-w-92p { width: 92%; }
  .skel-w-full { width: 100%; }
  .skel-h-16 { height: 16px; }
  .skel-h-19 { height: 19px; }
  .skel-h-20 { height: 20px; }
  .skel-h-22 { height: 22px; }
  .skel-h-26 { height: 26px; }
  .skel-h-38 { height: 38px; }
  .skel-h-44 { height: 44px; }
  .skel-h-46 { height: 46px; }
  .skel-h-48 { height: 48px; }
  .skel-h-57 { height: 57px; }
  .skel-pill { border-radius: 999px; }
  .skel-btn { border-radius: 10px; }
  .skel-badge { border-radius: 6px; }
  .brief-expand {
    font-family: var(--foggle-font-mono, monospace);
    font-size: 11px;
    color: var(--foggle-muted, #9AA1AE);
  }

  @container foggle-card (max-width: 420px) {
    .kpi-grid {
      grid-template-columns: 1fr;
    }
    .kpi-tile {
      flex-direction: row;
      align-items: baseline;
      justify-content: space-between;
      gap: 10px;
    }
    .kpi-note { display: none; }
    .card-head {
      flex-direction: column;
      gap: 8px;
    }
    .rank-row {
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
    }
    .rank-right {
      width: 100%;
      justify-content: space-between;
    }
    .actions {
      flex-direction: column;
      align-items: stretch;
    }
    .btn-primary, .btn-secondary {
      width: 100%;
    }
  }
`
