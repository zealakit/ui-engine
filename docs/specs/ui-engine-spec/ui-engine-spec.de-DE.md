# @zealakit/ui-engine — Technische Spezifikation

Nov 23, 2026 · @nqhed

## 1. Überblick

`@zealakit/ui-engine` ist Schicht 0 des Zealakit-Headless-Ökosystems: eine einzige Laufzeit pro Seite, die schwebende Ebenen, Fokus und Ansagen für alle Pakete koordiniert. Dieses Dokument ist das **Zieldesign** und beschreibt nicht den bestehenden Code. Der aus `overlay-core` kopierte Code ist nicht verifiziert; bei der Implementierung muss der Code an diese Spezifikation angepasst werden, nicht umgekehrt.

Designprinzipien:

1. **Kleiner und stabiler Kernel.** Der Kernel ist das Protokoll zwischen den Paketen. Jeder Kernel-Export ist eine langfristige Verpflichtung.
2. **Nur extrahieren, wenn 2 oder mehr Pakete dieselbe Semantik nutzen.** Keine Utilities „der Vollständigkeit halber“ hinzufügen. Keine generischen Funktionen im Stil von lodash.
3. **Zero-dependency, framework-agnostic, SSR-safe.** Keine `dependencies`; keine React-/Vue-/Svelte-Imports; beim Import weder `window` noch `document` berühren.
4. **Unabhängig von konsumierenden Paketen.** Die Engine importiert kein `@zealakit/*`-Paket und hat kein Konzept von „popover“, „select“ oder „grid“.
5. **Singleton pro Seite.** Mehrere Engine-Kopien und mehrere Frameworks auf derselben Seite teilen weiterhin einen gemeinsamen Zustand (Abschnitt 3).

Umfang 1.0:

| Komponente | Schicht | Enthalten in 1.0.0-beta.1 | Enthalten in 1.0.0 |
| --- | --- | --- | --- |
| Seitenweises Zustandsprotokoll | Kernel | Ja | Ja |
| Layer stack & dismissal | Kernel | Ja | Ja |
| Focus scope | Kernel | Ja | Ja |
| Scroll lock | Kernel | Ja | Ja |
| Id | Kernel | Ja | Ja |
| Announcer | Kernel | Nein | Ja |
| `/pointer`, `/keyboard`, /position | Utility | Nein | Ja |
| `/presence`, `/store` | Utility | Nein | Nach 1.0, je nach Bedarf |

## 2. Repo- & Paketstruktur

`zealakit` ist eine Org auf GitHub und npm. Jedes Paket ist ein eigenes Repo in der Org; `ui-engine` ist ebenfalls ein eigenes Repo. Kein Monorepo.

### 2.1. Repos in der Org

```
github.com/zealakit/
├── ui-engine      → npm: @zealakit/ui-engine
├── overlay        → npm: @zealakit/overlay-core, -react, -vue, -svelte, -vanilla
├── omniselect     → npm: @zealakit/omniselect-*
├── chrono         → npm: @zealakit/chrono-*
├── datagrid       → npm: @zealakit/datagrid-*
├── notice         → npm: @zealakit/notice-*
├── disclosure     → npm: @zealakit/disclosure-*
└── pattern-input  → npm: @zealakit/pattern-input-*
```

Paket-Repos enthalten keinen Code von ui-engine. Sie beziehen ui-engine über npm wie jede andere Bibliothek.

### 2.2. Wo ui-engine deklariert wird

| Ort | Deklarieren in | Warum |
| --- | --- | --- |
| Paket-Repo (overlay, omniselect...), das die Engine nutzt | `devDependencies` | Zum Bauen und Testen im Repo |
| Paket-Repo, dasselbe Paket | `peerDependencies` (`^1`) | Signalisiert der Nutzer-App, dass die Engine benötigt wird, ohne eine eigene Kopie mitzuinstallieren |
| App des Nutzers | `dependencies` | Installiert genau eine Engine-Kopie für die gesamte App; alle Zealakit-Pakete teilen diese Kopie |

Ein Paket, das die Engine nicht nutzt, deklariert nichts. Kein Paket darf die Engine in `dependencies` ablegen oder die Engine in sein `dist` bundeln.

**Peer-Bereich bei Nutzung von `/internal` (D36, X23):** Ein Paket, das nur öffentliche Entries nutzt, deklariert Peer `^1.0.0-beta.1`. Ein Paket, das `@zealakit/ui-engine/internal` importiert, deklariert Peer `~<minor>` — während der Beta-Phase **exakt** `1.0.0-beta.1` — da `/internal` nur in Minor-Releases geändert werden darf, niemals in Patch-Releases. So kann eine App nicht stillschweigend eine Minor-Version der Engine ziehen, die den Koordinator unter einem bereits veröffentlichten Paket ändert.

Beispiel `package.json` von `@zealakit/overlay-react`:

```json
{
  "peerDependencies": { "@zealakit/ui-engine": "^1.0.0", "react": "^18.0.0 || ^19.0.0" },
  "devDependencies": { "@zealakit/ui-engine": "^1.0.0" }
}
```

Nutzer-App:

```bash
npm install @zealakit/ui-engine @zealakit/overlay-react
```

Bei gleichzeitiger Entwicklung der Engine und eines Pakets verweist das Paket-Repo vorübergehend per `pnpm link` auf die lokale Engine und muss vor dem Release auf die npm-Version zurückgestellt werden.

### 2.3. Struktur des Repos ui-engine

```
ui-engine/
├── src/
│   ├── index.ts         # Root-Entry: Kernel (layer, focus, scroll-lock, id, announcer)
│   ├── internal/        # global-state, listener hub — nicht öffentlich exportiert
│   ├── layer/
│   ├── focus/
│   ├── scroll-lock/
│   ├── id/
│   ├── announcer/
│   ├── types/           # gemeinsame Typen: Cleanup, DismissReason, ...
│   ├── pointer/         # Subpath @zealakit/ui-engine/pointer
│   ├── keyboard/        # Subpath @zealakit/ui-engine/keyboard
│   └── position/        # Subpath @zealakit/ui-engine/position
├── tests/
├── package.json
├── tsconfig.json
├── README.md
└── LICENSE
```

`package.json` der Engine:

```json
{
  "name": "@zealakit/ui-engine",
  "type": "module",
  "sideEffects": false,
  "exports": {
    ".": { "types": "./dist/index.d.ts", "import": "./dist/index.js" },
    "./pointer": { "types": "./dist/pointer/index.d.ts", "import": "./dist/pointer/index.js" },
    "./keyboard": { "types": "./dist/keyboard/index.d.ts", "import": "./dist/keyboard/index.js" },
    "./position": { "types": "./dist/position/index.d.ts", "import": "./dist/position/index.js" },
    "./package.json": "./package.json"
  }
}
```

Regeln:

- Die Engine hat keine `dependencies`. CI schlägt fehl, wenn dieses Feld nicht leer ist.
- Nur was in `exports` steht, ist öffentliche API. Keine Deep-Imports wie `@zealakit/ui-engine/dist/layer/manager.js`.
- `internal/` erscheint niemals in `exports`. Einzige Ausnahme (D36): Der Subpath `./internal` verweist auf den schlanken Ordner `src/internal-api/`, exportiert ausschließlich die seitenweiten Koordinatoren (Drag-and-Drop, F6-Fokusregionen) auf Allowlist-Basis, markiert mit `@internal`, nicht im Root-Barrel und der öffentlichen Dokumentation enthalten, ohne SemVer-Garantie. Der Ordner `src/internal/` wird weiterhin niemals exportiert.
- Subpaths importieren einander nicht, außer `types/` und `internal/`.

