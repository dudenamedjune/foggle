import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { memoryStorage } from '@foggle/core'
import type { FoggleConfig, Profile } from '@foggle/core'
import { FoggleProvider } from '../src/provider.js'
import { FoggleSlot } from '../src/slot.js'

const config: FoggleConfig = {
  version: 1,
  widgets: [
    { id: 'a', slot: 'home', order: 0 },
    { id: 'b', slot: 'home', order: 1 },
  ],
  ranking: { explorationRate: 0 },
  rollout: { enabled: true },
}

const profile: Profile = {
  v: 1,
  profileId: 'p1',
  bucket: 'treatment',
  order: { home: ['b', 'a'] },
  load: { a: 'visible', b: 'visible' },
  reasons: {},
  createdAt: 0,
  expiresAt: 0,
}

const A = () => <span>AAA</span>
const B = () => <span>BBB</span>

function render(ui: React.ReactNode): string {
  return renderToStaticMarkup(ui)
}

describe('<FoggleSlot>', () => {
  it('renders the component without a provider', () => {
    const html = render(<FoggleSlot id="anything" component={A} />)
    expect(html).toContain('AAA')
    expect(html).not.toContain('data-foggle-widget')
  })

  it('renders children without a provider', () => {
    const html = render(
      <FoggleSlot id="anything">
        <span>CHILD</span>
      </FoggleSlot>,
    )
    expect(html).toContain('CHILD')
  })

  it('renders a container slot in profile order', () => {
    const html = render(
      <FoggleProvider
        config={config}
        userId="user-1"
        profile={profile}
        storage={memoryStorage()}
        sinks={[]}
      >
        <FoggleSlot name="home" components={{ a: A, b: B }} />
      </FoggleProvider>,
    )
    expect(html.indexOf('BBB')).toBeLessThan(html.indexOf('AAA'))
    expect(html).toContain('data-foggle-widget="b"')
    expect(html).toContain('data-foggle-position="0"')
  })

  it('falls back to the declared order when no profile is provided', () => {
    const html = render(
      <FoggleProvider config={config} userId="user-1" storage={memoryStorage()} sinks={[]}>
        <FoggleSlot name="home" components={{ a: A, b: B }} />
      </FoggleProvider>,
    )
    expect(html.indexOf('AAA')).toBeLessThan(html.indexOf('BBB'))
  })

  it('honours the when predicate', () => {
    const html = render(
      <FoggleProvider
        config={config}
        userId="user-1"
        profile={profile}
        storage={memoryStorage()}
        sinks={[]}
      >
        <FoggleSlot id="a" component={A} when={() => false} />
      </FoggleProvider>,
    )
    expect(html).toBe('')
  })

  it('skips non-remote widgets missing from components', () => {
    const html = render(
      <FoggleProvider
        config={config}
        userId="user-1"
        profile={profile}
        storage={memoryStorage()}
        sinks={[]}
      >
        <FoggleSlot name="home" components={{ a: A }} fallback={<span>LOADING</span>} />
      </FoggleProvider>,
    )
    expect(html).toContain('AAA')
    expect(html).not.toContain('data-foggle-widget="b"')
    expect(html).not.toContain('LOADING')
  })

  it('renders a configured remote widget in a container slot before it loads', () => {
    const remoteConfig: FoggleConfig = {
      version: 1,
      widgets: [
        { id: 'a', slot: 'home', order: 0 },
        { id: 'remote.widget', slot: 'home', order: 1, remote: 'support', loadMode: 'eager' },
      ],
    }
    const remoteProfile: Profile = {
      ...profile,
      order: { home: ['a', 'remote.widget'] },
      load: { a: 'visible', 'remote.widget': 'eager' },
    }
    const html = render(
      <FoggleProvider
        config={remoteConfig}
        userId="user-1"
        profile={remoteProfile}
        storage={memoryStorage()}
        sinks={[]}
        loadWidget={() => Promise.resolve(B)}
      >
        <FoggleSlot name="home" components={{ a: A }} fallback={<span>LOADING</span>} />
      </FoggleProvider>,
    )
    expect(html).toContain('AAA')
    expect(html).toContain('data-foggle-widget="remote.widget"')
    expect(html).toContain('LOADING')
  })
})
