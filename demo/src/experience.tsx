import { createContext, memo, useCallback, useContext, useMemo } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { createSource } from '@foggle/core'
import { FoggleProvider, FoggleSlot, useFoggleRuntime } from 'foggle'
import type { FoggleConfig, FoggleEvent, FoggleSink, FoggleStatsSync } from 'foggle'
import { BASE_CONFIG, DECLARED_ORDER, DEMO_BUILD_ID, DEMO_USER_ID, WIDGET_LABELS } from './config'
import { createDemoStatsSync } from './eventStore'
import { formatCurrency, formatPoints } from './lib/format'
import { Icon } from './lib/icons'
import type { IconName } from './lib/icons'
import { Button, ProgressBar } from './lib/ui'
import type { DemoController, DemoMode } from './useLiveDemo'
import { HelpLink } from './widgets/help.link'
import { InsightsChart } from './widgets/insights.chart'
import { PromoCarousel } from './widgets/promo.carousel'
import { QuickTip } from './widgets/quick.tip'
import { RewardsBanner } from './widgets/rewards.banner'
import { TipSurvey } from './widgets/tip.survey'
import { WalletBalance } from './widgets/wallet.balance'

export interface DemoExperienceProps {
  controller: DemoController
  /** default true; render the right-hand "Under the hood" inspector */
  showInspector?: boolean
}

type WidgetComponent = ComponentType<Record<string, unknown>>

/** Holdout mode pins every visitor to the control bucket: declared order, tracking on. */
const HOLDOUT_CONFIG: FoggleConfig = {
  ...BASE_CONFIG,
  rollout: { ...BASE_CONFIG.rollout, holdout: 1 },
}

// Everything the feed can render, inserted in declared order so plain mode
// (no provider) lays the cards out exactly as the config lists them.
const ALL_COMPONENTS: Record<string, WidgetComponent> = {
  'wallet.balance': WalletBalance as WidgetComponent,
  'insights.chart': InsightsChart as WidgetComponent,
  'rewards.banner': RewardsBanner as WidgetComponent,
  'promo.carousel': PromoCarousel as WidgetComponent,
  'tip.survey': TipSurvey as WidgetComponent,
  'quick.tip': QuickTip as WidgetComponent,
  'help.link': HelpLink as WidgetComponent,
}

// In provider mode help.link is left out of the registry on purpose: the slot
// only has loadWidget to call, which exercises the remote loading seam.
const PROVIDER_COMPONENTS: Record<string, WidgetComponent> = {
  'wallet.balance': ALL_COMPONENTS['wallet.balance'],
  'insights.chart': ALL_COMPONENTS['insights.chart'],
  'rewards.banner': ALL_COMPONENTS['rewards.banner'],
  'promo.carousel': ALL_COMPONENTS['promo.carousel'],
  'tip.survey': ALL_COMPONENTS['tip.survey'],
  'quick.tip': ALL_COMPONENTS['quick.tip'],
}

const REMOTE_IDS = new Set(BASE_CONFIG.widgets.filter((widget) => widget.remote).map((widget) => widget.id))

const REMOTE_DELAY_MS = 160

// Opened straight from disk, history.pushState cannot change the path. Use a
// manual source there; served over http(s) the default History source runs.
const openedAsFile =
  typeof window !== 'undefined' &&
  (window.location.protocol === 'file:' || window.location.pathname.endsWith('.html'))
const manualSource = openedAsFile ? createSource('/') : undefined

const MODES: { id: DemoMode; label: string }[] = [
  { id: 'personalized', label: 'Personalized' },
  { id: 'holdout', label: 'Holdout' },
  { id: 'plain', label: 'Plain' },
]

const MODE_HINTS: Record<DemoMode, string> = {
  personalized:
    'Provider on. Ranking, load guards, consent gate, statsSync and vitals are all live.',
  holdout:
    'Provider on with rollout.holdout forced to 1. Cards stay in declared order while events and vitals still flow.',
  plain:
    'Provider off. The same slot renders declared order with no ranking, tracking or storage.',
}

