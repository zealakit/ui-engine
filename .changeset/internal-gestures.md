---
"@zealakit/ui-engine": patch
---

Add the internal `@zealakit/ui-engine/internal` entry (D36) with the page-wide gesture
coordinator: one active claim per page, idempotent release, `cancelActiveGesture`, and E10-style
pruning of a claim whose element disappeared. The entry is `@internal`, has no SemVer promise, and
is not part of the docs or the root barrel.
