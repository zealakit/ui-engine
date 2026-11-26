/** Built-in timing presets. */
export type AnimationTimingFunction = "ease-in-out" | "linear";

/** Presets plus any valid CSS timing function (for example `cubic-bezier(...)`). */
export type AnimationEasing =
  | AnimationTimingFunction
  | "ease"
  | "ease-in"
  | "ease-out"
  | (string & {});

/**
 * The timing part of a component's animation option (E37). Every field is optional; each
 * component documents its own defaults and may add fields of its own.
 */
export type AnimationTiming = {
  /** Whether the animation runs. The default is the component's. */
  enabled?: boolean;
  /** Milliseconds. The default is the component's. */
  duration?: number;
  /** Milliseconds. The default is the component's. */
  delay?: number;
  /** CSS timing function. The default is the component's. */
  easing?: AnimationEasing;
};

/** `AnimationTiming` after a component has applied its defaults (E37). */
export type ResolvedAnimationTiming = {
  enabled: boolean;
  duration: number;
  delay: number;
  easing: AnimationEasing;
};
