# Protokoll v1 (veröffentlichter Vertrag)

`@zealakit/ui-engine` hält jedes seitenweite Objekt auf `globalThis` unter `Symbol.for("@zealakit/ui-engine/v1/<name>")`. Zwei Engine-Kopien (Doppelinstallationen, Micro-Frontends) teilen sich daher einen Layer Stack, einen Focus-Scope-Stack, einen Scroll Lock, eine ID-Sequenz, einen Announcer und einen Listener-Hub pro Dokument.

`PROTOCOL = 1` ist Teil des Schlüssels. Eine `v2`-Engine kann neben `v1` existieren, ohne sie zu sehen. Diese Datei ist der exakte `v1`-Vertrag; `tests/protocol.test.ts` (`[§3.2]`) prüft jede Zustandsform dagegen.

## Regeln

1. **Nur additiv.** Nach `1.0.0` darf ein Feld nur als *optional* hinzugefügt werden. Das Ändern eines Typs,
   Ändern der Bedeutung oder Entfernen eines Feldes erfordert `PROTOCOL = 2` und ein Engine-Major-Release.
2. **Validierung beim Lesen.** Fehlende/falsche Metadaten oder eine abgelehnte Form werden ersetzt, niemals vertraut.
   Metadaten sind ein nicht-aufzählbares `Symbol.for("@zealakit/ui-engine/state-meta")` mit
   `{ protocol, version }`.
3. **Solange unveröffentlicht (D23)** dürfen sich Formen noch ändern, aber jede Änderung aktualisiert diese Datei und den
   Form-Test im selben Commit.
4. **Keine DOM-Knoten vor der Existenz von `document`.** Die Zustände `layers` und `focus-scopes` existieren auf dem Server; Region-Elemente erscheinen erst, sobald `document` verfügbar ist (`announcer`). `createId` verwendet bei `document === undefined` einen lokalen Zähler, damit SSR-Anfragen `globalThis` nicht mutieren, initialisiert den `ids`-Zustand aus diesem Zähler, falls `document` später in derselben Runtime erscheint, und validiert `next` als sichere Ganzzahl `< Number.MAX_SAFE_INTEGER`.
5. Collections, die nach Seitenobjekten geschlüsselt sind, sind `Set`, `Map` oder `WeakMap`; Dokumente sind `WeakMap`-Schlüssel, sodass
   getrennte Dokumente nicht festgehalten werden (`listeners`, `modal-background`).
6. **Sicherheit bei Nicht-Erweiterbarkeit.** `writeMeta` wirft einen `TypeError`, wenn eine Zustands-Factory ein nicht-erweiterbares Objekt zurückgibt, damit Singletons nicht still zurückgesetzt werden. Die Verfolgung von Versionskonflikt-Warnungen schützt gegen nicht-erweiterbare Fremdobjekte sowie nicht-konfigurierbare `state-warned`-Deskriptoren und fällt auf eine geteilte `WeakMap` auf `globalThis` unter `Symbol.for("@zealakit/ui-engine/state-warned-fallback")` zurück (oder eine modullokale `WeakMap`, falls `globalThis` nicht erweiterbar ist).

## Vertrauensmodell

Seitenweiter Zustand unter `Symbol.for("@zealakit/ui-engine/v1/...")` ist durch jedes Same-Origin-Skript beschreibbar. Die Validatoren schützen die Engine vor fehlenden oder fehlerhaften Formen — einschließlich Zustand, der von einer anderen Kopie oder einer veralteten Version geschrieben wurde — nicht vor feindseligem Code. Das Protokoll geht daher davon aus, dass Same-Origin-Code vertrauenswürdig ist; führen Sie keine nicht vertrauenswürdigen Skripte auf derselben Origin aus.

## `layers`

| Feld | Typ | Erforderlich | Bedeutung |
| --- | --- | --- | --- |
| `stack` | `LayerRecord[]` | ja | Registrierungsreihenfolge; letztes Element liegt oben. |
| `subscribers` | `Set<(layers) => void>` | ja | `subscribeLayers`-Listener. |
| `listeners` | `{ keydown, pointerdown }` | ja | Cleanups für die gemeinsamen Dismissal-Listener (beide können `null` sein). |

`LayerRecord`-Felder: `id: string`, `handle: LayerHandle`, `options: NormalizedLayerOptions`, `released: boolean`.

