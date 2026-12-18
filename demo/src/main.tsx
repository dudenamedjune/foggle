import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { DEMO_BUILD_ID } from './config'
import { DemoExperience } from './experience'
import { Icon } from './lib/icons'
import type { IconName } from './lib/icons'
import './styles.css'
import { useLiveDemo } from './useLiveDemo'

interface NavItem {
  id: string
  label: string
  href: string
  icon: IconName
  title: string
  sub: string
}

const PRIMARY_NAV: NavItem[] = [
  { id: 'overview', label: 'Overview', href: '#demo-top', icon: 'home', title: 'Overview', sub: 'Personal dashboard' },
  { id: 'wallet', label: 'Wallet', href: '#widget-wallet', icon: 'wallet', title: 'Wallet', sub: 'Balance and accounts' },
  { id: 'insights', label: 'Insights', href: '#widget-insights', icon: 'insights', title: 'Insights', sub: 'Spending and feed signals' },
  { id: 'rewards', label: 'Rewards', href: '#widget-rewards', icon: 'star', title: 'Rewards', sub: 'Points and perks' },
  { id: 'cards', label: 'Cards', href: '#card-spend', icon: 'card', title: 'Cards', sub: 'Spending this month' },
]

const SUPPORT_NAV: NavItem[] = [
  { id: 'help', label: 'Help', href: '#widget-help', icon: 'help', title: 'Help', sub: 'Support and help centre' },
]

const ALL_NAV = [...PRIMARY_NAV, ...SUPPORT_NAV]

function BrandMark() {
  return (
    <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
      <path
        d="M12 2.6l2.3 7.1 7.1 2.3-7.1 2.3L12 21.4l-2.3-7.1L2.6 12l7.1-2.3z"
        fill="currentColor"
      />
      <circle cx="12" cy="12" r="1.6" fill="var(--accent)" />
    </svg>
  )
}

function NavLink({
  item,
  active,
  onSelect,
}: {
  item: NavItem
  active: boolean
  onSelect: (id: string) => void
}) {
  return (
    <a
      className={`ns-nav-item${active ? ' is-active' : ''}`}
      href={item.href}
      aria-current={active ? 'page' : undefined}
      onClick={() => onSelect(item.id)}
    >
      <Icon name={item.icon} size={17} />
      <span>{item.label}</span>
    </a>
  )
}

function App() {
  const controller = useLiveDemo()
  const [activeNav, setActiveNav] = useState('overview')
  const current = ALL_NAV.find((item) => item.id === activeNav) ?? PRIMARY_NAV[0]

  return (
    <div className="ns-shell">
      <aside className="ns-sidebar">
        <div className="ns-brand">
          <span className="ns-brand-mark">
            <BrandMark />
          </span>
          <span className="ns-brand-text">
            <span className="ns-brand-name">Northstar</span>
            <span className="ns-brand-tag">foggle demo</span>
          </span>
        </div>

        <nav className="ns-nav" aria-label="Primary">
          <div className="ns-nav-group">
            <p className="ns-nav-label">Workspace</p>
            {PRIMARY_NAV.map((item) => (
              <NavLink key={item.id} item={item} active={activeNav === item.id} onSelect={setActiveNav} />
            ))}
          </div>
          <div className="ns-nav-group">
            <p className="ns-nav-label">Support</p>
            {SUPPORT_NAV.map((item) => (
              <NavLink key={item.id} item={item} active={activeNav === item.id} onSelect={setActiveNav} />
            ))}
          </div>
        </nav>

        <div className="ns-user-card">
          <span className="ns-avatar" aria-hidden="true">
            MC
          </span>
          <span className="ns-user-text">
            <span className="ns-user-name">Maya Chen</span>
            <span className="ns-user-meta">Personal · demo</span>
          </span>
        </div>
      </aside>

      <div className="ns-body">
        <header className="ns-topbar">
          <div className="ns-topbar-heading">
            <h1 className="ns-topbar-title">{current.title}</h1>
            <p className="ns-topbar-sub">{current.sub}</p>
          </div>
          <div className="ns-topbar-actions">
            <span className="ns-build-chip" title="Build attached to every foggle event">
              <span className="ns-build-dot" aria-hidden="true" />
              Build {DEMO_BUILD_ID}
            </span>
            <button type="button" className="ui-button ui-button-primary" onClick={controller.newSession}>
              <Icon name="refresh" size={14} />
              New session
            </button>
            <button type="button" className="ui-button ui-button-secondary" onClick={controller.reset}>
              Reset
            </button>
          </div>
        </header>

        <main className="ns-main">
          <DemoExperience controller={controller} />
        </main>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