const FEED_COPY: Record<DemoMode, string> = {
  personalized:
    'Click a card or press Enter on it to record an interaction. foggle re-ranks on clicks and Enter only. Scrolling past a card records a view and never moves it.',
  holdout:
    'You are in the control group. Cards keep their declared order so you can compare against personalization; events are still collected.',
  plain:
    'No provider is mounted. The slot renders the declared order you passed in, so you can see the layout without foggle.',
}

function summaryCards() {
  return [
    {
      id: 'card-balance',
      label: 'Total balance',
      value: formatCurrency(12_480.22),
      icon: 'wallet' as const,
      tone: 'is-accent',
      meta: (
        <>
          <span className="summary-delta">
            <Icon name="trend-up" size={11} />
            +2.4%
          </span>
          <span>this month</span>
        </>
      ),
    },
    {
      id: 'card-spend',
      label: 'Monthly spend',
      value: formatCurrency(2_140.6),
      icon: 'spend' as const,
      tone: 'is-amber',
      meta: (
        <>
          <span className="summary-strong is-amber">34%</span>
          <span>of income</span>
        </>
      ),
    },
    {
      id: 'card-rewards',
      label: 'Rewards',
      value: `${formatPoints(3_280)} pts`,
      icon: 'star' as const,
      tone: 'is-positive',
      meta: (
        <>
          <span className="summary-strong is-positive">720 pts</span>
          <span>to next perk</span>
        </>
      ),
    },
    {
      id: 'card-savings',
      label: 'Savings goal',
      value: '68%',
      icon: 'target' as const,
      tone: 'is-positive',
      progress: 0.68,
      meta: (
        <>
          <span className="summary-strong">$6,800</span>
          <span>of $10,000 goal</span>
        </>
      ),
    },
  ]
}

const SUMMARY_ICONS: Record<'wallet' | 'spend' | 'star' | 'target', IconName> = {
  wallet: 'wallet',
  spend: 'card',
  star: 'star',
  target: 'target',
}

function SummaryStrip() {
  const cards = useMemo(() => summaryCards(), [])
  return (
    <section className="summary-grid" id="demo-summary" aria-label="Account summary">
      {cards.map((card) => (
        <article className="summary-card" id={card.id} key={card.id}>
          <div className="summary-top">
            <span className="summary-label">{card.label}</span>
            <span className={`summary-icon ${card.tone}`}>
              <Icon name={SUMMARY_ICONS[card.icon]} size={15} />
            </span>
          </div>
          <strong className="summary-value">{card.value}</strong>
          {'progress' in card && card.progress !== undefined && (
            <ProgressBar value={card.progress} label={`${card.label}: ${card.value}`} />
          )}
          <p className="summary-meta">{card.meta}</p>
        </article>
      ))}
    </section>
  )
}

function ModeChip({ mode }: { mode: DemoMode }) {
  if (mode === 'personalized') {
    return (
      <span className="mode-chip is-live">
        <Icon name="pulse" size={12} />
        Personalized
      </span>
    )
  }
  if (mode === 'holdout') {
    return (
      <span className="mode-chip is-holdout">
        <Icon name="shield" size={12} />
        Holdout · declared order
      </span>
    )
  }
  return (
    <span className="mode-chip is-plain">
      <Icon name="eye" size={12} />
      Plain · no tracking
    </span>
  )
}

function FeedSection({
  mode,
  children,
}: {
  mode: DemoMode
  children: ReactNode
}) {
  return (
    <section className="demo-feed-section" id="demo-feed" aria-label="For you feed">
      <header className="demo-section-head">
        <div>
          <div className="demo-section-title-row">
            <h3 className="demo-section-title">For you</h3>
            <ModeChip mode={mode} />
          </div>
          <p className="demo-section-sub">{FEED_COPY[mode]}</p>
        </div>
      </header>
      <div className="demo-feed">{children}</div>
    </section>
  )
}

