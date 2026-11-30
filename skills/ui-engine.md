# `@zealakit/ui-engine`

Shared headless interaction kernel and DOM primitives used by Zealakit UI libraries (`treeview`, `quill`, `datagrid`, `chrono`, `disclosure`, `notice`, `omniselect`, `overlay`, `pattern-input`).

## Public Entrypoints

- `@zealakit/ui-engine` — root utilities (`createLayer`, `announce`, focus management, dismissal, scroll locking).
- `@zealakit/ui-engine/keyboard` — keyboard intent dispatch, roving tabindex, and typeahead helpers.
- `@zealakit/ui-engine/drag` — pointer drag sessions, threshold detection, auto-scroll, and drop-zone geometry.
- `@zealakit/ui-engine/clipboard` — structured clipboard and `DataTransfer` readers/writers.
- `@zealakit/ui-engine/pointer` — pointer press/hover/outside-press utilities.
- `@zealakit/ui-engine/position` — pure anchor/viewport geometry calculation.
- `@zealakit/ui-engine/floating` — DOM floating element positioning anchored to elements or virtual rects.
- `@zealakit/ui-engine/presence` — exit-animation presence controller (`waitForExit`).

## Stability & Rules

- **`/internal` boundary (`X23`):** `@zealakit/ui-engine/internal` is reserved for sibling Zealakit packages that pin exact engine versions when needed; never re-export `/internal` types in public `.d.ts` files (`NQ12`).
- **Safe DOM (`NS3`/`P7`):** Never assign `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `style.cssText`; construct elements with `document.createElement`, `textContent`, `setAttribute`, and typed `style` properties.
- **Peer Discipline:** Adapter packages consuming `@zealakit/ui-engine` during local workspace development keep `"@zealakit/ui-engine": "link:../../../ui-engine"` in `devDependencies` until registry publish (`D18`/`D23`).
