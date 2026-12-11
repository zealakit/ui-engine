# Protocol v1 (published contract)

`@zealakit/ui-engine` keeps every page-wide object on `globalThis` under `Symbol.for("@zealakit/ui-engine/v1/<name>")`. Two engine copies (duplicate installs, micro-frontends) therefore share one layer stack, one focus-scope stack, one scroll lock, one id sequence, one announcer, and one listener hub per document.

`PROTOCOL = 1` is part of the key. A `v2` engine can exist next to `v1` without seeing it. This file is the exact `v1` contract; `tests/protocol.test.ts` (`[§3.2]`) checks every state shape against it.

## Rules

1. **Additive only.** After `1.0.0` a field may only be added as *optional*. Changing a type,
   changing meaning, or removing a field requires `PROTOCOL = 2` and an engine major release.
2. **Validation on read.** Missing/wrong metadata or a rejected shape is replaced, never trusted.
   Metadata is a non-enumerable `Symbol.for("@zealakit/ui-engine/state-meta")` holding
   `{ protocol, version }`.
3. **While unpublished (D23)** shapes may still change, but every change updates this file and the
   shape test in the same commit.
4. **No DOM nodes before `document` exists.** `layers` and `focus-scopes` state exists on the server; region elements only appear once `document` is available (`announcer`). `createId` uses a local counter when `document` is undefined so SSR requests never mutate `globalThis`, seeds the `ids` state from that counter if `document` appears later in the same runtime, and validates `next` as a safe integer `< Number.MAX_SAFE_INTEGER`.
5. Collections keyed by page objects are `Set`, `Map`, or `WeakMap`; documents are `WeakMap` keys so
   detached documents are not retained (`listeners`, `modal-background`).
6. **Non-extensible safety.** `writeMeta` throws a `TypeError` if a state factory returns a non-extensible object so singletons never silently reset. Version-mismatch warning tracking guards against non-extensible foreign objects and non-configurable `state-warned` descriptors, falling back to a shared `WeakMap` on `globalThis` under `Symbol.for("@zealakit/ui-engine/state-warned-fallback")` (or a module-local `WeakMap` if `globalThis` is non-extensible).

## Trust model

Page-global state under `Symbol.for("@zealakit/ui-engine/v1/...")` is writable by any same-origin script. The validators protect the engine against missing or malformed shapes — including state written by another copy or a stale version — not against hostile code. The protocol therefore assumes same-origin code is trusted; do not run untrusted scripts on the same origin.

## `layers`

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `stack` | `LayerRecord[]` | yes | Registration order; last is topmost. |
| `subscribers` | `Set<(layers) => void>` | yes | `subscribeLayers` listeners. |
| `listeners` | `{ keydown, pointerdown }` | yes | Cleanups for the shared dismissal listeners (both may be `null`). |

`LayerRecord` fields: `id: string`, `handle: LayerHandle`, `options: NormalizedLayerOptions`, `released: boolean`.

## `focus-scopes`

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `stack` | `FocusScopeRecord[]` | yes | Active scopes, last is topmost. |
| `modality` | `"keyboard" \| "pointer" \| "virtual"` | yes | Current input modality (D7/D17). |
| `modalitySubscribers` | `Set<(modality) => void>` | yes | `subscribeModality` listeners. |
| `trackingRetainers` | `number` | yes | Reference count keeping modality listeners alive. |
| `tracking` | `{ keydown, pointerdown, focusin, resetTimer }` | yes | Tracking listener cleanups/timer (each may be `null`). |
| `hadInputInTask` | `boolean` | yes | D17: whether input happened in this task. |
| `listeners` | `{ keydown, focusin, focusout }` | yes | Shared focus/dismissal listeners (each may be `null`). |

## `scroll-lock`

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `count` | `number` | yes | Reference count; `0` means unlocked. |
| `saved` | `SavedScrollLockStyles \| null` | yes | Inline styles captured at the first lock; `null` when unlocked. |

`SavedScrollLockStyles` = `{ overflow: SavedProperty; paddingRight: SavedProperty }` where `SavedProperty` = `{ value: string; priority: string }`.

## `ids`

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `next` | `number` | yes | Next integer ≥ 1; ids are `zealakit-<prefix>-<n>`. |

## `announcer`

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `regions` | `{ polite: HTMLElement \| null; assertive: HTMLElement \| null }` | yes | Lazily created live regions. |
| `pending` | `{ polite: slot; assertive: slot }` | yes | Pending frame/clear ids per politeness. |

