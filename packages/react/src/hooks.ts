"use client";

import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

/**
 * True once the element has been at least 50% visible. Stays true, because an
 * impression is a fact that happened, not a current state.
 */
export function useInView(
  ref: RefObject<HTMLElement | null>,
  enabled: boolean,
): boolean {
  const [inView, setInView] = useState(false)

  useEffect(() => {
    if (!enabled) return
    const element = ref.current
    if (!element) return
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5) setInView(true)
        }
      },
      { threshold: [0.5, 1] },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [enabled, ref])

  return inView
}

/** Fires once the element has been in view for `dwellMs`. */
export function useDwell(
  active: boolean,
  dwellMs: number,
  onDwell: () => void,
): void {
  const callback = useRef(onDwell)
  callback.current = onDwell

  useEffect(() => {
    if (!active) return
    const timer = setTimeout(() => callback.current(), dwellMs)
    return () => clearTimeout(timer)
  }, [active, dwellMs])
}
