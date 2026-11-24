---
"@zealakit/ui-engine": minor
---

Add `announce(message, options?)` and `clearAnnouncements(politeness?)`: one shared pair of
visually hidden live regions per page, created lazily, XSS-safe (`textContent` only), with a
7-second default auto-clear (D10) and no focus side effects.
