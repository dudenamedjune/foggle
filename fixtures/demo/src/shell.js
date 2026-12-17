import React from 'react'
import { WidgetA } from './widgets/a/index.js'
import { WidgetB } from './widgets/b/index.js'

export function Shell() {
  return React.createElement('div', null, React.createElement(WidgetA), React.createElement(WidgetB))
}
