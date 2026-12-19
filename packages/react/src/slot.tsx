"use client";

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ComponentType, ReactNode } from 'react'
import type { LoadMode, Profile, WidgetConfig } from '@foggle/core'
import { useFoggleRuntime } from './context.js'
import type { FoggleRuntime } from './context.js'
import { useContinuousDwell, useDwell, useInView, useLiveInView } from './hooks.js'
import {
  PASSIVE_EVENTS,
  describeEnvironment,
  describeInteraction,
  describeWidget,
  isEngagementEvent,
  isNativeActivation,
} from './autoTrack.js'
import type { EnvironmentInput } from './autoTrack.js'

export interface FoggleSlotProps {
  /** Render one configured widget by id. */
  id?: string
  /** Render every widget assigned to a slot, in resolved order. */
  name?: string
  /** Component registry for container slots. */
  components?: Record<string, ComponentType<Record<string, unknown>>>
  /** Inline component for a single slot. Works without any config entry. */
  component?: ComponentType<Record<string, unknown>>
  /** Props forwarded to the widget component. */
  props?: Record<string, unknown>
  children?: ReactNode
  /** Shown while loading, on error, or when no loader is configured. */
  fallback?: ReactNode
  when?: (profile: Profile) => boolean
  className?: string
}

type LoadStatus = 'idle' | 'loading' | 'ready' | 'error' | 'unavailable'

interface SlotItemProps extends FoggleSlotProps {
  runtime: FoggleRuntime
  id: string
}

const loadCache = new WeakMap<
  NonNullable<FoggleRuntime['loadWidget']>,
  Map<string, Promise<ComponentType<Record<string, unknown>>>>
>()

function loadOnce(
  loader: NonNullable<FoggleRuntime['loadWidget']>,
  id: string,
): Promise<ComponentType<Record<string, unknown>>> {
  let perLoader = loadCache.get(loader)
  if (!perLoader) {
    perLoader = new Map()
    loadCache.set(loader, perLoader)
  }
  const existing = perLoader.get(id)
  if (existing) return existing
  const promise = loader(id).catch((error: unknown) => {
    perLoader!.delete(id)
    throw error
  })
  perLoader.set(id, promise)
  return promise
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now()
}

/** Sentinel in the loaded-widget ref for a component supplied by the caller. */
const PROVIDED_COMPONENT = '\0provided'

/** Coarse environment read at event time. Query strings are stripped later. */
function currentEnvironment(): EnvironmentInput {
  if (typeof navigator === 'undefined') return {}
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } }
  const env: EnvironmentInput = {
    userAgent: nav.userAgent,
    platform: nav.userAgentData?.platform ?? nav.platform,
    language: nav.language,
  }
  if (typeof window !== 'undefined') {
    env.viewport = { width: window.innerWidth, height: window.innerHeight }
    env.url = window.location.href
  }
  return env
}

function shouldIgnoreKeydown(event: Event): boolean {
  const key = (event as KeyboardEvent).key
  if (key !== 'Enter' && key !== ' ') return true
  const target = event.target
  return typeof Element !== 'undefined' && target instanceof Element && isNativeActivation(target)
}

function buildInteractionMeta(
  options: FoggleRuntime['autoTrack'],
  current: FoggleRuntime,
  id: string,
  target: EventTarget | null,
  componentName: string | undefined,
): Record<string, unknown> {
  const envMeta = options.env ? describeEnvironment(currentEnvironment()) : {}
  if (!options.detail) return envMeta
  const widget = current.config.widgets.find((w) => w.id === id)
  const widgetMeta = describeWidget(widget ?? { id }, componentName)
  const targetMeta =
    typeof Element !== 'undefined' && target instanceof Element
      ? describeInteraction(target, options.actions)
      : {}
  return { ...envMeta, ...widgetMeta, ...targetMeta }
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return typeof error === 'string' ? error : 'unknown error'
}

