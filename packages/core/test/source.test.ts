import { describe, expect, it } from 'vitest'
import { createSource, matchRoute, parseLocation } from '../src/source.js'

describe('location source', () => {
  it('parses path, search and hash', () => {
    const location = parseLocation('/home/feed?tab=all#top')
    expect(location).toMatchObject({ pathname: '/home/feed', search: '?tab=all', hash: '#top' })
  })

  it('notifies subscribers on push and replace', () => {
    const source = createSource('/home')
    let calls = 0
    const unsubscribe = source.subscribe(() => calls++)
    source.push('/wallet')
    source.replace('/settings')
    expect(source.getLocation().pathname).toBe('/settings')
    expect(calls).toBe(2)
    unsubscribe()
    source.push('/ignored')
    expect(calls).toBe(2)
  })

  it('matches route globs', () => {
    expect(matchRoute('/home/feed', ['/home/*'])).toBe(true)
    expect(matchRoute('/wallet', ['/home/*'])).toBe(false)
    expect(matchRoute('/anything', undefined)).toBe(true)
  })
})
