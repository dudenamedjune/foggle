"use client";

export { FoggleProvider } from './provider.js'
export type { FoggleProviderProps } from './provider.js'
export { resolveAutoTrack } from './autoTrack.js'
export type { AutoTrackOptions, ResolvedAutoTrack } from './autoTrack.js'
export { FoggleSlot } from './slot.js'
export type { FoggleSlotProps } from './slot.js'
export { useFoggleWidget } from './useFoggleWidget.js'
export type { FoggleWidgetState } from './useFoggleWidget.js'
export { useFoggleRuntime } from './context.js'
export type { FoggleRuntime } from './context.js'
export { useContinuousDwell, useDwell, useInView, useLiveInView } from './hooks.js'
export { observeVitals } from './vitals.js'

export type {
  FoggleConfig,
  FoggleEvent,
  FoggleSink,
  FoggleStatsSync,
  FoggleStorage,
  LoadMode,
  LocationSource,
  Profile,
  StatsMap,
  VitalName,
  VitalRating,
  VitalSnapshot,
  WidgetConfig,
  WidgetScorer,
  WidgetStats,
  ScoreContext,
  SignalRule,
  CadenceConfig,
} from '@foggle/core'