`slot` = `{ frame: number \| Timeout \| null; clear: Timeout \| null }`.

## `gestures`

One active page-wide gesture (drag, resize, block move), claimed by the innermost listener that crosses its movement threshold (§13).

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `owner` | `GestureRecord \| null` | yes | The current claimant, or `null` when the page is idle. |

`GestureRecord` = `{ id: string; kind: string; element: ElementSource; pointerId: number \| null; cancel: (reason: string) => void; mounted?: boolean }`. `mounted` is additive and optional: it is set once the element has resolved to a connected node, so E19 pruning never mistakes a not-yet-mounted element for a removed one.

Trust note: like every v1 state, this is writable by any same-origin script. The validator rejects a bad shape (a non-record owner, a missing `cancel`) and the state is recreated, but it cannot stop hostile code from taking the claim.

## `regions`

Focus regions and the F6 cycle (§14).

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `records` | `Map<string, RegionRecord>` | yes | Registered regions by id. |
| `lastFocused` | `WeakMap<Element, Element>` | yes | Region element → the element focused last inside it. |
| `detach` | `(() => void) \| null` | yes | Releases the shared `keydown`/`focusin` subscriptions; `null` when unused. |

`RegionRecord` = `{ id: string; element: ElementSource; parent: string | null; label: string | null; mounted?: boolean }`. `mounted` is additive and optional: it is set once the element has resolved to a connected node, so E21 pruning never drops a region that has not mounted yet.

`parent` never decides ownership (that is containment in `getOwningRegion`); it only orders the F6 cycle, visiting a registered child right after its parent instead of at its own document position. A cycle only includes regions whose element belongs to the cycled document; the shared listeners live on the document where the engine copy runs, so an iframe cycles its own regions.

Trust note: same as `gestures`. Any same-origin script can add, remove, or relabel a region; the validator only rejects a bad shape (a non-`Map` `records`, a malformed record) and recreates the state.

## `interaction-lock`

Page-wide cursor and text-selection lock held while a gesture runs (§13.7, X24). Reference-counted across every engine copy on the page, so nested drags restore the page exactly once.

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `count` | `number` | yes | Reference count; `0` means the page is unlocked. |
| `cursor` | `string \| null` | yes | The cursor value currently applied, or `null`. |
| `saved` | `SavedInteractionStyles \| null` | yes | Page values captured at the first acquire; `null` when unlocked. |
| `owners` | `Map<string, InteractionLockRequest>` | yes | Lock id → the request that lock currently wants. |

`SavedInteractionStyles` = `{ cursor: SavedProperty; userSelect: SavedProperty; webkitUserSelect: SavedProperty }` using the same `SavedProperty` type as `scroll-lock`. `InteractionLockRequest` = `{ cursor: string | null; userSelect: string | null; gestureId: string | null }`.

Trust note: same as `gestures`. The validator rejects a non-`Map` `owners`, a negative or non-finite `count`, and a malformed `saved`/request record, then recreates the state.

## `listeners`
The top level is a `WeakMap<Document, DocumentListeners>` (one hub per document). Each entry:

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `keydown` | `ListenerHub` | yes | Bubble listener for Escape. |
| `pointerdown` | `ListenerHub` | yes | Capture listener for outside press. |
| `focusin` | `ListenerHub` | optional (D8) | Capture listener; added in place for older copies. |
| `focusout` | `ListenerHub` | optional (D8) | Capture listener; added in place for older copies. |

`ListenerHub` = `{ subscriptions: Set<{ handler, passive }>; listener: ((event) => void) | null; passive: boolean }`. Listeners are attached when the first subscriber arrives and removed with the last one.

## `modal-background`
The top level is a `WeakMap<Document, ModalBackgroundState>` created lazily only when `document` exists:

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `entries` | `Element[][]` | yes | Stack of active modal root sets; the top entry defines the active non-inert boundary. |
| `hidden` | `Map<HTMLElement, SavedAttributes>` | yes | Top-level `document.body` siblings currently marked `inert` + `aria-hidden="true"` and their original `{ inert: string \| null; ariaHidden: string \| null }` values. |

Releasing an entry pops it from `entries` and re-applies the previous top entry, or restores all saved attributes and deletes the document entry when `entries` becomes empty.
