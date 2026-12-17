import React from 'react'
import { chart } from './chart.js'
import { format } from '../../lib/format.js'

export function WidgetA() {
  return React.createElement('section', null, format(chart(42)))
}