## `focus-scopes`

| Feld | Typ | Erforderlich | Bedeutung |
| --- | --- | --- | --- |
| `stack` | `FocusScopeRecord[]` | ja | Aktive Scopes, letzter liegt oben. |
| `modality` | `"keyboard" \| "pointer" \| "virtual"` | ja | Aktuelle Eingabemodalität (D7/D17). |
| `modalitySubscribers` | `Set<(modality) => void>` | ja | `subscribeModality`-Listener. |
| `trackingRetainers` | `number` | ja | Referenzzähler, der Modalitäts-Listener aktiv hält. |
| `tracking` | `{ keydown, pointerdown, focusin, resetTimer }` | ja | Cleanups/Timer für Tracking-Listener (jeweils `null` möglich). |
| `hadInputInTask` | `boolean` | ja | D17: ob in diesem Task eine Eingabe stattfand. |
| `listeners` | `{ keydown, focusin, focusout }` | ja | Gemeinsame Fokus-/Dismissal-Listener (jeweils `null` möglich). |

## `scroll-lock`

| Feld | Typ | Erforderlich | Bedeutung |
| --- | --- | --- | --- |
| `count` | `number` | ja | Referenzzähler; `0` bedeutet entsperrt. |
| `saved` | `SavedScrollLockStyles \| null` | ja | Inline-Styles, die beim ersten Lock erfasst wurden; `null` wenn entsperrt. |

`SavedScrollLockStyles` = `{ overflow: SavedProperty; paddingRight: SavedProperty }` wobei `SavedProperty` = `{ value: string; priority: string }`.

## `ids`

| Feld | Typ | Erforderlich | Bedeutung |
| --- | --- | --- | --- |
| `next` | `number` | ja | Nächste Ganzzahl ≥ 1; IDs sind `zealakit-<prefix>-<n>`. |

## `announcer`

| Feld | Typ | Erforderlich | Bedeutung |
| --- | --- | --- | --- |
| `regions` | `{ polite: HTMLElement \| null; assertive: HTMLElement \| null }` | ja | Lazy erzeugte Live-Regionen. |
| `pending` | `{ polite: slot; assertive: slot }` | ja | Ausstehende Frame-/Clear-IDs pro Politeness. |

`slot` = `{ frame: number \| Timeout \| null; clear: Timeout \| null }`.

## `gestures`

Eine aktive seitenweite Geste (Drag, Resize, Block-Verschiebung), beansprucht durch den innersten Listener, der seinen Bewegungsschwellenwert überschreitet (§13).

| Feld | Typ | Erforderlich | Bedeutung |
| --- | --- | --- | --- |
| `owner` | `GestureRecord \| null` | ja | Der aktuelle Inhaber, oder `null` im Leerlauf der Seite. |

`GestureRecord` = `{ id: string; kind: string; element: ElementSource; pointerId: number \| null; cancel: (reason: string) => void; mounted?: boolean }`. `mounted` ist additiv und optional: es wird gesetzt, sobald das Element zu einem verbundenen Knoten aufgelöst wurde, sodass die E19-Bereinigung niemals ein noch nicht gemountetes Element mit einem entfernten verwechselt.

Vertrauenshinweis: wie jeder v1-Zustand ist dies durch jedes Same-Origin-Skript beschreibbar. Der Validator lehnt eine fehlerhafte Form ab (ein Nicht-Record-Owner, ein fehlendes `cancel`) und der Zustand wird neu erstellt, aber er kann feindseligen Code nicht daran hindern, den Claim zu übernehmen.

## `regions`

Fokusregionen und der F6-Zyklus (§14).

| Feld | Typ | Erforderlich | Bedeutung |
| --- | --- | --- | --- |
| `records` | `Map<string, RegionRecord>` | ja | Registrierte Regionen nach ID. |
| `lastFocused` | `WeakMap<Element, Element>` | ja | Region-Element → das zuletzt darin fokussierte Element. |
| `detach` | `(() => void) \| null` | ja | Gibt die gemeinsamen `keydown`/`focusin`-Abonnements frei; `null` wenn ungenutzt. |

`RegionRecord` = `{ id: string; element: ElementSource; parent: string | null; label: string | null; mounted?: boolean }`. `mounted` ist additiv und optional: es wird gesetzt, sobald das Element zu einem verbundenen Knoten aufgelöst wurde, sodass die E21-Bereinigung niemals eine noch nicht gemountete Region entfernt.

