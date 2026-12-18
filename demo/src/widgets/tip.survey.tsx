import { useState } from 'react'
import { Icon } from '../lib/icons'
import type { IconName } from '../lib/icons'
import { Button, Pill } from '../lib/ui'

const options: { label: string; icon: IconName }[] = [
  { label: 'Feeling on track', icon: 'trend-up' },
  { label: 'A little stretched', icon: 'pulse' },
  { label: 'Not sure yet', icon: 'help' },
]

export function TipSurvey() {
  const [answer, setAnswer] = useState<string | null>(null)

  return (
    <article className="widget widget-tip">
      <header className="widget-head">
        <div>
          <p className="widget-kicker">Weekly check-in</p>
          <h3>How are you feeling about spending?</h3>
        </div>
        <Pill tone="accent" icon="clock">
          1 min
        </Pill>
      </header>
      {answer ? (
        <div className="tip-thanks" role="status">
          <p className="tip-thanks-copy">
            <Icon name="check" size={14} />
            <span>
              Thanks, Maya. We&rsquo;ll tune your insights around &ldquo;{answer}&rdquo;.
            </span>
          </p>
          <Button variant="quiet" onClick={() => setAnswer(null)}>
            Change answer
          </Button>
        </div>
      ) : (
        <div className="tip-options">
          {options.map((option) => (
            <Button key={option.label} variant="secondary" icon={option.icon} onClick={() => setAnswer(option.label)}>
              {option.label}
            </Button>
          ))}
        </div>
      )}
    </article>
  )
}
