---
"@zealakit/ui-engine": patch
---

New `/presence` subpath (X14, built in beta rather than after 1.0).

```ts
import { createPresence, waitForExit } from "@zealakit/ui-engine/presence";
```

`waitForExit(element, { timeout?, subtree? })` resolves when the element's finite CSS/WAAPI
animations settle. No animation at all resolves in the same task with no timer (E32); animations
that never end (`iteration-count: infinite`) are ignored, so only the safety timeout ends the wait
(E33); an element removed mid-wait still resolves exactly once (E35). `createPresence(element, { onExitComplete, timeout?, subtree? })` wraps it with `exit()`, `cancel()` (no completion after a
cancel, E34) and `destroy()`. Default timeout 1000 ms. `prefers-reduced-motion` is the package's
decision; presence waits for whatever is actually running (E36).

Stateless and SSR-safe: no page-global state, no import-time DOM access, and the subpath imports
only its own files and `types/`.