`parent` entscheidet niemals über die Zugehörigkeit (das leistet Containment in `getOwningRegion`); es ordnet nur den F6-Zyklus, indem ein registriertes Kind direkt nach seinem Elternteil statt an seiner eigenen Dokumentposition besucht wird. Ein Zyklus enthält nur Regionen, deren Element zum durchlaufenen Dokument gehört; die gemeinsamen Listener liegen auf dem Dokument, auf dem die Engine-Kopie läuft, sodass ein Iframe seine eigenen Regionen durchläuft.

Vertrauenshinweis: wie bei `gestures`. Jedes Same-Origin-Skript kann eine Region hinzufügen, entfernen oder umbenennen; der Validator lehnt nur eine fehlerhafte Form ab (ein Nicht-`Map` `records`, ein fehlerhafter Datensatz) und erstellt den Zustand neu.

## `interaction-lock`

Seitenweite Cursor- und Textauswahlsperre während einer laufenden Geste (§13.7, X24). Referenzzählend über jede Engine-Kopie auf der Seite hinweg, sodass verschachtelte Drags die Seite genau einmal wiederherstellen.

| Feld | Typ | Erforderlich | Bedeutung |
| --- | --- | --- | --- |
| `count` | `number` | ja | Referenzzähler; `0` bedeutet, die Seite ist entsperrt. |
| `cursor` | `string \| null` | ja | Der aktuell angewendete Cursor-Wert, oder `null`. |
| `saved` | `SavedInteractionStyles \| null` | ja | Seitenwerte, die beim ersten Acquire erfasst wurden; `null` wenn entsperrt. |
| `owners` | `Map<string, InteractionLockRequest>` | ja | Lock-ID → die aktuell von diesem Lock gewünschte Anforderung. |

`SavedInteractionStyles` = `{ cursor: SavedProperty; userSelect: SavedProperty; webkitUserSelect: SavedProperty }` unter Verwendung desselben `SavedProperty`-Typs wie `scroll-lock`. `InteractionLockRequest` = `{ cursor: string | null; userSelect: string | null; gestureId: string | null }`.

Vertrauenshinweis: wie bei `gestures`. Der Validator lehnt ein Nicht-`Map` `owners`, ein negatives oder nicht-endliches `count` und einen fehlerhaften `saved`/Request-Datensatz ab und erstellt dann den Zustand neu.

## `listeners`
Die oberste Ebene ist eine `WeakMap<Document, DocumentListeners>` (ein Hub pro Dokument). Jeder Eintrag:

| Feld | Typ | Erforderlich | Bedeutung |
| --- | --- | --- | --- |
| `keydown` | `ListenerHub` | ja | Bubble-Listener für Escape. |
| `pointerdown` | `ListenerHub` | ja | Capture-Listener für Outside-Press. |
| `focusin` | `ListenerHub` | optional (D8) | Capture-Listener; für ältere Kopien nachträglich hinzugefügt. |
| `focusout` | `ListenerHub` | optional (D8) | Capture-Listener; für ältere Kopien nachträglich hinzugefügt. |

`ListenerHub` = `{ subscriptions: Set<{ handler, passive }>; listener: ((event) => void) | null; passive: boolean }`. Listener werden beim Eintreffen des ersten Abonnenten angehängt und mit dem letzten entfernt.

## `modal-background`
Die oberste Ebene ist eine `WeakMap<Document, ModalBackgroundState>`, die lazy nur dann erstellt wird, wenn `document` existiert:

| Feld | Typ | Erforderlich | Bedeutung |
| --- | --- | --- | --- |
| `entries` | `Element[][]` | ja | Stapel aktiver Modal-Wurzelmengen; der oberste Eintrag definiert die aktive nicht-inerte Grenze. |
| `hidden` | `Map<HTMLElement, SavedAttributes>` | ja | Oberste `document.body`-Geschwister, die aktuell mit `inert` + `aria-hidden="true"` markiert sind, sowie ihre ursprünglichen `{ inert: string \| null; ariaHidden: string \| null }`-Werte. |

Das Freigeben eines Eintrags entfernt ihn aus `entries` und wendet den vorherigen obersten Eintrag erneut an oder stellt alle gespeicherten Attribute wieder her und löscht den Dokument-Eintrag, wenn `entries` leer wird.
