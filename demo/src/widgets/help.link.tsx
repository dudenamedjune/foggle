import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Icon } from '../lib/icons'
import { Button, Pill } from '../lib/ui'

const topics = [
  { title: 'Freeze or replace a card', meta: 'Cards · 2 min read' },
  { title: 'Set up round-ups', meta: 'Savings · 3 min read' },
  { title: 'Dispute a charge', meta: 'Payments · 4 min read' },
]

type View = 'topics' | 'chat' | null

export function HelpLink() {
  const [view, setView] = useState<View>(null)
  const [draft, setDraft] = useState('')
  const [sent, setSent] = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  const toggle = (next: Exclude<View, null>) => {
    setView((current) => {
      const opening = current !== next
      if (opening && next === 'chat') {
        // Focus once the composer has mounted.
        window.setTimeout(() => inputRef.current?.focus(), 0)
      }
      return opening ? next : null
    })
  }

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const message = draft.trim()
    if (!message) return
    setSent((current) => [...current, message])
    setDraft('')
  }

  return (
    <article className="widget widget-help" id="widget-help">
      <header className="widget-head">
        <div className="widget-head-main">
          <span className="widget-tile tone-accent">
            <Icon name="help" size={16} />
          </span>
          <div>
            <p className="widget-kicker">Support</p>
            <h3>Need a hand?</h3>
          </div>
        </div>
        <Pill tone="positive" icon="chat">
          Online now
        </Pill>
      </header>
      <p className="widget-note">
        Real people, seven days a week. Average reply time is under two minutes.
      </p>

      {view === 'topics' && (
        <div className="help-panel" id="help-topics-panel" role="region" aria-label="Help centre topics">
          <p className="help-panel-title">Popular in the help centre</p>
          <ul className="help-topics">
            {topics.map((topic) => (
              <li key={topic.title} className="help-topic">
                <span className="help-topic-icon">
                  <Icon name="book" size={13} />
                </span>
                <span className="help-topic-body">
                  <span className="help-topic-title">{topic.title}</span>
                  <span className="help-topic-meta">{topic.meta}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {view === 'chat' && (
        <div className="help-panel help-chat" id="help-chat-panel" role="region" aria-label="Support chat">
          <p className="help-queue">
            <i className="dot dot-positive" aria-hidden="true" />
            You&rsquo;re in the queue · avg reply under 2 min
          </p>
          {sent.length > 0 && (
            <ul className="help-thread" aria-live="polite">
              {sent.map((message, index) => (
                <li key={`${index}-${message}`} className="help-message">
                  <span className="help-message-text">{message}</span>
                  <span className="help-message-meta">
                    <Icon name="check" size={12} /> Sent
                  </span>
                </li>
              ))}
              <li className="help-reply">
                <Icon name="chat" size={13} />
                <span>Thanks Maya, an agent will join this chat shortly.</span>
              </li>
            </ul>
          )}
          <form className="help-compose" onSubmit={send}>
            <label className="sr-only" htmlFor="help-chat-input">
              Message support
            </label>
            <input
              ref={inputRef}
              id="help-chat-input"
              className="help-input"
              type="text"
              value={draft}
              placeholder="Type a message…"
              autoComplete="off"
              onChange={(event) => setDraft(event.target.value)}
            />
            <Button variant="primary" type="submit" icon="send" disabled={draft.trim().length === 0}>
              Send
            </Button>
          </form>
        </div>
      )}

      <div className="widget-actions">
        <Button
          variant="secondary"
          icon="book"
          aria-expanded={view === 'topics'}
          aria-controls="help-topics-panel"
          onClick={() => toggle('topics')}
        >
          Browse help centre
        </Button>
        <Button
          variant="primary"
          icon="chat"
          aria-expanded={view === 'chat'}
          aria-controls="help-chat-panel"
          onClick={() => toggle('chat')}
        >
          {view === 'chat' ? 'Close chat' : 'Start a chat'}
        </Button>
      </div>
    </article>
  )
}
