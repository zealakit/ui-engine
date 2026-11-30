---
"@zealakit/ui-engine": patch
---

`computePosition` with `strategy: "absolute"` was wrong on a page whose `body` is not positioned
(off by the body's margin, and by the page scroll counted twice) and inside a static table cell.
`/floating` now creates its exit promise before `onOpenChange(false)`, so `close()` called from
that callback waits for the exit.