const slotFallback = (
  <div className="widget-skeleton" role="status">
    <span className="skeleton-dot" aria-hidden="true" />
    Contacting support…
  </div>
)

/* ------------------------------------------------------------------ */
/* Mode nav (top of the demo, above the content it controls)           */
/* ------------------------------------------------------------------ */

function ModeNav() {
  const controller = useDemoController()
  return (
    <section className="demo-mode-nav" aria-label="Demo mode">
      <div className="demo-mode-nav-row">
        <p className="demo-mode-nav-label" id="demo-mode-label">
          Mode
        </p>
        <ModeSegmented controller={controller} />
      </div>
      <p className="demo-mode-nav-hint" aria-live="polite">
        {MODE_HINTS[controller.mode]}
      </p>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Controller subscription                                             */
/* ------------------------------------------------------------------ */

// The controller object gets a new identity on every event flush because it
// carries `events`. Only the inspector reads the event log, so it subscribes
// through context instead of receiving the controller as a prop. That keeps
// the memoized DemoSurface (provider, slot, widgets, summary) out of the
// 300ms flush render path: context updates reach consumers directly without
// re-rendering the memoized tree around them.
const DemoControllerContext = createContext<DemoController | null>(null)

function useDemoController(): DemoController {
  const controller = useContext(DemoControllerContext)
  if (!controller) throw new Error('Inspector must render inside DemoExperience')
  return controller
}

/* ------------------------------------------------------------------ */
/* Inspector (provider mode)                                           */
/* ------------------------------------------------------------------ */

function reasonTone(reason: string): string {
  if (reason.startsWith('guard')) return 'warning'
  if (reason === 'holdout') return 'warning'
  if (reason === 'explore') return 'accent'
  if (reason === 'ranked' || reason === 'pinned' || reason === 'locked' || reason === 'single') {
    return 'positive'
  }
  return 'neutral'
}

function reasonIcon(reason: string): IconName {
  if (reason.startsWith('guard') || reason === 'holdout') return 'shield'
  if (reason === 'explore') return 'sparkle'
  if (reason === 'ranked') return 'bars'
  if (reason === 'pinned') return 'pin'
  if (reason === 'locked') return 'lock'
  if (reason === 'single') return 'circle-dot'
  if (reason === 'cold-start') return 'clock'
  return 'dot'
}

function loadTone(load: string): string {
  if (load === 'eager') return 'eager'
  if (load === 'visible') return 'visible'
  if (load === 'intent') return 'intent'
  return 'idle'
}

const LOAD_ICONS: Record<string, IconName> = {
  eager: 'bolt',
  visible: 'eye',
  intent: 'cursor',
  idle: 'hourglass',
}

const EVENT_ICONS: Record<string, IconName> = {
  impression: 'eye',
  interaction: 'cursor',
  navigation: 'compass',
  load: 'cube',
  vital: 'pulse',
  error: 'alert',
}

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })
  } catch {
    return ''
  }
}

function eventLabel(event: FoggleEvent): string {
  if (event.widget) return WIDGET_LABELS[event.widget] ?? event.widget
  if (event.kind === 'navigation') return event.route ?? '/'
  if (event.kind === 'vital') return 'Document'
  return event.route ?? WIDGET_LABELS[event.widget ?? ''] ?? event.kind
}

function vitalDetails(event: FoggleEvent): string[] {
  if (event.kind !== 'vital' || !event.metric) return []
  const value =
    typeof event.value === 'number'
      ? event.metric === 'CLS'
        ? event.value.toFixed(3)
        : `${Math.round(event.value)} ms`
      : null
  const reading = value ? `${event.metric} ${value}` : event.metric
  return event.rating ? [reading, event.rating] : [reading]
}

function eventDetails(event: FoggleEvent): string[] {
  const parts: string[] = []
  if (event.position !== undefined) parts.push(`pos ${event.position}`)
  if (event.loadMode) parts.push(`load ${event.loadMode}`)
  if (event.remoteStatus) parts.push(`remote ${event.remoteStatus}`)
  if (event.loadMs !== undefined) parts.push(`${event.loadMs} ms`)
  parts.push(...vitalDetails(event))
  if (event.kind === 'interaction' && event.interactionType) parts.push(event.interactionType)
  return parts
}