## 3. Seitenweises Zustandsprotokoll

Jeder gemeinsam genutzte Zustand liegt auf `globalThis` unter einem versionierten `Symbol.for`-Schlüssel. Dadurch teilen sich zwei Engine-Kopien (Doppelinstallation oder in zwei Micro-Frontends gebundelt) denselben Layer Stack.

```ts
// internal/global-state.ts
const PROTOCOL = 1;

export function getGlobalState<T>(name: StateName, create: () => T): T {
  const key = Symbol.for(`@zealakit/ui-engine/v${PROTOCOL}/${name}`);
  const store = globalThis as Record<symbol, unknown>;
  return (store[key] ??= create()) as T;
}

type StateName =
  | "layers"
  | "focus-scopes"
  | "scroll-lock"
  | "ids"
  | "announcer"
  | "listeners"
  | "gestures"
  | "regions";
```

Regeln:

1. **Geschlossene Namensliste.** `StateName` ist eine feste Union. Das Hinzufügen eines neuen Namens ist in einer Minor-Version erlaubt; Umbenennen oder Entfernen eines Namens erfordert das Erhöhen von `PROTOCOL`.
2. **Die Zustandsstruktur ist Teil des Protokolls.** Eine ältere und eine neuere Engine-Kopie mit demselben `v1` lesen gegenseitig ihren Zustand. Nur das **Hinzufügen** optionaler Felder ist erlaubt; Typen nicht ändern, Bedeutung nicht ändern, Felder nicht entfernen.
3. **Das Erhöhen von `PROTOCOL` erfolgt nur mit einer Major-Version der Engine.** Dann existieren `v1` und `v2` nebeneinander und sehen sich nicht. Die Release Notes müssen dies klar benennen.
4. **Lazy und SSR-safe.** Zustand wird erst bei erster Nutzung erzeugt. Auf dem Server darf kein Request DOM-Zustand auf `globalThis` schreiben (layer, focus werden nur erstellt, wenn `document` existiert).
5. **Listener-Hub.** Der Kernel hängt genau einen `keydown`- und einen `pointerdown`-Listener (Capture) an `document` für die gesamte Seite an, gespeichert in `listeners`. Die Listener werden entfernt, wenn keine Ebene mehr registriert ist.
6. **Erkennung doppelter Kopien.** Der Zustand `layers` speichert die Engine-Version, die ihn erzeugt hat. Im Dev-Modus wird bei Erkennung zweier unterschiedlicher Versionen einmalig eine Warnung ausgegeben.

## 4. Kernel: Layer stack & dismissal

Jede schwebende Ebene auf der Seite (Popover, Menü, Dialog, bearbeitete Grid-Zelle, Editor-Toolbar) registriert sich in **einem einzigen** Stack. Nur der Stack entscheidet, welche Ebene Esc oder Klicks außerhalb erhält; Komponenten lauschen nicht selbst auf diese Events.

```ts
type DismissReason = "escape-key" | "outside-press" | "focus-outside" | "parent-dismissed";

type ElementSource = HTMLElement | null | (() => HTMLElement | null);

type LayerOptions = {
  element: ElementSource;            // Bereich, der zur Ebene gehört
  parent?: LayerHandle | null;       // logisches Elternteil (wenn Ebene aus dem Eltern-DOM portaliert wird)
  inside?: ElementSource[];          // weitere Bereiche, die als „innen“ gelten, z. B. Trigger-Button
  modal?: boolean;                   // Standard false; true = blockiert Klicks außerhalb nach unten (Hintergrund-Inert macht overlay)
  dismiss?: {
    escapeKey?: boolean | "ignore";             // Standard true
    outsidePress?: boolean | ((event: PointerEvent) => boolean); // Standard true
    focusOutside?: boolean;          // Standard false
  };
  onDismiss: (reason: DismissReason, event?: Event) => void;
};

type LayerHandle = {
  readonly id: string;
  readonly depth: number;            // 0 = unterste Ebene
  isTopmost(): boolean;
  update(options: Partial<LayerOptions>): void;
  release(): void;                   // aufrufen, wenn Ebene schließt oder unmountet
};

export function createLayer(options: LayerOptions): LayerHandle;
export function getTopLayer(): LayerHandle | null;
export function subscribeLayers(listener: (layers: readonly LayerHandle[]) => void): () => void;
```

Semantik:

1. **Reihenfolge.** Später registrierte Ebenen liegen oben. `parent` dient nur der Kenntnis von Eltern-Kind-Beziehung und „innerem“ Bereich, ändert nicht die Reihenfolge.
2. **Innerer Bereich einer Ebene** = `element` + `inside` + innere Bereiche aller Kind-Ebenen (einschließlich portalisierter Kind-Ebenen).
3. **Esc.** Nur die oberste Ebene erhält es. Hat diese Ebene `escapeKey: false`, wird das Event geschluckt und keine Ebene schließt (E1). Hat diese Ebene `escapeKey: "ignore"`, wird die Ebene übersprungen und Esc wandert weiter zur Ebene darunter (E15). Ignoriert bei `event.defaultPrevented` oder `event.isComposing` (IME-Eingabe).
4. **Klick außerhalb.** Läuft von der obersten Ebene nach unten. Jede Ebene, bei der der Druckpunkt außerhalb des inneren Bereichs liegt, erhält `outside-press`. Stoppt bei der ersten Ebene, die den Druckpunkt enthält, oder bei einer `modal`-Ebene. Ergebnis: Klick auf leeren Seitenbereich schließt die gesamte Menükette; Klick auf die Eltern-Ebene schließt nur die Kind-Ebene. Eine Ebene mit `outsidePress: false` wird übersprungen statt als Stopppunkt zu dienen, damit darunterliegende Ebenen weiterhin schließen können (E16).
5. **Die Entscheidung zum Schließen liegt bei der Komponente.** Die Engine ruft nur `onDismiss` auf. Die Komponente ändert selbst ihren Zustand und ruft `release()` auf. Schließt die Komponente nicht, bleibt die Ebene im Stack.
6. **Kaskadierendes Schließen.** Wenn die Eltern-Ebene `release()` aufruft, erhalten alle noch offenen Kind-Ebenen zuerst `parent-dismissed`, vom tiefsten Kind aufwärts.
7. **Lauschzeitpunkt.** `pointerdown` in der Capture-Phase auf `document`; `keydown` in der Bubble-Phase, damit eine innere Komponente (z. B. ein Input-Feld) vorher Gelegenheit zu `preventDefault` hat.

&#91;eingebetteter Inhalt: Dismissal-Fluss · Esc und Klick außerhalb\]

Esc schließt niemals mehr als eine Ebene. Ein Klick außerhalb kann mehrere Ebenen schließen, stoppt aber sofort an der Ebene, die den Druckpunkt enthält, oder an einer Modal-Ebene.

### Nicht-modale Ebenen und parallele Overlays

Standardmäßig blockiert eine Modal-Ebene alles Übrige: Fokus wird gefangen, Klick außerhalb dringt nicht durch, Hintergrund wird inert. Manche Overlays müssen mit der Seite koexistieren (angepinntes Panel, Chat-Bubble, Toast mit Buttons): geöffnet, erlauben aber weiterhin Interaktion mit außen, Schließen über manuelle Schaltfläche. Dies ist nicht der Standard; der Entwickler wählt es über die folgenden unabhängigen Optionen.

| Option | Standard | Paralleles Overlay |
| --- | --- | --- |
| modal | false bei Popover, true bei Dialog | false |
| Hintergrund-Inert (durch overlay, nicht Teil der Engine) | folgt modal | nicht zutreffend |
| Trap des Focus Scope | false, Dialog aktiviert | false |
| dismiss.outsidePress | true | false |
| dismiss.escapeKey | true | "ignore" (oder true, falls Esc schließen soll) |

