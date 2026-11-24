---
"@zealakit/ui-engine": minor
---

Add the `/pointer` subpath with `isPrimaryPointer`, `isPointerInside`, `createLongPress`
(500 ms / 10 px defaults for touch and pen), and `onContextMenu`, which normalizes mouse,
keyboard, and touch context-menu requests and prevents the browser menu. Stateless utilities that
add per-element listeners and return a cleanup.
