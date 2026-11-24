---
"@zealakit/ui-engine": patch
---

Add focus regions to `@zealakit/ui-engine/internal`: `createRegion`/`getOwningRegion`, a
document-order F6 / Shift+F6 cycle that wraps, `lastFocused` restoration, and a cycle limited to
the top modal while one is open. One shared `keydown` and `focusin` subscription, attached with
the first region and detached with the last. The single deliberate `preventDefault` in the engine
(D2 exception) is documented with §14.6.
