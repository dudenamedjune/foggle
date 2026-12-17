import React from 'react'
import { list } from './list.js'
import { format } from '../../lib/format.js'

export function WidgetB() {
  return React.createElement('ul', null, list().map((item) => React.createElement('li', { key: item }, format(item))))
}