Drei Regeln, damit parallele Overlays andere Ebenen nicht stören:

- `escapeKey: false` bleibt E1 (schluckt Esc, Ebene hat laufende Arbeit). Für „Esc betrifft diese Ebene nicht“ `"ignore"` verwenden.
- `outsidePress: false` bedeutet, die Ebene ist beim Outside-Press-Durchlauf kein Stopppunkt, sodass ein darunterliegendes Popover beim Klick nach außen weiterhin schließt.
- Ein über einem parallelen Overlay geöffnetes Modal sperrt auch diese Ebene (`inert` gilt für alle Geschwister). Ein paralleles Overlay, das bei aktivem Modal geöffnet wird, muss im Baum des Modals liegen, sonst bleibt es interaktiv, während der Rest gesperrt ist (E17).

## 5. Kernel: Focus scope

Der Focus Scope hält den Fokus im aktiven Bereich und stellt ihn beim Schließen an die richtige Stelle zurück. Scopes bilden ebenfalls einen seitenweiten Stack, getrennt vom Layer Stack, aber mit einer Ebene verknüpfbar.

```ts
type FocusScopeOptions = {
  container: ElementSource;
  trap?: boolean;                                   // Tab/Shift+Tab zyklisch innen; Standard false
  initialFocus?: ElementSource | "first" | "container" | "none"; // Standard "first"
  returnFocus?: boolean | ElementSource;            // Standard true: Element mit Fokus bei activate
  layer?: LayerHandle;                              // Fokus verlässt Scope -> Ebene erhält "focus-outside" falls aktiviert
}

type FocusScopeHandle = {
  activate(): void;
  deactivate(options?: { returnFocus?: boolean }): void;
  readonly active: boolean;
}

export function createFocusScope(options: FocusScopeOptions): FocusScopeHandle;

// Zustandslose Utilities
export function getFocusableElements(container: Element): HTMLElement[];
export function isFocusable(element: Element): boolean;
export function focusElement(element: Element | null | undefined): boolean;

// Letzte Eingabemodalität (für focus-visible)
export type Modality = "keyboard" | "pointer" | "virtual";
export function getModality(): Modality;
export function subscribeModality(listener: (m: Modality) => void): () => void;
```

Semantik:

1. **Stack.** Der zuletzt aktivierte Scope liegt oben und pausiert den darunterliegenden Scope. Nur der oberste Scope wird getrappt. Bei `deactivate` wird der direkt darunterliegende Scope wiederhergestellt.
2. **Fokus zurückgeben.** Das Element wird bei `activate` gespeichert. Bei `deactivate` wird, falls dieses Element noch im DOM und fokussierbar ist, dorthin fokussiert; andernfalls greifen die Fallback-Regeln in Abschnitt 8.
3. **Fokus nicht stehlen, wenn der Nutzer ihn bereits verschoben hat.** Liegt der Fokus bei `deactivate` auf einem anderen Element außerhalb des Scopes (z. B. der Nutzer hat ein anderes Input-Feld angeklickt), wird der Fokus nicht zurückgesetzt.
4. **Trap.** Tab auf dem letzten Element springt zum ersten und umgekehrt. Gibt es kein fokussierbares Element, bleibt der Fokus auf `container` (`container` benötigt `tabindex="-1"`).
5. **Modality.** Aktualisiert über `keydown` (keyboard), `pointerdown` (pointer) und Fokus ohne vorheriges Event (virtual, z. B. Screenreader). Nutzt gemeinsam den Listener-Hub aus Abschnitt 3.

## 6. Kernel: Scroll lock, Id, Announcer

### Scroll lock

```ts
export function createScrollLock(): () => void; // gibt Entsperr-Funktion zurück
```

- Seitenweite Referenzzählung: nur die erste Sperre ändert Styles, nur die letzte Entsperrung stellt sie wieder her. Zwei verschachtelte Dialoge lassen die Seite nicht wieder scrollen, wenn der innere Dialog schließt.
- Speichert und stellt exakt die vorherigen Werte von `overflow` und `padding-right` von `document.documentElement` wieder her; kompensiert die Scrollbar-Breite, damit die Seite nicht springt.
- Zweimaliges Aufrufen der Entsperr-Funktion darf den Zähler nicht negativ werden lassen.

### Id

```ts
export function createId(prefix?: string): string; // "zealakit-<prefix>-<n>"
```

- Seitenweiter Zähler, von allen Paketen geteilt, sodass IDs selbst bei Framework-Mix niemals kollidieren.
- Garantiert keine Übereinstimmung zwischen Server und Client. Adapter nutzen bei Bedarf den Mechanismus ihres Frameworks für SSR (z. B. `useId` von React) und verwenden `createId` nur auf dem Client oder in Vanilla.

### Announcer

```ts
export type Politeness = "polite" | "assertive";
export function announce(message: string, options?: { politeness?: Politeness; clearAfterMs?: number }): void;
export function clearAnnouncements(politeness?: Politeness): void;
```

- Ein seitenweites Paar von Live-Regionen (`polite` und `assertive`), lazy erzeugt beim ersten Aufruf von `announce`, per CSS visually-hidden versteckt, an `document.body` angehängt.
- Eine Ansage, die der vorherigen gleicht, muss dennoch erneut vorgelesen werden: Inhalt leeren und im nächsten Frame neu schreiben.
- `announce` darf keinen Fokus übernehmen. Nicht für interaktive Inhalte verwenden (das ist Aufgabe der Komponente, z. B. Toast mit Buttons).

## 7. Utilities

Utilities halten keinen seitenweiten Zustand und dürfen sich schneller ändern als der Kernel. Jeder Subpath wird erst hinzugefügt, wenn mindestens 2 Pakete ihn benötigen.

| Subpath | Geplante API | Benötigt von | Meilenstein |
| --- | --- | --- | --- |
| `/pointer` | `isPrimaryPointer(e)`, `isPointerInside(e, sources)`, `createLongPress(el, opts)`, `onContextMenu(el, handler)` — vereinheitlicht Rechtsklick und Long-Press auf Touch | overlay, datagrid, quill | 1.0 |
| `/keyboard` | `createRovingFocus(opts)` (Pfeile, Home/End, Wrap, Orientation, RTL), `createActiveDescendant(opts)` (verschiebt `aria-activedescendant` ohne DOM-Fokus zu stehlen, `ensureRendered` async + `scrollIntoView: "nearest"`), `createTypeahead(opts)` (Schnelltippen zur Suche, Reset nach Timeout), `createCompositionGuard(el, { onEnd })` (Composition-Zustand eines Inputs: `composing`, `data`, `justEnded(event)`, `destroy()`), `parseShortcut` / `matchShortcut` (plattformübergreifende Shortcuts `Mod`, Fallback `code`, blockiert AltGr/Dead/IME), `createSeparatorKeys` / `handleSeparatorKey` (Window Splitter nach APG). Sowohl `createRovingFocus` als auch `createTypeahead` besitzen einen **index mode** für virtualisierte Sammlungen: `{ count, getItemAt, ensureRendered? }` für roving und `{ count, getTextAt, onMatch(item \| null, index) }` für typeahead; es wird jeweils nur einer der beiden Modi übergeben (Union, `exactOptionalPropertyTypes` lehnt Mischen ab) | omniselect, overlay menu, disclosure, chrono, treeview (virtualisiert), quill (Mention-Menü) | 1.0 |
| `/position` | `computePosition(reference, floating, { placement, offset, flip, shift })`, `autoUpdate(...)` — ersetzt `@floating-ui/dom`. `autoUpdate` folgt dem `contextElement` der virtuellen Referenz für scroll/resize und lauscht zusätzlich auf `scroll` des Visual Viewport (A.1, D11) | overlay, omniselect, chrono-picker, quill-Toolbar | 1.0 (zwingend, damit overlay @floating-ui/dom entfernt) |
| `/presence` | `createPresence(el, { onExitComplete, timeout? })` → `{ exit(), cancel(), destroy() }` und `waitForExit(el, { timeout?, subtree? })`; wartet auf das Ende von Animation/Transition vor dem Entfernen aus dem DOM, mit Sicherheits-Timeout, plus Animation-Timing-Typen (E37). **Bereits in beta.1 gebaut** gemäß X14 (Nutzer OK 2026-11-24) | overlay, notice, disclosure, omniselect, treeview, resizable, dashboard-grid | 1.0 |
| `/drag` | `createDragSession`, `createAutoScroll`, `autoScrollSpeed`, `autoScrollStep`, `clampPoint`, `snapToStep`, `snapToGrid`, `getDropZone`, plus Re-Exports `claimGesture` / `acquireInteractionLock` | chrono, datagrid, quill, treeview, resizable, dashboard-grid | 1.0 |
| `/clipboard` | `readDataTransfer`, `parseUriList`, `isSafeUrlScheme` (rohe `DataTransfer`-Extraktion ohne DOM-HTML-Parsing + URL-Schema-Validierung) | datagrid, quill, pattern-input | 1.0 |
| `/store` | `createStore(initial)` mit `get`, `set`, `subscribe` | die `*-core` | Nach 1.0, nur falls sich die Pakete auf eine Semantik einigen |

