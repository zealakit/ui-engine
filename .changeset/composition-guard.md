---
"@zealakit/ui-engine": patch
---

`/keyboard`: `createCompositionGuard`, the one place that knows an input is composing.

```ts
const guard = createCompositionGuard(input, { onEnd: (text) => commit(text) });
input.addEventListener("keydown", (event) => {
  if (guard.composing || guard.justEnded(event) || isImeComposing(event)) return;
  handle(event);
});
```

`composing`, the marked `data`, `onStart`/`onUpdate`/`onEnd`, and the **just-ended window** (E30):
`compositionend` fires before the committing Enter's `keydown` in Safari, so the flag stays true for
the rest of that task and clears on the next one. `isImeComposing` is re-exported from `/keyboard` so
Escape, typeahead and the guard share one definition (`isComposing || keyCode === 229`, E31).

Element-scoped listeners only — no page-wide state, no timers left behind, and `destroy()` is
idempotent. Both `@zealakit/pattern-input-*` and `@zealakit/omniselect-*` now use it instead of
their own composition trackers.
