import { useState } from 'react'
import { Button, Pill } from '../lib/ui'

const tips = [
  'Move $25 to savings on payday. Small and automatic beats big and occasional.',
  'Check subscriptions this weekend. Cancel one you have not used in a month.',
  'Try a no-spend Tuesday. It is an easy win for your weekly budget.',
]

export function QuickTip() {
  const [index, setIndex] = useState(0)

  return (
    <article className="widget widget-quick-tip">
      <header className="widget-head">
        <div>
          <p className="widget-kicker">Quick tip</p>
          <h3>One small money move</h3>
        </div>
        <Pill tone="neutral" icon="sparkle">
          {index + 1} of {tips.length}
        </Pill>
      </header>
      <p className="quick-tip-copy">{tips[index]}</p>
      <Button variant="quiet" icon="refresh" onClick={() => setIndex((current) => (current + 1) % tips.length)}>
        Another tip
      </Button>
    </article>
  )
}
