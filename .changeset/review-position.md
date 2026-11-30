---
"@zealakit/ui-engine": patch
---

Fix a scroll-lock count leak when locking throws, and scope `autoUpdate` scroll handling to one
window capture listener that ignores unrelated scrollers. `layoutShift` now uses fine-grained
IntersectionObserver thresholds and a reference-sized root margin.
