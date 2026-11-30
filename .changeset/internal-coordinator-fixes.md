---
"@zealakit/ui-engine": patch
---

Internal coordinator fixes (`@zealakit/ui-engine/internal`, no SemVer promise):
a gesture claim made before its element mounts stays the owner until it mounts, is released, or
is cancelled; F6 cycles only regions of the focused document; a region declared with a `parent`
is visited right after it; and `RegionHandle.update()` now re-resolves the element, drops a
connected-then-removed region, and keeps an unmounted one.