const EventRow = memo(function EventRow({ event }: { event: FoggleEvent }) {
  const details = eventDetails(event)
  return (
    <li className="event-item">
      <div className="event-top">
        <span className={`event-kind kind-${event.kind}`}>
          <i className="event-kind-dot" aria-hidden="true" />
          <Icon name={EVENT_ICONS[event.kind] ?? 'dot'} size={11} />
          {event.kind}
        </span>
        <span className="event-label" title={eventLabel(event)}>
          {eventLabel(event)}
        </span>
        <time className="event-time" dateTime={new Date(event.ts).toISOString()}>
          {formatTime(event.ts)}
        </time>
      </div>
      {details.length > 0 && <p className="event-detail">{details.join(' · ')}</p>}
      {event.error && <p className="event-error">{event.error}</p>}
    </li>
  )
})

function ModeSegmented({ controller }: { controller: DemoController }) {
  return (
    <div className="segmented" role="group" aria-labelledby="demo-mode-label">
      {MODES.map((item) => {
        const active = controller.mode === item.id
        return (
          <button
            key={item.id}
            type="button"
            className={`segmented-button${active ? ' is-active' : ''}`}
            aria-pressed={active}
            onClick={() => controller.setMode(item.id)}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}

function SwitchRow({
  title,
  sub,
  checked,
  warn,
  onChange,
}: {
  title: string
  sub: string
  checked: boolean
  warn?: boolean
  onChange: () => void
}) {
  return (
    <div className="switch-row">
      <div className="switch-copy">
        <span className="switch-title">{title}</span>
        <span className="switch-sub">{sub}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        className={`switch${checked ? ' is-on' : ''}${warn ? ' is-warn' : ''}`}
        onClick={onChange}
      >
        <span className="switch-thumb" />
      </button>
    </div>
  )
}

function RuntimeInspector() {
  const controller = useDemoController()
  const runtime = useFoggleRuntime()
  if (!runtime) return null

  const { profile, config } = runtime
  const order = profile.order['home.feed'] ?? []
  const recent = controller.events.slice(-8).reverse()
  const holdout = profile.bucket === 'holdout'

  return (
    <aside className="inspector" id="demo-inspector" aria-label="Under the hood">
      <header className="inspector-head">
        <div>
          <p className="inspector-eyebrow">Inspector</p>
          <h3 className="inspector-title">Under the hood</h3>
        </div>
        <span className={`chip ${holdout ? 'chip-warning' : 'chip-accent'}`}>
          <Icon name="shield" size={12} />
          {holdout ? 'Holdout bucket' : 'Treatment bucket'}
        </span>
      </header>

      <div className="inspector-profile">
        <span className="inspector-profile-label">Profile</span>
        <code title={profile.profileId}>{profile.profileId}</code>
      </div>

      <section className="inspector-section">
        <div className="inspector-label-row">
          <p className="inspector-label">Resolved order</p>
          <span className="inspector-count" aria-label={`${order.length} widgets`}>
            {order.length}
          </span>
        </div>
        <ol className="inspector-order">
          {order.map((id, index) => {
            const reason = profile.reasons[id]
            const load = profile.load[id]
            const remote = REMOTE_IDS.has(id) || Boolean(config.widgets.find((w) => w.id === id)?.remote)
            return (
              <li className="inspector-order-item" key={id}>
                <span className="order-pos">{index + 1}</span>
                <div className="order-body">
                  <div className="order-top">
                    <span className="order-name">{WIDGET_LABELS[id] ?? id}</span>
                    {remote && (
                      <span className="order-remote" title="Optional remote delivery through loadWidget">
                        loadWidget
                      </span>
                    )}
                  </div>
                  <div className="order-chips">
                    {reason && (
                      <span className={`chip chip-${reasonTone(reason)}`}>
                        <Icon name={reasonIcon(reason)} size={12} />
                        {reason}
                      </span>
                    )}
                    {load && (
                      <span className={`chip chip-load chip-load-${loadTone(load)}`}>
                        <Icon name={LOAD_ICONS[load] ?? 'clock'} size={12} />
                        load · {load}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      </section>

      <section className="inspector-section">
        <SwitchRow
          title="Collect events"
          sub="Consent gate for impressions, clicks, loads and vitals"
          checked={controller.consent}
          onChange={() => controller.setConsent(!controller.consent)}
        />
        <SwitchRow
          title="Fail remote load"
          sub="Make the support widget's loadWidget call reject"
          checked={controller.failRemote}
          warn
          onChange={() => controller.setFailRemote(!controller.failRemote)}
        />
        <div className="inspector-actions">
          <Button variant="secondary" onClick={controller.newSession}>
            New session
          </Button>
          <Button variant="quiet" className="is-danger" onClick={controller.reset}>
            Reset
          </Button>
        </div>
      </section>

      <section className="inspector-section">
        <div className="inspector-label-row">
          <p className="inspector-label">Recent events</p>
          <span className="inspector-count" aria-label={`${controller.events.length} events total`}>
            {controller.events.length}
          </span>
        </div>
        {recent.length === 0 ? (
          <p className="inspector-empty">
            No events yet. Impressions land after a card is half visible for one second;
            interactions land on click or Enter; loads and vitals arrive as they finish.
          </p>
        ) : (
          <ul className="event-list" aria-label="Recent events">
            {recent.map((event) => (
              <EventRow key={event.id} event={event} />
            ))}
          </ul>
        )}
      </section>
    </aside>
  )
}

/* ------------------------------------------------------------------ */
/* Inspector (plain mode: no provider above it)                        */
/* ------------------------------------------------------------------ */

function PlainInspector() {
  const controller = useDemoController()
  return (
    <aside className="inspector" id="demo-inspector" aria-label="Under the hood">
      <header className="inspector-head">
        <div>
          <p className="inspector-eyebrow">Inspector</p>
          <h3 className="inspector-title">Under the hood</h3>
        </div>
        <span className="chip chip-neutral">
          <Icon name="eye" size={12} />
          Plain · no provider
        </span>
      </header>

      <section className="inspector-section">
        <p className="inspector-note">
          No FoggleProvider is mounted above this slot. It renders every component you passed in,
          in declared order, and nothing is ranked, tracked, buffered or stored.
        </p>
        <div className="inspector-label-row">
          <p className="inspector-label">Declared order</p>
          <span className="inspector-count">{DECLARED_ORDER.length}</span>
        </div>
        <ol className="inspector-order">
          {DECLARED_ORDER.map((id, index) => (
            <li className="inspector-order-item" key={id}>
              <span className="order-pos">{index + 1}</span>
              <div className="order-body">
                <div className="order-top">
                  <span className="order-name">{WIDGET_LABELS[id] ?? id}</span>
                  {REMOTE_IDS.has(id) && (
                    <span
                      className="order-remote"
                      title="Rendered locally in plain mode; provider mode loads it through loadWidget"
                    >
                      local in plain mode
                    </span>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="inspector-section">
        <p className="inspector-hint">
          Switch to Personalized or Holdout with the mode switcher at the top to mount the
          provider again. Events collected in those modes stay in the list below until you reset.
        </p>
        <div className="inspector-actions">
          <Button variant="quiet" className="is-danger" onClick={controller.reset}>
            Reset demo
          </Button>
        </div>
      </section>

      {controller.events.length > 0 && (
        <section className="inspector-section">
          <div className="inspector-label-row">
            <p className="inspector-label">Events from tracked modes</p>
            <span className="inspector-count">{controller.events.length}</span>
          </div>
          <p className="inspector-hint">Nothing new is being added while plain mode is active.</p>
        </section>
      )}
    </aside>
  )
}

/* ------------------------------------------------------------------ */
/* Experience                                                          */
/* ------------------------------------------------------------------ */

interface DemoSurfaceProps {
  mode: DemoMode
  consent: boolean
  consentEpoch: number
  failRemote: boolean
  sessionKey: number
  addEvents: DemoController['addEvents']
  showInspector: boolean
}

// Memoized so event flushes (which only change `events`) do not re-render the
// provider, the slot, the widgets or the summary strip.
const DemoSurface = memo(function DemoSurface({
  mode,
  consent,
  consentEpoch,
  failRemote,
  sessionKey,
  addEvents,
  showInspector,
}: DemoSurfaceProps) {
  const statsSync = useMemo<FoggleStatsSync>(() => createDemoStatsSync(), [])

  // Stable for as long as controller.addEvents is: the provider's emitter is
  // built from this array, so a fresh identity would drop buffered events.
  const sinks = useMemo<FoggleSink[]>(
    () => [
      {
        send(batch) {
          addEvents(batch)
        },
      },
    ],
    [addEvents],
  )

  // Stand-in for a remote entry: resolves the support widget after a short
  // delay, or rejects to exercise the slot's error path.
  const loadWidget = useCallback(
    async (id: string): Promise<WidgetComponent> => {
      if (id !== 'help.link') {
        throw new Error(`Unknown remote widget: ${id}`)
      }
      await new Promise<void>((resolve) => setTimeout(resolve, REMOTE_DELAY_MS))
      if (failRemote) {
        throw new Error('Support remote unavailable')
      }
      return ALL_COMPONENTS['help.link']
    },
    [failRemote],
  )

  const workspaceClass = `demo-workspace${showInspector ? '' : ' is-single'}`

  const hero = (
    <header className="demo-hero" id="demo-top">
      <p className="demo-eyebrow">Welcome back, Maya</p>
      <h2 className="demo-title">Your money, at a glance</h2>
      <p className="demo-sub">
        Balances, spending and rewards on one dashboard, with a home feed that foggle orders from
        your clicks and Enter presses.
      </p>
    </header>
  )

  if (mode === 'plain') {
    return (
      <div className="demo-surface">
        <ModeNav />
        {hero}
        <SummaryStrip />
        <div className={workspaceClass}>
          <FeedSection mode="plain">
            <FoggleSlot name="home.feed" components={ALL_COMPONENTS} className="feed-item" />
          </FeedSection>
          {showInspector && <PlainInspector />}
        </div>
      </div>
    )
  }

  const holdout = mode === 'holdout'

  return (
    <div className="demo-surface">
      <ModeNav />
      {hero}
      <FoggleProvider
        key={`${sessionKey}-${mode}-${consentEpoch}`}
        config={holdout ? HOLDOUT_CONFIG : BASE_CONFIG}
        userId={DEMO_USER_ID}
        buildId={DEMO_BUILD_ID}
        consent={consent}
        statsSync={statsSync}
        sinks={sinks}
        flushIntervalMs={300}
        source={manualSource}
        loadWidget={loadWidget}
        autoTrack={{ keyboard: true, detail: true, env: true, events: ['change', 'submit'] }}
      >
        <SummaryStrip />
        <div className={workspaceClass}>
          <FeedSection mode={mode}>
            <FoggleSlot
              key={failRemote ? 'fail' : 'ok'}
              name="home.feed"
              components={PROVIDER_COMPONENTS}
              className="feed-item"
              fallback={slotFallback}
            />
          </FeedSection>
          {showInspector && <RuntimeInspector />}
        </div>
      </FoggleProvider>
    </div>
  )
})

export function DemoExperience({ controller, showInspector = true }: DemoExperienceProps) {
  return (
    <DemoControllerContext.Provider value={controller}>
      <DemoSurface
        mode={controller.mode}
        consent={controller.consent}
        consentEpoch={controller.consentEpoch}
        failRemote={controller.failRemote}
        sessionKey={controller.sessionKey}
        addEvents={controller.addEvents}
        showInspector={showInspector}
      />
    </DemoControllerContext.Provider>
  )
}