function useWidgetComponent(
  runtime: FoggleRuntime,
  widget: WidgetConfig | undefined,
  triggered: boolean,
  provided: ComponentType<Record<string, unknown>> | undefined,
): {
  Component: ComponentType<Record<string, unknown>> | null
  status: LoadStatus
} {
  const [status, setStatus] = useState<LoadStatus>(provided ? 'ready' : 'idle')
  const [loaded, setLoaded] = useState<ComponentType<Record<string, unknown>> | null>(
    () => provided ?? null,
  )
  const { loadWidget, recordLoad, recordError } = runtime
  // Record callbacks stay in refs: their identity changes with each resolved
  // profile and must not re-run a load or emit duplicate load/error events.
  const recordLoadRef = useRef(recordLoad)
  const recordErrorRef = useRef(recordError)
  recordLoadRef.current = recordLoad
  recordErrorRef.current = recordError
  // Which widget's component is already provided or loaded. `loadWidget`
  // identity is an effect input so a new loader (for example after a failed
  // remote is re-enabled) retries an errored load in place. This ref keeps
  // that retry from refetching a widget that is already ready.
  const loadedFor = useRef<string | null>(provided ? PROVIDED_COMPONENT : null)

  useEffect(() => {
    if (provided) {
      loadedFor.current = PROVIDED_COMPONENT
      setLoaded(() => provided)
      setStatus('ready')
      return
    }
    if (!widget?.remote || !loadWidget) {
      setStatus('unavailable')
      return
    }
    if (!triggered || loadedFor.current === widget.id) return

    let alive = true
    setStatus('loading')
    const startedAt = nowMs()
    loadOnce(loadWidget, widget.id)
      .then((component) => {
        const loadMs = Math.max(0, Math.round(nowMs() - startedAt))
        if (!alive) return
        loadedFor.current = widget.id
        setLoaded(() => component)
        setStatus('ready')
        recordLoadRef.current(widget.id, { status: 'ok', loadMs })
      })
      .catch((error: unknown) => {
        const loadMs = Math.max(0, Math.round(nowMs() - startedAt))
        if (!alive) return
        setStatus('error')
        recordLoadRef.current(widget.id, {
          status: 'error',
          loadMs,
          error: errorMessage(error),
        })
        recordErrorRef.current(widget.id, error)
      })
    return () => {
      alive = false
    }
  }, [provided, widget?.id, widget?.remote, triggered, loadWidget])

  return { Component: loaded, status }
}

