---
"@zealakit/ui-engine": patch
---

`autoUpdate` follows a virtual reference's `contextElement` for scroll and resize, and listens to
`visualViewport` `scroll` in addition to `resize`, so a caret-anchored panel tracks a scrolled
editor and a pinch-zoomed or keyboard-resized viewport.