Nicht Teil der Engine: Grid-Navigation von datagrid, Drag-Engine von chrono, Lexer von pattern-input sowie alle generischen Funktionen ohne Bezug zu Browser-Interaktionen.

## 8. Regeln für Randverhalten

Die folgenden Situationen sind Stellen, an denen Pakete häufig unterschiedlich handeln. Jede Zeile ist ein Vorschlag; sobald entschieden, wird sie ein verpflichtender Testfall (Abschnitt 9).

| # | Situation | Vorgeschlagene Regel |
| --- | --- | --- |
| E1 | Oberste Ebene hat `escapeKey: false` | Esc wird geschluckt, keine Ebene schließt, keine Weitergabe nach unten (entschieden) |
| E2 | Esc während IME-Eingabe (Vietnamesisch, Japanisch) | Ignorieren bei `isComposing` oder `keyCode === 229` |
| E3 | Ein Input innerhalb der Ebene behandelt Esc selbst (z. B. Suchfeld leeren) | Input ruft `preventDefault` auf; Engine ignoriert bereits verhinderte Events |
| E4 | Klick auf den Trigger derselben geöffneten Ebene | Zählt nicht als Klick außerhalb, wenn der Trigger in `inside` liegt; Komponente toggelt selbst. Verhindert Schließen und sofortiges Wiederöffnen |
| E5 | Klick außerhalb, aber mit rechter oder mittlerer Maustaste | Nur Primärtaste (`button === 0`) oder Touch zählt als Klick außerhalb. Rechtsklick außerhalb öffnet ein neues Menü; das neue Menü registriert seine Ebene und das alte schließt über `parent-dismissed` oder durch die Komponente |
| E6 | Drücken beginnt in der Ebene, Ziehen und Loslassen außerhalb (Textmarkierung) | Nicht schließen: nur die Position von `pointerdown` zählt |
| E7 | Klick auf die Scrollbar der Seite | Nicht schließen, wenn der Druckpunkt außerhalb von `clientWidth`/`clientHeight` von `documentElement` liegt |
| E8 | Klick in ein Cross-Origin-Iframe | Kein `pointerdown` empfangen. Nur eine Ebene mit `focusOutside: true` schließt (über Blur) |
| E9 | Element für Fokus-Rückgabe wurde aus dem DOM entfernt | Der Reihe nach versuchen: `container` des direkt darunterliegenden Scopes, `container` der Eltern-Ebene, `document.body`. Keinen Fehler werfen |
| E10 | Ebene wird unmounted ohne `release()` aufzurufen | Bei der Event-Verarbeitung entfernt die Engine automatisch Ebenen, deren `element` nicht mehr `isConnected` ist, und warnt im Dev-Modus |
| E11 | Zwei Ebenen werden im selben Frame registriert | Reihenfolge nach Aufruf von `createLayer`, nicht nach DOM-Reihenfolge |
| E12 | Kind-Ebene nach `body` portaliert | Gilt dank `parent` weiterhin als innerhalb des Elternteils. Klick ins Kind schließt das Elternteil nicht |
| E13 | Bearbeitete Zelle von datagrid ist eine „Ebene“, obwohl sie nicht schwebt | Erlaubt: jeder Zustand, der per Esc verlassen werden kann, registriert eine Ebene. Dies ist Voraussetzung für das 3-stufige Esc-Szenario |
| E14 | Zwei Engine-Kopien mit unterschiedlichen Versionen, aber demselben `v1` | Teilen denselben Zustand; Warnung im Dev-Modus (Abschnitt 3) |
| E15 | Oberste Ebene hat `escapeKey: "ignore"` (paralleles Overlay) | Ebene wird bei der Esc-Prüfung übersprungen; Esc wandert zur nächsten Ebene, die Esc annimmt. Anders als E1: schluckt nicht |
| E16 | Oberste Ebene hat `outsidePress: false` | Wird beim Outside-Press-Durchlauf übersprungen, ist kein Stopppunkt; darunterliegende Ebene erhält weiterhin `outside-press`, wenn der Druckpunkt außerhalb ihres Bereichs liegt |
| E18 | Zwei Stellen überschreiten im selben `pointermove` die Bewegungsschwelle | Der zuerst laufende Listener gewinnt (§13.3); die andere Stelle erhält `null` und darf keinen Drag starten (entschieden) |
| E19 | Element des Gesture-Inhabers wird mitten im Drag ohne `release()` entfernt | Wird gemäß §13.6 bereinigt; nächster Claim gelingt, Dev warnt einmal (entschieden) |
| E20 | F6 bei Fokus in einem Cross-Origin-Iframe | Die Elternseite erhält die Taste nicht, daher passiert nichts; kein Workaround (entschieden) |
| E21 | Element einer Region wird ohne `release()` entfernt | Wird beim nächsten F6, `getOwningRegion` oder `update()` bereinigt, Dev warnt einmal (wie E10, entschieden); eine noch nie gemountete Region wird nicht bereinigt (wartet auf Portal oder Lazy-Render) |
| E17 | Paralleles Overlay öffnet sich bei aktiver Modal-Ebene | Muss im Baum des Modals liegen (oder von der Inert-Liste ausgenommen sein); sonst bleibt es interaktiv, während der Hintergrund gesperrt ist. Ein über einem parallelen Overlay geöffnetes Modal sperrt auch dieses |
| E22 | Fokusregion in einem Shadow Root und F6-Reihenfolge zwischen Shadow Hosts | Eigentümer und F6-Reihenfolge folgen dem **Composed Tree**. Ein Ziel in einem Shadow Root gehört zur innersten Region, deren Element die Host-Kette des Ziels enthält. Zwei Regionen in verschiedenen Shadow Trees werden nach dem äußersten Host geordnet, an dem sie einen Tree teilen, und dann nach ihrer Position in diesem Host (entschieden) |
| E23 | `setPointerCapture` vor dem Claimen der Geste | Erst **nach** erfolgreichem `claimGesture` capturen. Eine vorher capturende Session würde §13.3 brechen, da alle folgenden `pointermove` auf sie umgeleitet würden und innere Elemente die Schwelle nie sähen (entschieden) |
| E24 | Wo die Bewegungsschwelle erkannt wird | Auf **dem Element der Geste selbst** (Bubble-Phase) oder auf dem Capture-Target lauschen, niemals auf `window`/`document`. `window` wird nur für `blur` als Abbruchsignal genutzt (entschieden) |
| E25 | Griff-Priorität bei verschachtelten Gesten | Ein Element mit `data-zealakit-gesture-handle="<owner>"` gehört zur Komponente `<owner>`. Eine Session ignoriert `pointerdown`, wenn `composedPath()` **vor** der eigenen Wurzel auf den Griff eines anderen Owners trifft. So gewinnen Dashboard-Titelleiste oder Pane-Separator gegenüber innerem Inhalt (entschieden) |
| E26 | Nativer Browser-Drag greift in Pointer-Session ein | Pointer-Drag-Griff setzt `draggable="false"` auf sich selbst und auf enthaltene Bilder. Ein natives `dragstart` während der Session bricht die Session mit Grund `"native-drag"` ab (entschieden) |
| E27 | Neue Bewegung trifft ein, während `ensureRendered` der vorherigen noch läuft | Die neuere gewinnt: ausstehender Fokus der alten wird verworfen, nur der neueste Index wird nach dem Rendern fokussiert (entschieden) |
| E28 | `count` der Sammlung fällt unter den aktiven Index | Aktiver Index wird auf das letzte aktivierte Element geklemmt; bei `count === 0` gibt es keinen aktiven Index mehr (`-1`) (entschieden) |
| E32 | `waitForExit`, wenn das Element keine Animation hat | Löst sofort im selben Task auf, ohne auf das Timeout zu warten (entschieden) |
| E33 | `waitForExit`, wenn die Animation unendlich läuft (`iteration-count: infinite`) | Unendliche Animationen werden ignoriert (kein endliches `endTime`); nur das Sicherheits-Timeout löst auf (entschieden) |
| E34 | `cancel()` in `createPresence` während eines ausstehenden Exit | `onExitComplete` wird nicht aufgerufen; ein späteres `exit()` beginnt von vorn (entschieden) |
| E35 | Element wird mitten im Exit-Warten aus dem DOM entfernt | Sicherheits-Timeout löst auf; `onExitComplete` läuft genau einmal. Nach Trennung des Elements kein Layout mehr lesen (entschieden) |
| E36 | `prefers-reduced-motion: reduce` | Presence ändert sein Verhalten nicht: das Paket entscheidet über die Animation (meist weglassen), presence wartet nur auf das Laufende. Endet die Animation sofort, löst es sofort auf (E32) (entschieden) |
| E37 | Von Komponenten geteilte Animation-Timing-Typen | `/presence` exportiert `AnimationTimingFunction`, `AnimationEasing`, `AnimationTiming` und `ResolvedAnimationTiming` nur als Typen (kein Runtime-Code). Jede Komponente setzt ihre eigenen Standards und erweitert sie um eigene Felder |
| E30 | Taste trifft direkt nach `compositionend` ein (Safari sendet `compositionend` vor dem `keydown` von Bestätigungs-Enter) | `justEnded(event)` gibt für den Rest des **aktuellen Tasks** `true` zurück und löscht sich im nächsten Task selbst. Konsument ignoriert diese Taste, wenn `composing` oder `justEnded` wahr ist (entschieden) |
| E31 | Mehrere Stellen brauchen die Definition „IME-Eingabe aktiv“ | Eine einzige Definition in `isImeComposing(event)` (`isComposing \|\| keyCode === 229`), verwendet für Escape (E2), Typeahead und `createCompositionGuard`; keine Stelle schreibt den Vergleich neu (entschieden) |
| E29 | Typeahead im Index-Modus | Sucht ab `activeIndex + 1`, wickelt genau einmal um, scannt pro Taste höchstens `count` Elemente; `onMatch` erhält `item === null`, da das Element noch nicht gerendert sein kann. Ist das aktive Element noch nicht gerendert, hält roving `tabindex="0"` auf dem Container, damit Tab zurückkehren kann (entschieden) |
| E38 | Reine Drag-Helfer (`clampPoint`, `snapToStep`, `snapToGrid`, `getDropZone`) | Funktionieren in Node/SSR ohne DOM und behandeln negative Koordinaten sowie RTL deterministisch |
| E39 | Partitionierung von `getDropZone` | Teilt in `"before"` / `"after"` (50/50 bei `inside: false`) oder `"before"` / `"inside"` / `"after"` (mittleres `insideRatio`, Standard `0.5`, bei `inside: true`), wobei `"before"` / `"after"` auf der horizontalen Achse in RTL gespiegelt werden |
| E40 | Zustandsloses Frame-Verhalten von `createAutoScroll` | Startet niemals eine eigene `requestAnimationFrame`-Schleife (`NP9`); scrollt den nächsten scrollbaren Vorfahren oder expliziten Container nach Randabstand und stoppt bei `stop()` |
| E41 | Skalierungskorrigierte Drag-Deltas und Klick-Unterdrückung | Teilt Pointer-Deltas durch die CSS-Transform-Skalierung auf `element` und unterdrückt das abschließende `click` nach einem abgeschlossenen Drag |
| E42 | Auslöser für Drag-Abbruch | `pointercancel`, `lostpointercapture`, `window` `blur`, Escape auf der temporären Ebene, natives `dragstart` (E26) oder Trennen des Elements bricht die Session ab, gibt Claim/Lock/Layer frei und ruft `onCancel(reason)` einmal auf |
| E43 | `createActiveDescendant` hält DOM-Fokus auf dem Container | Das Verschieben des aktiven Index aktualisiert `container.setAttribute("aria-activedescendant", id)` und entfernt es beim Löschen (`index === -1`), während `document.activeElement` auf `container` bleibt |
| E44 | `createActiveDescendant` Scroll-into-View | Scrollt `getItemAt(index)` mit `block: "nearest"` / `inline: "nearest"` in den Sichtbereich, ohne DOM-Fokus zu stehlen, und respektiert `scrollIntoView: false` |
| E45 | IME-Composition-Guard von `createActiveDescendant` | Tasten während aktiver IME-Composition (`isImeComposing(event)`) werden ignoriert, ohne `aria-activedescendant` zu ändern |
| E46 | Layout-übergreifendes `matchShortcut` | Vergleicht Buchstaben ohne Beachtung der Groß-/Kleinschreibung, fällt auf `event.code` für Ziffern/Interpunktion auf nicht-lateinischen Layouts zurück, bildet `Mod` auf `metaKey` unter macOS bzw. `ctrlKey` sonst ab, ignoriert Windows/Linux-`AltGr`, Dead Keys und `isImeComposing(event)` |
| E47 | `createSeparatorKeys` APG Window Splitter | Behandelt `ArrowUp`/`ArrowDown` (`horizontal`) oder `ArrowLeft`/`ArrowRight` mit RTL-Tausch (`vertical`), `Shift+Arrow` (`largeStep`), `Home`/`End`, optionales `Enter`-Umschalten, aktualisiert `aria-valuenow`/`aria-valuemin`/`aria-valuemax`, ignoriert IME und ruft preventDefault nur bei Behandlung auf |
| E48 | Referenzzählender Modal-Hintergrund-Inert-Manager `createModalBackground` | Markiert nicht ausgenommene oberste `document.body`-Geschwister mit `inert` und `aria-hidden="true"`, nimmt Live-Regionen (`[data-zealakit-announcer]`, `[aria-live]`, `role="status"\|"alert"\|"log"`), nicht-visuelle Tags (`SCRIPT`, `STYLE`, `LINK`, `META`, `TEMPLATE`) und optionale `exempt`-Elemente aus; verschachtelte Modals stapeln Grenzen und stellen frühere Attribute sauber wieder her (idempotentes Release) |
| E49 | Rohe Payload-Extraktion `readDataTransfer` | Liefert `{ files, text, html, uriList, custom, truncated }` aus `DataTransfer` (mit Deduplizierung von `files` vs. `items` `getAsFile()`), begrenzt text/html auf `maxTextLength` (Standard 10 MB) und parst niemals HTML im DOM (`NS8`) |
| E50 | URL-Validierung `isSafeUrlScheme` | Entfernt ASCII-Whitespace/Steuerzeichen, dekodiert HTML-Entitäten und Prozent-Kodierung einmalig, erlaubt `http`/`https`/`mailto`/`tel`/relativ/`#hash`, erlaubt `data:image/(png\|jpeg\|gif\|webp)` nur bei `allowDataImage: true` und lehnt `javascript:`/`vbscript:`/`data:text/html` ab (`NS9`) |

