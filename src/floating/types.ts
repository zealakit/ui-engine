import type { ElementSource, FocusScopeHandle, LayerHandle } from "../types/index.js";
import type {
  OffsetOptions,
  Placement,
  PositionReference,
  Strategy,
} from "../internal/position/types.js";
import type { FlipOptions, ShiftOptions } from "../internal/position/types.js";

/** Why a floating surface closed. Dismissals come from its layer; `"programmatic"` from `close()`. */
export type FloatingCloseReason =
  | "escape-key"
  | "outside-press"
  | "focus-outside"
  | "parent-dismissed"
  | "programmatic";

/** Options for `createFloating` (`00-E3`, FQ1–FQ7). */
export type FloatingOptions = {
  /** The element or caret rectangle the panel is placed against. */
  anchor: PositionReference;
  /** The panel itself. A getter is resolved lazily. */
  floating: ElementSource<HTMLElement>;
  /** Preferred placement. Defaults to `"bottom-start"`. */
  placement?: Placement;
  /** Gap and alignment offsets. Defaults to `4`. */
  offset?: OffsetOptions;
  /** Flip when the preferred placement overflows. Defaults to `true`. */
  flip?: FlipOptions;
  /** Shift to stay inside the boundary. Defaults to `true`. */
  shift?: ShiftOptions;
  /** CSS positioning strategy. Defaults to `"fixed"`. */
  strategy?: Strategy;
  /**
   * Where the panel is moved while open. `"auto"` (default) uses the innermost open modal
   * layer that contains the anchor, else `document.body`. An element is used as given; `null`
   * keeps the panel where it is.
   */
  portal?: Element | null | "auto";
  /** Extra elements that count as inside (for example the field). */
  inside?: ElementSource[];
  /**
   * Optional parent floating panel or layer. Closing or releasing the parent
   * dismisses this panel with `"parent-dismissed"`, and presses inside this
   * panel count as inside the parent (`F7`, `E12`).
   */
  parent?: FloatingHandle | LayerHandle | null;
  /** Contain Tab inside the panel while open. Defaults to `false`. */
  trapFocus?: boolean;
  /** Focus this element on close. `true` returns focus to the element focused before open. */
  restoreFocus?: boolean | ElementSource;
  /** Escape and outside-press policy, passed to the layer. */
  dismiss?: { escapeKey?: boolean | "ignore"; outsidePress?: boolean };
  /** Called once per change of open state. `reason` is set when the panel closes. */
  onOpenChange?: (open: boolean, reason?: FloatingCloseReason) => void;
};

/** Handle returned by `createFloating`. */
export type FloatingHandle = {
  /** Whether the panel is open (a closing panel counts as closed). */
  readonly isOpen: boolean;
  /** Open the panel. No-op when open or destroyed. */
  open(): void;
  /** Close the panel. Resolves after its exit animation, or at once when none runs. */
  close(): Promise<void>;
  /** Change options. Takes effect at the next positioning, or at once while open. */
  setOptions(patch: Partial<FloatingOptions>): void;
  /** Close without `onOpenChange`, then release every listener, layer and scope. */
  destroy(): void;
};

/** Internal state of one open panel. */
export type FloatingSession = {
  layer: LayerHandle | null;
  scope: FocusScopeHandle | null;
  stopUpdate: (() => void) | null;
  origin: { parent: Node; next: Node | null } | null;
  returnFocus: HTMLElement | null;
};
