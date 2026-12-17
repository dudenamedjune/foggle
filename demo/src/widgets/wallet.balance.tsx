import { useState } from 'react'
import { Sparkline } from '../lib/charts'
import { formatCurrency, formatPercent } from '../lib/format'
import { Icon } from '../lib/icons'
import { Button, Pill } from '../lib/ui'

type Panel = 'transfer' | 'add' | null

const ADD_AMOUNTS = [25, 50, 100]
const BASE_BALANCE = 12_480.22

export function WalletBalance() {
  const trend = [11.2, 11.5, 11.3, 11.9, 12.1, 11.8, 12.32, 12.48]
  const [panel, setPanel] = useState<Panel>(null)
  const [addAmount, setAddAmount] = useState(50)
  const [added, setAdded] = useState(0)
  const [note, setNote] = useState<string | null>(null)

  const togglePanel = (next: Exclude<Panel, null>) => {
    setNote(null)
    setPanel((current) => (current === next ? null : next))
  }

  const confirmTransfer = () => {
    setPanel(null)
    setNote('Moved $25 from Checking ·· 4021 to Savings ·· 8890.')
  }

  const confirmAdd = () => {
    setPanel(null)
    setAdded((current) => current + addAmount)
    setNote(`${formatCurrency(addAmount, 0)} added to Checking ·· 4021 · available now.`)
  }

  return (
    <article className="widget widget-wallet" id="widget-wallet">
      <header className="widget-head">
        <div>
          <p className="widget-kicker">Total balance</p>
          <h3>Everyday wallet</h3>
        </div>
        <Pill tone="positive" icon="trend-up">
          +{formatPercent(0.024)} this month
        </Pill>
      </header>
      <div className="wallet-figure">
        <strong>{formatCurrency(BASE_BALANCE + added)}</strong>
        <span className="wallet-delta">
          <Icon name="arrow-up-right" size={13} />
          +{formatCurrency(292.4)} since last week
        </span>
      </div>
      <Sparkline points={trend} height={62} label="Balance over the last eight weeks" />

      {note && (
        <p className="wallet-note" role="status">
          <Icon name="check" size={14} />
          <span>{note}</span>
          <button
            type="button"
            className="wallet-note-dismiss"
            aria-label="Dismiss confirmation"
            onClick={() => setNote(null)}
          >
            <Icon name="x" size={12} />
          </button>
        </p>
      )}

      {panel === 'transfer' && (
        <div className="wallet-panel" role="group" aria-label="Move money to savings">
          <div className="wallet-panel-rows">
            <div className="wallet-panel-row">
              <span className="wallet-panel-label">
                <i className="dot dot-accent" aria-hidden="true" /> From
              </span>
              <span className="wallet-panel-value">Checking ·· 4021</span>
            </div>
            <div className="wallet-panel-row">
              <span className="wallet-panel-label">
                <i className="dot dot-positive" aria-hidden="true" /> To
              </span>
              <span className="wallet-panel-value">Savings ·· 8890</span>
            </div>
          </div>
          <div className="wallet-panel-foot">
            <span className="wallet-panel-amount">
              Move <strong>$25</strong> to Savings
            </span>
            <div className="widget-actions">
              <Button variant="quiet" onClick={() => setPanel(null)}>
                Cancel
              </Button>
              <Button variant="primary" icon="transfer" onClick={confirmTransfer}>
                Move $25
              </Button>
            </div>
          </div>
        </div>
      )}

      {panel === 'add' && (
        <div className="wallet-panel" role="group" aria-label="Add money to checking">
          <div className="wallet-panel-row">
            <span className="wallet-panel-label">
              <i className="dot dot-accent" aria-hidden="true" /> To
            </span>
            <span className="wallet-panel-value">Checking ·· 4021</span>
          </div>
          <div className="wallet-panel-foot">
            <div className="wallet-amounts" role="group" aria-label="Amount to add">
              {ADD_AMOUNTS.map((amount) => (
                <button
                  key={amount}
                  type="button"
                  className={`wallet-amount${addAmount === amount ? ' is-active' : ''}`}
                  aria-pressed={addAmount === amount}
                  onClick={() => setAddAmount(amount)}
                >
                  ${amount}
                </button>
              ))}
            </div>
            <div className="widget-actions">
              <Button variant="quiet" onClick={() => setPanel(null)}>
                Cancel
              </Button>
              <Button variant="primary" icon="plus" onClick={confirmAdd}>
                Add ${addAmount}
              </Button>
            </div>
          </div>
        </div>
      )}

      <footer className="widget-foot">
        <div className="wallet-accounts">
          <span>
            <i className="dot dot-accent" aria-hidden="true" /> Checking ·· 4021
          </span>
          <span>
            <i className="dot dot-muted" aria-hidden="true" /> Savings ·· 8890
          </span>
        </div>
        <div className="widget-actions">
          <Button
            variant="secondary"
            icon="transfer"
            aria-expanded={panel === 'transfer'}
            onClick={() => togglePanel('transfer')}
          >
            Transfer
          </Button>
          <Button
            variant="primary"
            icon="plus"
            aria-expanded={panel === 'add'}
            onClick={() => togglePanel('add')}
          >
            Add money
          </Button>
        </div>
      </footer>
    </article>
  )
}