## 9. Verpflichtende Tests

Tests sind die lebende Dokumentation dieser Spezifikation: Jede Regel in Abschnitt 4, 5, 6 und jede entschiedene Zeile in Abschnitt 8 hat mindestens einen Test mit demselben Code.

| Ebene | Werkzeuge | Umfang |
| --- | --- | --- |
| Unit | `node:test` + happy-dom (wie overlay-core) | Layer stack, focus scope, scroll lock, id, announcer, global-state; Zeilen E1–E14 |
| Echte Browser | Playwright: Chromium, Firefox, WebKit | Fokus, Tab-Trap, IME (E2), Scrollbar (E7), Iframe (E8) — Dinge, die happy-dom nicht korrekt simuliert |
| Protokoll | Unit | Zwei separat geladene Engine-Kopien (zwei Modulinstanzen) teilen einen Stack; `v1` und `v2` sehen sich nicht |
| SSR | Node ohne DOM | Import aller Entries wirft keinen Fehler, schreibt nichts auf `globalThis` |
| Paket | CI-Skript | Leere `dependencies`; `exports` legt `src/internal/` nicht offen (nur `./internal` → `src/internal-api/` nach D36); Größenbudget je Entry; keine ungenutzten Exporte (knip) |
| Tree-shake | Test-Bundle mit esbuild | Import nur von `createId` führt zu Bundle ohne layer oder focus |

