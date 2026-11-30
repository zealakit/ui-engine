---
"@zealakit/ui-engine": minor
---

Add the `/floating` subpath: `createFloating` places a panel beside an anchor, moves it to the
innermost open modal layer (or `document.body`), dismisses it with Escape and outside press, and
closes it after its exit animation. The engine's `/position`, `/presence`, `/layer` and `/focus`
implementations now live under `src/internal/` and are re-exported unchanged from their subpaths.
