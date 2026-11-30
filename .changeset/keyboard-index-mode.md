---
"@zealakit/ui-engine": patch
---

`/keyboard`: index mode for virtualized collections.

`createRovingFocus` accepts `count` + `getItemAt` (+ optional `ensureRendered`), and
`createTypeahead` accepts `count` + `getTextAt`. Both are additive discriminated unions: existing
element-mode calls behave exactly as before, and mixing `items` with `count` does not compile.

Movement and typeahead work on logical indexes: an item is rendered before it is focused, a newer
move cancels a pending focus (E27), a shrunken collection clamps the active index (E28), and a
typeahead key examines at most `count` items with a first-character fast path, so a 100,000-item
list stays under 2 ms per key (E29, NP11). The container keeps `tabindex="0"` while the active item
is unrendered, so Tab can re-enter the list.

Also documents the `/internal` peer policy (X23): `/internal` changes only in a minor engine release,
and a package that imports it declares `~<minor>` (during the beta, exactly `1.0.0-beta.1`).