Integrationsszenarien (ausgeführt im Engine-Repo mit Mock-Komponenten, ohne Abhängigkeit von echten Paketen):

1. Drei verschachtelte Ebenen (Editor → bearbeitete Zelle → Dropdown): 3-mal Esc schließt in richtiger Reihenfolge, Fokus kehrt jeweils an die richtige Stelle zurück.
2. Klick auf die mittlere Ebene schließt nur die oberste Ebene; Klick auf leeren Bereich schließt alle drei.
3. Modaler Dialog in modalem Dialog: Scroll Lock bleibt bestehen, bis der äußere Dialog schließt; Tab entkommt nicht in den äußeren Dialog, solange der innere geöffnet ist.

## 10. Qualitätsanforderungen

Jede Anforderung hat eine konkrete Prüfmethode, damit die CI automatisch blockieren kann. Als „vorgeschlagen“ markierte Zahlen werden nach Messung des ersten sauberen Builds festgeschrieben.

### 10.1. Security

| Code | Anforderung | Prüfmethode |
| --- | --- | --- |
| S1 | Kein `innerHTML`, `outerHTML`, `insertAdjacentHTML`. Announcer schreibt nur über `textContent` (XSS-Schutz, wenn App Nutzereingaben in Ansagen gibt) | Lint verbietet diese APIs |
| S2 | Kein `eval`, `new Function`, kein Einfügen von `<style>`-Tags. Styles nur über CSSOM (`el.style.overflow = ...`), nicht über `setAttribute('style')`. Dadurch läuft die Engine unter strenger CSP (ohne `unsafe-inline`) und Trusted Types | E2E-Tests unter strengem CSP-Header |
| S3 | Zustand auf `globalThis` nutzt `Map` oder `Object.create(null)`. Beim Lesen von Zustand einer anderen Engine-Kopie muss vor Nutzung die Struktur geprüft werden. Keine sensiblen Daten dort speichern, da jedes Skript auf der Seite `Symbol.for` lesen kann | Unit-Tests mit fehlerhaft geschriebenem Zustand |
| S4 | Lieferkette: Zero-Dependency, kein `postinstall`-Skript, Veröffentlichung aus GitHub Actions mit `--provenance`, 2FA für die npm-Org aktiviert | CI prüft `package.json`; Org-Konfiguration |

### 10.2. Performance

| Code | Anforderung | Prüfmethode |
| --- | --- | --- |
| P1 | Ist keine Ebene registriert, führt die Engine nichts aus: keine Listener, keine Timer | Test zählt Listener nach vollständigem `release` zurück auf 0 |
| P2 | Jeder Event-Typ hat nur einen Listener für die gesamte Seite. Listener ohne Bedarf an `preventDefault` werden als `passive` gesetzt | Unit-Tests für den Listener-Hub |
| P3 | Heiße Pfade (`keydown`, `pointerdown`) lesen kein Layout in einer Schleife. Maximal ein Lesezugriff (Scrollbar-Prüfung, E7), und alle Lesezugriffe vor Schreibzugriffen | Code-Review; Performance-Panel auf großem datagrid |
| P4 | Keine Speicherlecks: nach Registrieren und Freigeben von 10.000 Ebenen ist der Stack leer und es gibt keine Referenzen auf Elemente mehr | Unit-Tests und Heap-Snapshot in E2E |
| P5 | Import hat keine Seiteneffekte; pro Subpath tree-shakeable | Test-Bundle mit esbuild (Abschnitt 9) |
| P6 | Größe jedes Entry messen und verfolgen, um ungewöhnliches Wachstum zu erkennen. Release nicht wegen Größe blockieren; Fehlerarmut geht vor Größe | `size-limit` oder `size-budgets.json` in CI |
| P7 | Benchmark von datagrid wird nach Umstellung auf die Engine nicht langsamer | Vorhandener Benchmark im datagrid-Repo |

### 10.3. Quality

| Code | Anforderung | Prüfmethode |
| --- | --- | --- |
| Q1 | TypeScript `strict` plus `exactOptionalPropertyTypes`. Kein `any` in der öffentlichen API. Einheitlich `type` verwenden, kein `interface` | `tsc`, Lint |
| Q2 | Öffentliche API gesperrt: jede Signaturänderung wird in der PR sichtbar | API Extractor erzeugt API-Berichtsdatei; CI schlägt fehl, wenn Datei ohne Changeset geändert wird |
| Q3 | `exports` und `.d.ts` korrekt für ESM, TypeScript und Bundler | `publint` und `@arethetypeswrong/cli` in CI |
| Q4 | Jede Regel der Spezifikation hat einen Test mit demselben Code. Kernel-Abdeckung ≥ 90% Zeilen (vorgeschlagen) | `node --test --experimental-test-coverage` |
| Q5 | Läuft korrekt auf Chromium, Firefox, WebKit. Unterstützter Browser-Bereich klar dokumentiert (z. B. Baseline „widely available“) | Playwright-Matrix |
| Q6 | Dev-Warnungen werden aus dem Production-Build vollständig entfernt | Test-Bundle im Production-Modus, Prüfung auf Abwesenheit von Warnungsstrings |
| Q7 | Keine überflüssigen Exporte | knip in CI |
| Q8 | Jeder Export hat TSDoc; API-Referenz automatisch generiert | TSDoc-Lint |
| Q9 | Jedes Release hat ein Changeset, gemäß Semver | changesets |

