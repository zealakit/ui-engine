/** Pointer kinds the utilities understand (keyboard is context-menu only). */
export type PointerKind = "mouse" | "touch" | "pen";

/**
 * Options for {@link createLongPress}.
 */
export type LongPressOptions = {
  /** Called once when the pointer has been held long enough. */
  onLongPress: (event: PointerEvent) => void;
  /** Hold duration in milliseconds. Defaults to `500` (matches datagrid). */
  delay?: number;
  /** Movement tolerated before the press is cancelled. Defaults to `10` px. */
  moveTolerance?: number;
  /**
   * Pointer kinds that can start a long press. Defaults to touch and pen; add
   * `"mouse"` only for mouse-specific interactions.
   */
  pointerTypes?: readonly PointerKind[];
};

/** How a context menu was requested. */
export type ContextMenuPointerType = PointerKind | "keyboard";

/**
 * Normalized context-menu request.
 */
export type ContextMenuEvent = {
  /** Viewport coordinate where the menu should open. */
  clientX: number;
  /** Viewport coordinate where the menu should open. */
  clientY: number;
  /** Where the request came from. */
  pointerType: ContextMenuPointerType;
  /** The DOM event that caused it, for advanced callers. */
  originalEvent: Event;
};

/** Receives a normalized context-menu request. */
export type ContextMenuHandler = (event: ContextMenuEvent) => void;