function SlotItem(props: SlotItemProps): ReactNode {
  const {
    runtime,
    id,
    component,
    props: componentProps,
    children,
    fallback,
    when,
    className,
  } = props

  const widget = runtime.config.widgets.find((w) => w.id === id)
  const slot = widget?.slot
  const ids = slot ? runtime.profile.order[slot] ?? [] : []
  const position = ids.indexOf(id)
  const allowed = position >= 0 && (!when || when(runtime.profile))
  const loadMode = runtime.profile.load[id] ?? widget?.loadMode ?? 'visible'

  const provided = useMemo<ComponentType<Record<string, unknown>> | undefined>(() => {
    if (component) return component
    if (children === undefined) return undefined
    return function FoggleSlotChildren() {
      return <>{children}</>
    }
  }, [component, children])

  const ref = useRef<HTMLDivElement>(null)
  const [intent, setIntent] = useState(false)
  const [idle, setIdle] = useState(false)
  const inView = useInView(ref, allowed)
  const liveInView = useLiveInView(ref, allowed && runtime.autoTrack.dwell)
  const runtimeRef = useRef(runtime)
  runtimeRef.current = runtime

  useEffect(() => {
    if (loadMode !== 'idle' || typeof window === 'undefined') return
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void) => number })
      .requestIdleCallback
    if (typeof ric === 'function') {
      const handle = ric(() => setIdle(true))
      return () => {
        ;(window as Window & { cancelIdleCallback?: (h: number) => void }).cancelIdleCallback?.(
          handle,
        )
      }
    }
    const timer = setTimeout(() => setIdle(true), 1)
    return () => clearTimeout(timer)
  }, [loadMode])

  const triggered =
    loadMode === 'eager' ||
    (loadMode === 'visible' && inView) ||
    (loadMode === 'intent' && intent) ||
    (loadMode === 'idle' && idle)

  const { Component, status } = useWidgetComponent(runtime, widget, triggered, provided)

  useDwell(allowed && inView && status === 'ready', 1000, () => {
    runtime.recordImpression(id, position)
  })

  const dwellActive = allowed && liveInView && status === 'ready'
  useContinuousDwell(runtime.autoTrack.dwell, dwellActive, (elapsedMs) => {
    runtimeRef.current.recordSignal(id, 'dwell', elapsedMs)
  })

  const autoTrack = runtime.autoTrack
  // Native listeners are attached once per event set. Volatile values (the
  // runtime, the resolved position, the loaded component) are read through
  // refs so a profile re-resolution does not resubscribe or drop events.
  const autoTrackRef = useRef(autoTrack)
  autoTrackRef.current = autoTrack
  const positionRef = useRef(position)
  positionRef.current = position
  const componentNameRef = useRef<string | undefined>(undefined)
  componentNameRef.current = Component?.displayName ?? Component?.name ?? undefined
  const eventTypes = autoTrack.events.join(',')

  useEffect(() => {
    const node = ref.current
    if (!node || !allowed || eventTypes === '') return
    const cleanups = eventTypes.split(',').map((type) => {
      const listener = (event: Event) => {
        const options = autoTrackRef.current
        const current = runtimeRef.current
        const target = event.target
        if (type === 'keydown' && shouldIgnoreKeydown(event)) return
        const meta = buildInteractionMeta(options, current, id, target, componentNameRef.current)
        // Keyboard activations carry the key so the provider can rank on Enter
        // and leave Space as a recorded interaction that does not move rank.
        const keyedMeta =
          type === 'keydown' ? { ...meta, key: (event as KeyboardEvent).key } : meta
        const payload = Object.keys(keyedMeta).length > 0 ? keyedMeta : undefined
        if (isEngagementEvent(type)) {
          current.recordInteraction(id, type, positionRef.current, payload)
        } else {
          current.recordActivity(id, type, positionRef.current, payload)
        }
      }
      node.addEventListener(type, listener, {
        capture: true,
        passive: PASSIVE_EVENTS.has(type),
      })
      return () => node.removeEventListener(type, listener, { capture: true })
    })
    return () => {
      for (const off of cleanups) off()
    }
  }, [allowed, eventTypes, id])

  if (!allowed) return null

  return (
    <div
      ref={ref}
      className={className}
      data-foggle-widget={id}
      data-foggle-position={position}
      data-foggle-load={loadMode}
      data-foggle-status={status}
      onPointerEnter={() => setIntent(true)}
      onFocusCapture={() => setIntent(true)}
    >
      {status === 'ready' && Component ? (
        <Component {...(componentProps ?? {})} />
      ) : (
        fallback ?? null
      )}
    </div>
  )
}

function PlainSlot(props: FoggleSlotProps): ReactNode {
  const { component: Component, props: componentProps, children } = props
  if (Component) return <Component {...(componentProps ?? {})} />
  return <>{children ?? null}</>
}

function SlotGroup(
  props: FoggleSlotProps & { runtime: FoggleRuntime | null; name: string },
): ReactNode {
  const { runtime, name, components = {}, ...rest } = props

  if (!runtime) {
    return (
      <>
        {Object.entries(components).map(([id, Component]) => (
          <Component key={id} {...(rest.props ?? {})} />
        ))}
      </>
    )
  }

  const ids = runtime.profile.order[name] ?? []
  return (
    <>
      {ids.map((id) => {
        const Component = components[id]
        // A remote widget can be loaded by loadWidget without a local component.
        const remote = runtime.config.widgets.some((w) => w.id === id && w.remote)
        if (!Component && !remote) return null
        return <SlotItem key={id} {...rest} runtime={runtime} id={id} component={Component} />
      })}
    </>
  )
}

/**
 * The unit of policy. With a provider it resolves order and load mode, tracks
 * impressions, and loads federated code. Without a provider it renders the
 * component as-is, so slots can be adopted one at a time.
 */
export function FoggleSlot(props: FoggleSlotProps): ReactNode {
  const runtime = useFoggleRuntime()

  if (props.name) {
    return <SlotGroup {...props} name={props.name} runtime={runtime} />
  }
  if (!props.id) {
    throw new Error('foggle: <FoggleSlot> requires an id or a name')
  }
  if (!runtime) {
    return <PlainSlot {...props} />
  }
  return <SlotItem {...props} id={props.id} runtime={runtime} />
}