## 11. Release-Kriterien

**1.0.0-beta.1: Test-Kernel.** API darf sich noch ändern.

- [ ] Kernel-Code entspricht Abschnitten 3–6 (der aus overlay-core kopierte Code wurde geprüft und gemäß Spezifikation korrigiert).
- [ ] Sauberer Build, sauberer Typecheck, keine überflüssigen Dateien mehr (positioning-, animation-Typen).
- [ ] Unit-Tests für layer stack, focus scope, scroll lock, id, global-state bestanden.
- [ ] `package.json` ohne `private`, kurzes README und LICENSE vorhanden.
- [ ] Auf npm unter dem Tag `next` veröffentlicht.

**1.0.0: Protokoll eingefroren.** Nach diesem Meilenstein ist jede Änderung der Kernel-API breaking.

- [ ] Alle Zeilen in Abschnitt 8 sind entschieden und getestet.
- [ ] Enthält announcer, `/pointer`, `/keyboard`, /position; overlay hat `@floating-ui/dom` entfernt.
- [ ] Echte Browser-Tests auf Chromium, Firefox, WebKit bestanden.
- [ ] Die drei Integrationsszenarien in Abschnitt 9 bestanden.
- [ ] Mindestens ein echtes Paket (overlay) wurde ohne Änderung der Kernel-API auf die Engine-Version `next` umgestellt.
- [ ] Größe jedes Entry gemessen und im README dokumentiert.
- [ ] API-Referenz aus TSDoc generiert.

## 12. Design-Entscheidungen

| Thema | Entscheidung | Status |
| --- | --- | --- |
| `/position` und Zero-Dependency | Systemweites Zero-Dependency sicherstellen. `/position` gehört zu 1.0; overlay muss `@floating-ui/dom` vor Engine 1.0 entfernen | Entschieden |
| ID-Präfix | `zealakit-` (ausgeschriebener Name, um Kollisionen mit anderen Bibliotheken zu minimieren) | Entschieden |
| E1: oberste Ebene schaltet Esc ab | Event schlucken, nicht nach unten weitergeben. Grund: Eine Kind-Ebene schaltet Esc meist ab, weil noch Arbeit offen ist (ungespeichertes Formular, Drag-and-Drop); würde Esc nach unten fallen und die Eltern-Ebene schließen, ginge die Kind-Ebene ebenfalls verloren — genau das soll verhindert werden | Entschieden |
| Größe | So klein wie möglich, aber Qualität und Fehlerarmut haben Vorrang. Messen und verfolgen, Release nicht wegen Größe blockieren | Entschieden |
| Funktionsnamen | Einheitliches Präfix `create*` für ressourcenerzeugende Funktionen, die freigegeben werden müssen: `createLayer`, `createFocusScope`, `createScrollLock`, `createId`. Aktions- oder Abfragefunktionen behalten ein Verb: `announce`, `getTopLayer`, `subscribeLayers` | Entschieden |
| Hintergrund-Inert für Modal | In overlay belassen, mit interner Referenzzählung, da derzeit nur overlay Modals erstellt (Regel ab 2 Paketen). In die Engine verschieben, sobald ein zweites Paket Modal benötigt; das ist eine additive Minor-Änderung ohne API-Bruch. Inert gilt nur für Modal-Ebenen | Entschieden |

## 13. Interner Koordinator: gesture (D26, D36)

`@zealakit/ui-engine/internal` hält den Zustand `gestures`, damit auf der gesamten Seite jeweils nur eine Geste aktiv ist (Drag-and-Drop, Spalten-Resize, Block-Verschiebung). Pakete greifen über den internen Subpath darauf zu, ohne `globalThis` zu lesen.

```ts
type GestureRecord = {
  id: string;
  kind: string;
  element: ElementSource;
  pointerId: number | null;
  cancel: (reason: string) => void;
};
type GesturesState = { owner: GestureRecord | null };
```

Regeln:

1. **`§13.1` Ein Inhaber pro Seite.** Der Zustand liegt auf `globalThis` unter dem Protokollschlüssel `v1`, sodass alle Engine-Kopien auf der Seite einen gemeinsamen Inhaber nutzen.
2. **`§13.2` `claimGesture(options)` gibt einen Claim zurück, wenn noch kein Inhaber existiert, sonst `null`.** Wer zuerst claimt, gewinnt; keine Preemption.
3. **`§13.3` Claim beim Event nach Überschreiten der Bewegungsschwelle, aus dem Bubble-Listener.** Dadurch claimt das innerste interaktive Element (ein Resize-Griff in einem Editor-Block) zuerst, die äußere Geste erhält `null`.
4. **`§13.4` `claim.release()` ist idempotent.** Das Freigeben eines veralteten Claims (Inhaber hat sich bereits geändert) bewirkt nichts.
5. **`§13.5` `cancelActiveGesture(reason)` ruft `cancel` des Inhabers genau einmal auf und löscht dann den Inhaber.** Wirft `cancel` einen Fehler, wird er über `reportLayerError` gemeldet und der Inhaber dennoch gelöscht.
6. **`§13.6` Ein Claim, dessen `element` bereits verbunden war und dann getrennt wurde, wird beim nächsten `claimGesture`, `getActiveGesture` oder `cancelActiveGesture` bereinigt** (wie E10, einmalige Dev-Warnung). Ein noch nie gemounteter Claim bleibt Inhaber: er endet nur über `release()` oder `cancelActiveGesture`, da das Element später mounten kann (Portal, Lazy-Render).

Der Koordinator **fügt keine Listener und keine Timer hinzu** (P1). Pointer-Events, Escape (über eine temporäre Ebene) und `pointercancel` gehören zur Drag-Session im Paket.

### `§13.7` Seitenweite Interaktionssperre (interaction lock)

Während eine Geste läuft, sind Cursor und Textauswahl **seitenweite** Effekte. Würde jedes Paket `body.style` selbst sichern und wiederherstellen, würden zwei verschachtelte Gesten (oder zwei Engine-Kopien) einander überschreiben und die Seite gesperrt hinterlassen. Daher ist dies ein interner Zustand der Engine, referenzzählend wie Scroll Lock (D26, X24).

```ts
type InteractionLockOptions = {
  cursor?: string | null;      // z. B. "grabbing", "col-resize"
  userSelect?: string | null;  // Standard "none"
  gestureId?: string | null;   // Claim, zu dem dieses Lock gehört
};
type InteractionLock = {
  readonly id: string;
  update(options: { cursor?: string | null; userSelect?: string | null }): void;
  release(): void;             // idempotent
};
export function acquireInteractionLock(options?: InteractionLockOptions): InteractionLock;
```

Regeln:

1. Das erste `acquireInteractionLock` speichert die aktuellen Werte von `document.documentElement` (cursor) und `body` (`user-select`, `-webkit-user-select`); nachfolgende Aufrufe erhöhen nur den Zähler. Jedes Lock hält seine Anforderung in `owners`; das spätere `update`/`acquire` gewinnt beim Schreiben des Styles.
2. Styles dürfen nur über CSSOM `style.setProperty(name, value, "important")` geschrieben werden. Kein `setAttribute("style")`, kein `cssText` (S2).
3. Das letzte `release()` stellt **exakt** die gespeicherten Werte wieder her, einschließlich leerer Werte und ursprünglicher Priorität. `release()` ist idempotent; überzählige Aufrufe machen den Zähler nicht negativ.
4. Ein Lock kann `gestureId` angeben. Wenn `cancelActiveGesture` läuft oder §13.6 den Inhaber bereinigt, werden die Locks dieser Geste mit freigegeben.
5. Keine Listener, keine Timer (P1). SSR: `document` nicht berühren, wenn nicht vorhanden.
6. Validator (S3) für aus `globalThis` gelesenen Zustand; fehlerhaft strukturierter Zustand wird mit Dev-Warnung ersetzt.

