---
"@zealakit/ui-engine": patch
---

`autoUpdate` rebuilds its `IntersectionObserver` after each layout shift, using
`documentElement.clientWidth/clientHeight` for a margin that tracks the reference, so later
shifts without scroll/resize are observed. Zero-size references skip the observer.
