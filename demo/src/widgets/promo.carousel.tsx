import { useState } from 'react'
import { Icon } from '../lib/icons'
import type { IconName } from '../lib/icons'
import { Button, Pill } from '../lib/ui'

interface Offer {
  id: string
  eyebrow: string
  title: string
  detail: string
  action: string
  done: string
  confirmation: string
  tone: 'accent' | 'positive' | 'amber'
  icon: IconName
}

const offers: Offer[] = [
  {
    id: 'autosave',
    eyebrow: 'Smart saving',
    title: 'Round up every purchase into savings',
    detail: 'Set it once and let your spare change do the work. Average saved: $38 a month.',
    action: 'Turn on round-ups',
    done: 'Round-ups on',
    confirmation: 'Round-ups are on. Spare change moves to Savings every Friday.',
    tone: 'accent',
    icon: 'coins',
  },
  {
    id: 'travel',
    eyebrow: 'Partner offer',
    title: '3× points on travel through January',
    detail: 'Book flights and stays with your Northstar card to earn extra rewards.',
    action: 'See travel offers',
    done: 'Following travel offers',
    confirmation: 'You are following travel offers. New deals will appear here first.',
    tone: 'positive',
    icon: 'plane',
  },
  {
    id: 'coffee',
    eyebrow: 'Nearby',
    title: 'A $4 credit at your favourite coffee shop',
    detail: 'Pay with your Northstar card at participating cafés this week.',
    action: 'Claim credit',
    done: 'Credit claimed',
    confirmation: 'Credit claimed. Pay with your Northstar card at participating cafés this week.',
    tone: 'amber',
    icon: 'coffee',
  },
]

export function PromoCarousel() {
  const [index, setIndex] = useState(0)
  const [enabled, setEnabled] = useState<Record<string, boolean>>({})
  const offer = offers[index]
  const isOn = Boolean(enabled[offer.id])
  const move = (delta: number) => setIndex((current) => (current + delta + offers.length) % offers.length)
  const toggleOffer = () => setEnabled((current) => ({ ...current, [offer.id]: !current[offer.id] }))

  return (
    <article className={`widget widget-promo tone-${offer.tone}`}>
      <header className="widget-head">
        <div className="widget-head-main">
          <span className={`widget-tile tone-${offer.tone}`}>
            <Icon name={offer.icon} size={16} />
          </span>
          <div>
            <p className="widget-kicker">{offer.eyebrow}</p>
            <h3>Just for you</h3>
          </div>
        </div>
        <Pill tone="neutral" icon="sparkle">
          {index + 1} of {offers.length}
        </Pill>
      </header>
      <h4 className="promo-title">{offer.title}</h4>
      <p className="widget-note">{offer.detail}</p>
      {isOn && (
        <p className="promo-status" role="status">
          <Icon name="check" size={13} />
          <span>{offer.confirmation}</span>
        </p>
      )}
      <footer className="widget-foot promo-foot">
        <Button
          variant={isOn ? 'secondary' : 'primary'}
          icon={isOn ? 'check' : undefined}
          aria-pressed={isOn}
          onClick={toggleOffer}
        >
          {isOn ? offer.done : offer.action}
        </Button>
        <div className="promo-controls">
          <button
            type="button"
            className="icon-button"
            aria-label="Previous offer"
            onClick={() => move(-1)}
          >
            <Icon name="chevron-left" size={15} />
          </button>
          <div className="promo-dots">
            {offers.map((item, dot) => (
              <button
                key={item.id}
                type="button"
                className={`promo-dot${dot === index ? ' is-active' : ''}${enabled[item.id] ? ' is-done' : ''}`}
                aria-label={`Show offer ${dot + 1}: ${item.eyebrow}`}
                aria-current={dot === index ? 'true' : undefined}
                onClick={() => setIndex(dot)}
              />
            ))}
          </div>
          <button type="button" className="icon-button" aria-label="Next offer" onClick={() => move(1)}>
            <Icon name="chevron-right" size={15} />
          </button>
        </div>
      </footer>
    </article>
  )
}