## 14. Interner Koordinator: F6-Fokusregionen (D26, D36)

Der Zustand `regions` verwaltet den Baum der Fokusregionen und welche Region aktuell die Tastatur besitzt. Pakete nutzen ihn über `@zealakit/ui-engine/internal`.

```ts
type RegionRecord = {
  id: string;
  element: ElementSource;
  parent: string | null;
  label: string | null;
};
type RegionsState = {
  records: Map<string, RegionRecord>;
  lastFocused: WeakMap<Element, Element>;
  detach: (() => void) | null;
};
```

Regeln:

1. **`§14.1` `createRegion({ element, parent?, label? })` registriert eine Region und gibt `{ id, update(), release() }` zurück.** `release()` ist idempotent und hebt die `parent`-Verknüpfung von Kindregionen auf das Elternteil der entfernten Region an (gleiche Idee wie D4). `update()` löst `element` neu auf (ruft den Getter einmal auf): war die Region schon einmal verbunden und ist das Element nun weg, wird die Region mit einer Dev-Warnung bereinigt (E21); eine noch nie gemountete Region bleibt erhalten; `update()` ist nach `release()` und nach Bereinigung ein No-op.
2. **`§14.2` `getOwningRegion(target)` gibt die innerste registrierte Region zurück, deren Element `target` enthält.** Eine portalisierte Kindregion wird weiterhin über ihr eigenes Element gefunden, sodass `parent` nicht in die Eigentümerbestimmung einfließt. `null`, wenn keine existiert.
3. **`§14.3` F6 verschiebt den Fokus zur nächsten Region, Shift+F6 zur vorherigen, in Dokumentreihenfolge der Region-Elemente** (räumlich, anders als Ebenenreihenfolge E11), mit Umbruch. Verschachtelte Regionen liegen in derselben flachen Schleife. Ausnahme: Eine Region mit `parent` (sofern das Elternteil registriert und im selben Dokument ist) wird direkt nach ihrem Elternteil besucht, in Dokumentreihenfolge unter den Kindern desselben Elternteils, statt an ihrer eigenen Dokumentposition; dadurch bleibt eine nach `body` portalisierte Region neben der Region, die sie geöffnet hat. Ruft das Elternteil `release()` auf, wird `parent` der Kinder hochgestuft (§14.1), und ohne Elternteil kehren die Kinder zur Dokumentreihenfolge zurück.
4. **`§14.4` Das Fokusziel innerhalb einer Region ist das zuletzt fokussierte Element, sofern noch fokussierbar, sonst das erste tabbare Element, sonst das Region-Element selbst** (benötigt `tabindex="-1"`).
5. **`§14.5` Ist eine Modal-Ebene geöffnet, durchläuft F6 nur Regionen innerhalb des Elements des obersten Modals.**
6. **`§14.6` F6 wird ignoriert bei `defaultPrevented`, während IME-Eingabe (`isImeComposing`) und wenn keine Regionen existieren.** Bei Behandlung ruft es `preventDefault` auf (damit der Browser den Fokus nicht auf seine eigene UI verschiebt). Dies ist die einzige Stelle, an der die Engine Default verhindert, vermerkt bei D2.
7. **`§14.7` Der Koordinator nutzt den vorhandenen Hub: ein `keydown`- und ein `focusin`-Abonnement (für `lastFocused`), angehängt bei der ersten Region und entfernt bei der letzten** (P1, P2). Ändert nicht das `listeners`-Protokoll.
8. **`§14.8` Regionen in verschiedenen Dokumenten (Iframe) sind unabhängig: jedes `Document` hat seinen eigenen Zyklus.** Der Hub lauscht nur auf dem Dokument, auf dem die Engine-Kopie läuft, sodass ein Iframe seine eigenen Regionen über die Engine-Kopie im Iframe durchläuft und die Elternseite diese Taste niemals sieht (entspricht E20). Regionen, deren Element zu einem anderen Dokument gehört, werden beim Zyklus übersprungen.

## 15. `/floating`: an einem Element verankertes Panel (00-E3, FQ1–FQ7)

Öffentlicher Subpath `@zealakit/ui-engine/floating`. `createFloating` platziert ein Panel neben einem Anker, verschiebt es im geöffneten Zustand in ein Portal-Ziel, schließt es über eine nicht-modale Ebene und schließt es nach seiner Exit-Animation. Die Implementierung liegt in `src/internal/` und `src/floating/` (der Subpath importiert nur eigene Dateien, `types/` und `internal/`).

| Code | Regel |
| --- | --- |
| F1 | Nichts lauscht im geschlossenen Zustand. `destroy()` hinterlässt keine Listener, Ebenen oder Observer |
| F2 | `open()` verschiebt das Panel in das Portal-Ziel (`"auto"`: die innerste geöffnete Modal-Ebene, die den Anker enthält, sonst `document.body`; `null`: an Ort und Stelle; ein Element: wie angegeben), startet `autoUpdate` und erzeugt eine nicht-modale Ebene. Ein wiederholtes `open()` tut nichts |
| F3 | Escape schließt nur dieses Panel und meldet `escape-key`. `escapeKey: "ignore"` lässt Escape zur darunterliegenden Ebene durch |
| F4 | Ein Klick außerhalb schließt dieses Panel mit `outside-press`. Ein Klick innerhalb des Ankers, des Panels oder von `inside` nicht |
| F5 | `close()` wartet auf die Exit-Animation und setzt das Panel dann an seinen ursprünglichen Platz zurück. Es löst nach der Wiederherstellung auf. Ein zweites `close()` während des Schließens gibt denselben ausstehenden Exit zurück, auch bei Aufruf aus `onOpenChange(false)`; das Warten auf die Animation beginnt nach Rückkehr dieses Callbacks |
| F6 | `open()` während eines Exit bricht die ausstehende Wiederherstellung ab; das Panel bleibt im Portal |
| F7 | `parent` verknüpft ein schwebendes Kind-Panel mit einem Eltern-`FloatingHandle` oder -`LayerHandle`. Schließen oder Freigeben des Elternteils schließt offene Kinder mit `"parent-dismissed"`, und Klicks in einem Kind zählen als innerhalb des Elternteils (E12) |
| F8 | `restoreFocus` stellt den Fokus nach einem Schließen durch Escape oder Klick außerhalb wieder her, oder wenn der Fokus im Panel lag |
| F9 | `destroy()` im geöffneten Zustand gibt alles frei, stellt das Panel wieder her und ruft `onOpenChange` nicht auf |
| F10 | `onOpenChange` wird einmal pro Änderung des Öffnungszustands aufgerufen; ein geschlossenes Panel meldet seinen Grund einmal |
| F11 | `resolvePortalTarget(anchor)` gibt das Ziel zurück, das `"auto"` nutzt: den Inhalt der innersten geöffneten Modal-Ebene, die den Anker enthält, sonst `document.body`; `null` ohne Dokument. Ein Framework rendert hinein und übergibt `portal: null` |

**`/position`, `strategy: "absolute"`.** `offsetParent` benennt ein statisches `body`, `td`, `th` oder `table`, die keine absoluten Kinder enthalten. Diese werden übersprungen; ein nicht positioniertes Document-Element steht für den initialen umschließenden Block (Viewport-Rect plus Seiten-Scroll). Der Seiten-Scroll wird niemals zusätzlich auf ein Body- oder HTML-Rect addiert, da dieses ihn bereits enthält.
