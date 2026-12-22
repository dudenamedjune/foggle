import { COMPONENT_TAGS } from '../catalog.js'
import { defineElement } from './define.js'
import {
  A2uiAudioPlayer,
  A2uiButton,
  A2uiCard,
  A2uiCheckBox,
  A2uiChoicePicker,
  A2uiColumn,
  A2uiDateTimeInput,
  A2uiDivider,
  A2uiIcon,
  A2uiImage,
  A2uiList,
  A2uiModal,
  A2uiRow,
  A2uiSlider,
  A2uiTabs,
  A2uiText,
  A2uiTextField,
  A2uiVideo,
  FoggleCardShell,
} from './primitives.js'
import { FoggleA2uiSurface } from './surface.js'
import { FoggleOverviewCard, overviewCardTag } from './overviewCard.js'
import { FoggleWidgetRankCard, widgetRankCardTag } from './widgetRankCard.js'
import { FoggleSiBriefCard, siBriefCardTag } from './siBriefCard.js'
import { FoggleEntitlementCard, entitlementCardTag } from './entitlementCard.js'

const PRIMITIVE_CTORS = {
  Text: A2uiText,
  Image: A2uiImage,
  Icon: A2uiIcon,
  Video: A2uiVideo,
  AudioPlayer: A2uiAudioPlayer,
  Row: A2uiRow,
  Column: A2uiColumn,
  List: A2uiList,
  Card: A2uiCard,
  Tabs: A2uiTabs,
  Modal: A2uiModal,
  Divider: A2uiDivider,
  Button: A2uiButton,
  TextField: A2uiTextField,
  CheckBox: A2uiCheckBox,
  ChoicePicker: A2uiChoicePicker,
  Slider: A2uiSlider,
  DateTimeInput: A2uiDateTimeInput,
} as const

export function registerFoggleA2uiElements(): void {
  Object.entries(PRIMITIVE_CTORS).forEach(([name, ctor]) => {
    defineElement(COMPONENT_TAGS[name as keyof typeof COMPONENT_TAGS], ctor)
  })
  defineElement('foggle-a2ui-surface', FoggleA2uiSurface)
  defineElement('foggle-card-shell', FoggleCardShell)
  defineElement(overviewCardTag, FoggleOverviewCard)
  defineElement(widgetRankCardTag, FoggleWidgetRankCard)
  defineElement(siBriefCardTag, FoggleSiBriefCard)
  defineElement(entitlementCardTag, FoggleEntitlementCard)
}

export {
  FoggleA2uiSurface,
  FoggleCardShell,
  FoggleOverviewCard,
  FoggleWidgetRankCard,
  FoggleSiBriefCard,
  FoggleEntitlementCard,
}
