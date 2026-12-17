import { useState } from 'react'
import { Ring } from '../lib/charts'
import { formatPoints } from '../lib/format'
import { Button, Pill } from '../lib/ui'

export function RewardsBanner() {
  const [claimed, setClaimed] = useState(false)

  return (
    <article className="widget widget-rewards" id="widget-rewards">
      <div className="rewards-copy">
        <header className="widget-head">
          <div>
            <p className="widget-kicker">Northstar rewards</p>
            <h3>{formatPoints(3_280)} points</h3>
          </div>
          <Pill tone="positive" icon="star">
            Gold tier
          </Pill>
        </header>
        <p className="widget-note">
          {claimed
            ? 'Nice. Your $10 statement credit is on its way.'
            : '720 points until your next $10 statement credit.'}
        </p>
        <Button
          variant={claimed ? 'secondary' : 'primary'}
          icon={claimed ? 'check' : 'gift'}
          disabled={claimed}
          onClick={() => setClaimed(true)}
        >
          {claimed ? 'Redeemed' : 'Redeem 2,500 points'}
        </Button>
      </div>
      <div className="rewards-ring">
        <Ring value={0.72} size={66} label="Progress to next reward tier" />
      </div>
    </article>
  )
}
