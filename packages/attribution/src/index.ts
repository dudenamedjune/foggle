export { analyze, DEFAULT_INFRA } from './analyze.js'
export type { AnalyzeOptions } from './analyze.js'
export { renderMarkdown } from './report.js'
export { createAgentPlan, renderAgentBrief } from './agent.js'
export type { AgentBriefOptions, AgentPlan } from './agent.js'
export { suggestWidgets } from './suggestions.js'
export type {
  Suggestion,
  SuggestionKind,
  SuggestionOptions,
  SuggestionPriority,
} from './suggestions.js'
export { matchAny, matchModule } from './match.js'
export type {
  AttributionReport,
  EsbuildInput,
  EsbuildMetafile,
  EsbuildOutput,
  Verdict,
  WidgetMapping,
  WidgetReport,
} from './types.js'
