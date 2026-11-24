---
"@zealakit/ui-engine": minor
---

Add the `/position` subpath: synchronous `computePosition` (12 placements with RTL, offset, flip,
shift, padding, boundary, absolute/fixed strategies, virtual references, plain-data `rects`/`shift`)
and a per-instance `autoUpdate` that coalesces updates per frame and cleans up every listener and
observer. Verified against `@floating-ui/dom` on Chromium, Firefox, and WebKit.
