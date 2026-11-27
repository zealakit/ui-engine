/** A pointer position or delta in 2D space. */
export type DragPoint = {
  /** Horizontal coordinate or delta in pixels. */
  x: number;
  /** Vertical coordinate or delta in pixels. */
  y: number;
};

/** Axis constraint for a drag session or auto-scroll. */
export type DragAxis = "x" | "y" | "both";

/** Drop zone within a target rectangle. */
export type DropZone = "before" | "after" | "inside";

/** Options for {@link getDropZone}. */
export type DropZoneOptions = {
  /** Primary axis of the drop target list or tree. Defaults to `"y"`. */
  axis?: "x" | "y";
  /** Whether the target can accept children inside it. Defaults to `false`. */
  inside?: boolean;
  /** Fraction of the target reserved for `"inside"` when `inside: true`. Defaults to `0.5`. */
  insideRatio?: number;
  /** Writing direction used to flip `"before"` / `"after"` on `"x"` axis. Defaults to `"ltr"`. */
  direction?: "ltr" | "rtl";
};

/** Options for {@link createAutoScroll}. */
export type AutoScrollOptions = {
  /** Scrollable container element or lazy getter. */
  container: HTMLElement | null | (() => HTMLElement | null);
  /** Axes that may auto-scroll. Defaults to `"both"`. */
  axis?: DragAxis;
  /** Edge activation distance in pixels. Defaults to `40`. */
  edgeSize?: number;
  /** Maximum pixels scrolled per frame. Defaults to `20`. */
  maxSpeed?: number;
};

/** Handle returned by {@link createAutoScroll}. */
export type AutoScrollHandle = {
  /** Measure `point` against `container` and apply one scroll step. Returns applied deltas. */
  update(point: DragPoint): DragPoint;
  /** Clear any internal scroll state. */
  stop(): void;
};

/** Context passed to `onPress` and `onStart` callbacks of {@link createDragSession}. */
export type DragStartContext = {
  /** Pointer coordinates in client space. */
  readonly point: DragPoint;
  /** Pointer device kind. */
  readonly pointerType: "mouse" | "touch" | "pen";
  /** Original `PointerEvent` that triggered the press or threshold crossing. */
  readonly event: PointerEvent;
  /** Target element of the initial `pointerdown`. */
  readonly target: EventTarget | null;
};

/** Context passed to `onMove` and `onEnd` callbacks of {@link createDragSession}. */
export type DragMoveContext = {
  /** Current pointer coordinates in client space. */
  readonly point: DragPoint;
  /** Pointer coordinates where the press began. */
  readonly startPoint: DragPoint;
  /** CSS-scale-corrected delta from `startPoint` in element coordinate pixels. */
  readonly delta: DragPoint;
  /** Pointer device kind. */
  readonly pointerType: "mouse" | "touch" | "pen";
};

/** Options for {@link createDragSession}. */
export type DragSessionOptions = {
  /** Axis constraint. Defaults to `"both"`. */
  axis?: DragAxis;
  /** Movement in pixels before mouse/pen press becomes a drag. Defaults to `4`. */
  threshold?: number;
  /** Delay in milliseconds before touch press becomes a drag. Defaults to `400`. */
  longPressDelay?: number;
  /** Touch movement in pixels that cancels a pending long press. Defaults to `8`. */
  touchSlop?: number;
  /** Accepted pointer types. Defaults to `["mouse", "touch", "pen"]`. */
  pointerTypes?: readonly ("mouse" | "touch" | "pen")[];
  /** Owner identifier matched against `data-zealakit-gesture-handle` (`E25`). */
  handleOwner?: string;
  /** Optional CSS selector restricting which targets inside `element` may start a drag. */
  handleSelector?: string;
  /** Optional cursor value applied via the interaction lock while dragging. */
  cursor?: string | null;
  /** Optional edge auto-scroll configuration driven by the session's single rAF loop. */
  autoScroll?: Omit<AutoScrollOptions, "container"> & {
    container?: HTMLElement | null | (() => HTMLElement | null);
  };
  /** Called on primary `pointerdown`. Return `false` to ignore the press. */
  onPress?: (ctx: DragStartContext) => boolean | void;
  /** Called when the drag starts (after claim). Return `false` to abort before capture. */
  onStart?: (ctx: DragStartContext) => boolean | void;
  /** Called at most once per animation frame with the latest move context. */
  onMove?: (ctx: DragMoveContext) => void;
  /** Called when the drag finishes on `pointerup`. */
  onEnd?: (ctx: DragMoveContext) => void;
  /** Called when the drag is cancelled (Escape, native drag, pointercancel, blur, unmount). */
  onCancel?: (reason: string) => void;
};

/** Handle returned by {@link createDragSession}. */
export type DragSessionHandle = {
  /** Whether a drag gesture is currently active. */
  readonly active: boolean;
  /** Cancel an active drag with `reason`. */
  cancel(reason?: string): void;
  /** Remove all listeners and abort any active drag. */
  destroy(): void;
};
