import type { ReactNode } from 'react'

/**
 * One calm stroke-icon family for the demo and inspector pills.
 * 24px grid, 1.7 stroke, round caps and joins; render at 12–16px.
 */
export type IconName =
  | 'scissors'
  | 'clock'
  | 'hourglass'
  | 'eye'
  | 'cursor'
  | 'bars'
  | 'check'
  | 'arrow-down'
  | 'arrow-up-right'
  | 'trend-up'
  | 'plus'
  | 'transfer'
  | 'help'
  | 'chat'
  | 'home'
  | 'wallet'
  | 'insights'
  | 'star'
  | 'card'
  | 'shield'
  | 'cube'
  | 'pulse'
  | 'dot'
  | 'chevron-left'
  | 'chevron-right'
  | 'chevron-down'
  | 'sparkle'
  | 'pin'
  | 'lock'
  | 'circle-dot'
  | 'compass'
  | 'alert'
  | 'send'
  | 'book'
  | 'coffee'
  | 'plane'
  | 'coins'
  | 'target'
  | 'gift'
  | 'x'
  | 'refresh'
  | 'bolt'

const ICONS: Record<IconName, ReactNode> = {
  scissors: (
    <>
      <circle cx="6" cy="6" r="2.6" />
      <circle cx="6" cy="18" r="2.6" />
      <path d="M8.15 7.75 12 12" />
      <path d="M19.8 4.4 8.15 16.25" />
      <path d="m14.6 14.6 5.2 5" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.6V12l3 1.8" />
    </>
  ),
  hourglass: (
    <>
      <path d="M6.5 4h11M6.5 20h11" />
      <path d="M8 4v2.6c0 1.6 4 3.4 4 5.4 0-2 4-3.8 4-5.4V4" />
      <path d="M8 20v-2.6c0-1.6 4-3.4 4-5.4 0 2 4 3.8 4 5.4V20" />
    </>
  ),
  eye: (
    <>
      <path d="M2.8 12S6.3 5.8 12 5.8 21.2 12 21.2 12 17.7 18.2 12 18.2 2.8 12 2.8 12Z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  cursor: (
    <>
      <path d="M5 4.4 10.4 19l2.4-5.6 5.7-2.3z" />
      <path d="m13.3 13.3 5.2 5.2" />
    </>
  ),
  bars: (
    <>
      <path d="M5.5 19.5v-7" />
      <path d="M12 19.5V4.5" />
      <path d="M18.5 19.5v-4.5" />
    </>
  ),
  check: <path d="m5 12.6 4.3 4.2L19 7" />,
  'arrow-down': (
    <>
      <path d="M12 4v11" />
      <path d="m7.6 10.8 4.4 4.4 4.4-4.4" />
      <path d="M5.5 19.5h13" />
    </>
  ),
  'arrow-up-right': (
    <>
      <path d="M7 17 17 7" />
      <path d="M8.6 7H17v8.4" />
    </>
  ),
  'trend-up': (
    <>
      <path d="m4 16.6 5.5-5.5 3.5 3L20 7.4" />
      <path d="M14.6 7.4H20V13" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  transfer: (
    <>
      <path d="M4 8.5h15" />
      <path d="M15.4 5 19 8.5 15.4 12" />
      <path d="M20 15.5H5" />
      <path d="M8.6 12 5 15.5 8.6 19" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .9-1 1.6" />
      <circle cx="12" cy="16.5" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  chat: (
    <>
      <path d="M4.5 6.3A1.8 1.8 0 0 1 6.3 4.5h11.4a1.8 1.8 0 0 1 1.8 1.8v8.4a1.8 1.8 0 0 1-1.8 1.8h-5.9L7.5 19.8v-3.3H6.3a1.8 1.8 0 0 1-1.8-1.8z" />
      <path d="M8.5 9.2h7M8.5 12.3h4.6" />
    </>
  ),
  home: (
    <>
      <path d="M4 10.4 12 4l8 6.4v8.1a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z" />
      <path d="M9.6 20v-5.8h4.8V20" />
    </>
  ),
  wallet: (
    <>
      <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h11A2.5 2.5 0 0 1 20 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5z" />
      <path d="M15.6 10.8H20v4.4h-4.4a2.2 2.2 0 0 1 0-4.4Z" />
      <circle cx="15.9" cy="13" r="0.85" fill="currentColor" stroke="none" />
    </>
  ),
  insights: (
    <>
      <path d="M4 5v14h16" />
      <path d="m8 14.5 3.5-3.5 2.5 2 4.5-5" />
    </>
  ),
  star: <path d="m12 4.2 2.3 4.7 5.2.8-3.8 3.7.9 5.2-4.6-2.5-4.6 2.5.9-5.2-3.8-3.7 5.2-.8z" />,
  card: (
    <>
      <rect x="3.5" y="6" width="17" height="12" rx="2.4" />
      <path d="M3.5 10.2h17" />
      <path d="M7 14.6h4" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.5 5 6.2v5.3c0 4.2 2.9 7.3 7 9 4.1-1.7 7-4.8 7-9V6.2z" />
      <path d="m9.2 12.2 2 2 3.6-3.8" />
    </>
  ),
  cube: (
    <>
      <path d="M12 3.5 20 8v8l-8 4.5L4 16V8z" />
      <path d="M4 8l8 4.5L20 8" />
      <path d="M12 12.5v8" />
    </>
  ),
  pulse: <path d="M3 12.5h4l2.2-5.5 4 10.5 2.3-5H21" />,
  dot: <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />,
  'chevron-left': <path d="m14.5 6-6 6 6 6" />,
  'chevron-right': <path d="m9.5 6 6 6-6 6" />,
  'chevron-down': <path d="m6 9.5 6 6 6-6" />,
  sparkle: (
    <>
      <path d="m12 3.6 1.9 5.3 5.3 1.9-5.3 1.9L12 18l-1.9-5.3-5.3-1.9 5.3-1.9z" />
      <path d="m18.6 15.4.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" />
    </>
  ),
  pin: (
    <>
      <path d="M9 4.5h6l-.8 5 3 3.5H6.8l3-3.5z" />
      <path d="M12 13v7" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
      <circle cx="12" cy="15.5" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  'circle-dot': (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m15 9-1.8 4.2L9 15l1.8-4.2z" />
    </>
  ),
  alert: (
    <>
      <path d="M12 4.2 20.4 19H3.6z" />
      <path d="M12 10v4" />
      <circle cx="12" cy="16.5" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  send: (
    <>
      <path d="M20.2 4 3.6 10.8l6.4 2.5 2.5 6.4z" />
      <path d="m10 13.3 10.2-9.3" />
    </>
  ),
  book: (
    <>
      <path d="M12 6.6C10.4 5.2 8.2 4.6 4.5 4.9v13c3.7-.3 5.9.2 7.5 1.6 1.6-1.4 3.8-1.9 7.5-1.6v-13c-3.7-.3-5.9.3-7.5 1.7z" />
      <path d="M12 6.6v13" />
    </>
  ),
  coffee: (
    <>
      <path d="M5 8.8h11v5.4a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z" />
      <path d="M16 10.2h1.7a2.2 2.2 0 0 1 0 4.4H16" />
      <path d="M8.2 3.8v2.3M11.6 3.8v2.3M15 3.8v2.3" />
    </>
  ),
  plane: (
    <>
      <path d="M20.6 3.8 3.4 10.5l6.4 2.5 2.5 6.4z" />
      <path d="M9.8 13 20.6 3.8" />
    </>
  ),
  coins: (
    <>
      <ellipse cx="12" cy="6.8" rx="6" ry="2.4" />
      <path d="M6 6.8v5c0 1.3 2.7 2.4 6 2.4s6-1.1 6-2.4v-5" />
      <path d="M6 11.8v5c0 1.3 2.7 2.4 6 2.4s6-1.1 6-2.4v-5" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.4" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  gift: (
    <>
      <rect x="4" y="8.4" width="16" height="3.4" rx="1" />
      <path d="M5.3 11.8v7.4h13.4v-7.4M12 8.4v10.8" />
      <path d="M12 8.4c-1.2-3.2-5-3.4-5-1.1 0 1.2 2 1.1 5 1.1Zm0 0c1.2-3.2 5-3.4 5-1.1 0 1.2-2 1.1-5 1.1Z" />
    </>
  ),
  x: <path d="m6 6 12 12M18 6 6 18" />,
  refresh: (
    <>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <path d="M19.5 4.4v4.3h-4.3" />
    </>
  ),
  bolt: <path d="M13 3.5 5.6 13.2h5.5L10.6 20.5 18.5 10.8h-5.6z" />,
}

export function Icon({
  name,
  size = 16,
  strokeWidth = 1.7,
  className,
}: {
  name: IconName
  size?: number
  strokeWidth?: number
  className?: string
}) {
  return (
    <svg
      className={`ui-icon${className ? ` ${className}` : ''}`}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name]}
    </svg>
  )
}
