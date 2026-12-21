export { createActiveDescendant } from "./active-descendant.js";
export type { ActiveDescendantHandle, ActiveDescendantOptions } from "./active-descendant.js";
export { createRovingFocus } from "./roving-focus.js";
export { createCompositionGuard, isImeComposing } from "./composition-guard.js";
export type { CompositionGuard, CompositionGuardOptions } from "./composition-guard.js";
export { createTypeahead } from "./typeahead.js";
export { matchShortcut, parseShortcut } from "./shortcut.js";
export type { MatchShortcutOptions, ParsedShortcut } from "./shortcut.js";
export { createSeparatorKeys, handleSeparatorKey } from "./separator-keys.js";
export type { SeparatorKeysOptions, SeparatorOrientation } from "./separator-keys.js";
export type {
  RovingDirection,
  RovingFocusBase,
  RovingFocusHandle,
  RovingFocusIndexOptions,
  RovingFocusItemOptions,
  RovingFocusOptions,
  RovingOrientation,
} from "./roving-focus.js";
export type { Cleanup, ElementSource } from "../types/index.js";
export type {
  TypeaheadHandle,
  TypeaheadIndexOptions,
  TypeaheadItemOptions,
  TypeaheadOptions,
} from "./typeahead.js";
