---
"@zealakit/ui-engine": patch
---

Engine gaps 1 (00-E1): the rules the package drags will rely on, plus two positioning fixes.

- **E22** Region ownership, F6 order and `focusin` memory follow the composed tree, so a region
  inside a shadow root (quill or a grid in a custom element) owns its keys and cycles where a reader
  expects. `getOwningRegion` is now O(depth) through a `WeakMap` element index; the regions benchmark
  measures 0.025 ms p95 for lookups and 0.013 ms for `focusin` with 500 regions.
- **E23–E26** documented and proven with a test-only reference session: capture only after a
  successful claim, threshold detection on the gesture element, `data-zealakit-gesture-handle`
  priority, and `native-drag` cancellation.
- **§13.7** `acquireInteractionLock` in `@zealakit/ui-engine/internal`: a reference-counted,
  CSSOM-only cursor and `user-select` lock, released automatically when its gesture is cancelled or
  pruned, so nested drags from two packages restore the page exactly once.
- Roving focus now uses the shared IME check, so Safari's `keyCode === 229` arrows no longer move
  the active item.
- `/position`: `autoUpdate` follows a virtual reference whose context element lives in a
  same-origin iframe, and treats a `window`-targeted scroll as a page scroll (floating-ui parity).
  Coordinates inside a `transform: scale()` ancestor are converted into the offset parent's
  untransformed space, matching `@floating-ui/dom` (AUD-POS-3).
