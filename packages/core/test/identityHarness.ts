import {
  STORAGE_KEYS,
  getOrCreateSessionId,
  localStorageSafe,
  resolveAnonymousId,
  sessionStorageSafe,
} from '../src/index.js'

const sessionStore = sessionStorageSafe()
const anonStore = localStorageSafe()

window.foggleIdentity = {
  sessionId() {
    return getOrCreateSessionId(sessionStore)
  },
  anon(consent: boolean) {
    return resolveAnonymousId({ consent, storage: anonStore })
  },
  storedAnon() {
    return anonStore.get(STORAGE_KEYS.anon)
  },
  storedSession() {
    return sessionStore.get(STORAGE_KEYS.session)
  },
}
