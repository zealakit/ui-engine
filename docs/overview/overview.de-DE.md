# @zealakit/ui-engine

[English](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.en-US.md) | [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.vi-VN.md) | [中文](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.zh-CN.md) | [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ru-RU.md) | [Español](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.es-ES.md) | [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ja-JP.md) | [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.lo-LA.md) | [Français](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.fr-FR.md) | [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.de-DE.md)

![Zealakit UI Engine cover](https://github.com/zealakit/ui-engine/blob/main/assets/images/ui-engine-cover.jpg?raw=true)

Framework-unabhängiger Kernel, den sich alle Zealakit-UI-Pakete teilen: eine seitenweite Runtime, die Layer-Dismissal, Focus Scopes, Scroll Locking und IDs für jede Instanz der Engine auf der Seite koordiniert. Keine Laufzeitabhängigkeiten, keine Framework-Runtime, kein Styling.

Status: **`1.0.0-beta.3` — Beta-Vorabversion; APIs können sich bis `1.0.0` ändern.** Die technische Spezifikation und die während der Implementierung getroffenen Entscheidungen liegen in [`docs/specs/`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/).

> **Note**
> `@zealakit/ui-engine` ist ein framework-unabhängiger Kernel und eine Sammlung von Hilfsfunktionen für Overlays, Menüs und andere geschichtete Oberflächen. Es ist keine Komponentenbibliothek: Es enthält keine Komponenten, kein CSS und keine Framework-Adapter. Installiere es einmal pro Seite; Zealakit-Pakete nutzen es als Peer Dependency.

## API reference

Starte mit dem [Integrationsleitfaden](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.de-DE.md) und dem [Agent Skill](https://github.com/zealakit/ui-engine/blob/main/skills/ui-engine.md). Jeder öffentliche Export trägt TSDoc und wird in API-Berichten unter [`etc/ui-engine.api.md`](https://github.com/zealakit/ui-engine/blob/main/etc/ui-engine.api.md) verfolgt (ein Bericht pro Subpath). Der seitenweite Vertrag zwischen Engine-Instanzen ist in [`docs/specs/protocol-v1/protocol-v1.de-DE.md`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.de-DE.md) festgehalten.

Öffentliche Einstiegspunkte: `@zealakit/ui-engine`, `/pointer`, `/keyboard`, `/position`, `/floating`, `/presence`, `/drag` und `/clipboard`. Der Einstieg `@zealakit/ui-engine/internal` ist ausschließlich für Zealakit-Pakete gedacht: Er hat kein SemVer-Versprechen und wird hier nicht dokumentiert. Er ändert sich nur in einem **Minor**-Release der Engine, niemals in einem Patch, und ein importierendes Paket deklariert die Peer Dependency als `~<minor>` (während der Beta: exakt `1.0.0-beta.3`).

## Install

Installiere die Engine in einer Anwendung einmal neben den verwendeten Zealakit-Paketen:

```bash
npm install @zealakit/ui-engine @zealakit/overlay-react
```

Deklariere sie in einem konsumierenden Paket als Peer- **und** Dev-Dependency und niemals als reguläre Dependency:

```json
{
  "peerDependencies": { "@zealakit/ui-engine": "^1.0.0-beta.3", "react": "^18.0.0 || ^19.0.0" },
  "devDependencies": { "@zealakit/ui-engine": "^1.0.0-beta.3" }
}
```

Die Anwendung besitzt die einzige installierte Kopie. Kein Paket darf die Engine in `dependencies` aufnehmen oder in sein eigenes `dist` bündeln. Halte maximal eine Kopie installiert; siehe den nächsten Abschnitt.

## One engine per page

Seitenweiter Zustand liegt auf `globalThis` unter versionierten `Symbol.for`-Schlüsseln, nicht in Modulvariablen. Zwei Kopien der Engine (doppelte Installationen, zwei Micro-Frontends) teilen sich daher einen Layer-Stack, einen Focus-Stack, einen Scroll-Lock-Zähler und einen ID-Zähler.

Das `v1` in jedem Schlüssel ist die **Protokoll**-Version. Kopien mit demselben Protokoll teilen sich den Zustand; die Zustandsstruktur erhält ausschließlich optionale Felder hinzu. Eine Protokollerhöhung erfolgt nur bei einem Major-Release der Engine; danach sehen sich alte und neue Version nicht mehr. Teilen sich zwei Engine-Versionen `v1`, warnt die Engine einmalig in der Entwicklung, damit gemischte Installationen leicht auffallen.

## Trust model

Seitenweiter Zustand unter `Symbol.for("@zealakit/ui-engine/v1/...")` ist für jedes Skript derselben Origin beschreibbar. Die Validatoren schützen die Engine vor fehlenden oder fehlerhaften Strukturen — einschließlich Zustand von einer anderen Kopie oder veralteten Version — nicht vor feindlichem Code. Das Protokoll setzt daher voraus, dass Code derselben Origin vertrauenswürdig ist; führe keine nicht vertrauenswürdigen Skripte auf derselben Origin aus.

## API overview

Alles Folgende wird aus dem Paket-Root exportiert, mit TSDoc und Beispielen in den Typdeklarationen.

```ts
import {
  announce,
  clearAnnouncements,
  createFocusScope,
  createId,
  createLayer,
  createModalBackground,
  createRegion,
  createScrollLock,
  focusElement,
  getFocusableElements,
  getModality,
  getOwningRegion,
  getTopLayer,
  isFocusable,
  subscribeLayers,
  subscribeModality,
} from "@zealakit/ui-engine";
```

### Layer stack

Jede schwebende Oberfläche — Popover, Menü, Dialog, eine bearbeitete Tabellenzelle — registriert einen Layer auf einem einzigen seitenweiten Stack. Nur der Stack entscheidet, was Escape und Klicks außerhalb schließen, sodass Komponenten niemals eigene `document`-Listener registrieren.

```ts
const layer = createLayer({
  element: () => panel,       // resolved lazily; the panel may mount later
  inside: [trigger],          // the trigger counts as "inside" (E4)
  parent: parentMenuLayer,    // logical parent, also when portaled (E12)
  onDismiss: (reason, event) => {
    closePanel(reason);
    layer.release();
  },
});

// on unmount, close, or cleanup
layer.release();
```

`onDismiss` ist das einzige Signal: Die Engine schließt niemals selbstständig einen Layer (§4 Regel 5). Escape schließt höchstens einen Layer pro Tastendruck; ein Klick außerhalb kann mehrere schließen und stoppt am Layer unter dem Zeiger oder an einem modalen Layer.

Dismissal-Optionen und das Rezept für ein paralleles (nicht-modales) Overlay:

| Option | Default | Parallel overlay |
| --- | --- | --- |
| `modal` | `false` (dialogs pass `true`) | `false` |
| Background inert | Aufgabe des Overlays, folgt `modal` | nicht zutreffend |
| `trap` im verknüpften Focus Scope | `false`; Dialoge aktivieren es | `false` |
| `dismiss.outsidePress` | `true` | `false` |
| `dismiss.escapeKey` | `true` | `"ignore"` (oder `true` zum Schließen per Escape) |
| `dismiss.focusOutside` | `false` | `false` |

Drei Regeln verhindern, dass parallele Overlays andere Layer stören: `escapeKey: false` verschluckt Escape (E1), während `"ignore"` es nach unten durchreicht (E15); `outsidePress: false` wird übersprungen und bildet keinen Stopppunkt (E16); ein über einem parallelen Overlay geöffneter Modal sperrt dieses (E17).

### Layer stack recipes

Drei Muster decken die meisten Anwendungsfälle ab: eine am Editor verankerte Werkzeugleiste, ein Drag als temporärer Layer und ein Panel im nativen Top-Layer des Browsers. Zealakit-Pakete nutzen einen internen Gesture Claim, sodass immer nur ein Drag pro Seite läuft.

```ts
// 1. Toolbar: presses inside the editor are inside the toolbar's layer.
createLayer({
  element: toolbar,
  inside: [editorRoot],
  dismiss: {
    outsidePress: (event) => !editorRoot.contains(event.target as Node),
  },
  onDismiss: () => toolbarLayer.release(),
});

// 2. Drag as a temporary layer: Escape cancels, outside presses do not.
const dragLayer = createLayer({
  element: () => null,
  dismiss: { outsidePress: false, escapeKey: true },
  onDismiss: () => cancelDrag(),
});

// 3. Native top layer: `popover="manual"` avoids competing light dismiss.
panel.setAttribute("popover", "manual");
panel.showPopover();
```

### Focus scope

Ein Focus Scope setzt den Fokus bei Aktivierung hinein, fängt optional Tab ab (Focus Trap) und stellt den Fokus bei Deaktivierung wieder her.

```ts
const unlock = createScrollLock();

const scope = createFocusScope({
  container: dialog,
  trap: true,
  initialFocus: "first",
  returnFocus: true,
});

scope.activate();   // pauses the scope below and focuses the first tabbable element
// ...
scope.deactivate(); // resumes the scope below and returns focus (E9 fallbacks)
unlock();
```

Die Fokusrückgabe wird übersprungen, wenn der Benutzer den Scope bereits verlassen hat (§5 Regel 3). `getModality()` meldet die letzte Eingabeart (`"keyboard"`, `"pointer"`, `"virtual"`) für Focus-Ring-Styling; `subscribeModality` beobachtet Änderungen.

`createRegion({ element, parent, label })` und `getOwningRegion(target)` registrieren F6-Landmark-Regionen über den Root-Einstieg (`D30`).

### Scroll lock

```ts
const unlock = createScrollLock();
unlock(); // idempotent; the page unlocks when the last lock is released
```

Seitenweit und über Engine-Instanzen hinweg referenzgezählt: Die erste Sperre blendet Overflow auf `documentElement` aus und gleicht die Scrollbar aus; die letzte Freigabe stellt die exakten vorherigen Inline-Werte für `overflow` und `padding-right` (inklusive `!important`) wieder her.

`createModalBackground(roots, { exempt })` ist ebenfalls pro Dokument referenzgezählt (`E48`), setzt nicht ausgenommene `body`-Geschwister auf `inert` und `aria-hidden="true"`, bewahrt Live-Regionen und stellt beim Aufräumen vorherige Attribute wieder her.

### Ids

```ts
input.id = createId("field");   // "zealakit-field-1", page-unique
```

### Announcements

```ts
import { announce, clearAnnouncements } from "@zealakit/ui-engine";

announce("Settings saved");
announce("Upload failed", { politeness: "assertive", clearAfterMs: 10000 });

clearAnnouncements(); // both regions, no timers left behind
```

Ein Paar visuell verborgener Live-Regionen wird träge für die gesamte Seite erstellt und von jeder Engine-Instanz geteilt. Nachrichten werden ausschließlich über `textContent` geschrieben (Markup wird nie interpretiert), eine identische Nachricht wird geleert und im nächsten Frame erneut geschrieben, um wieder vorgelesen zu werden, und die Region leert sich standardmäßig nach 7 Sekunden selbst (D10). `announce` verschiebt niemals den Fokus; verwende echte Komponenten für interaktive Inhalte. Bekannte Einschränkung: Einige Screenreader ignorieren Live-Regionen außerhalb eines `aria-modal`-Dialogs (im Browser-Testplan manuell geprüft).

### Pointer utilities (`/pointer`)

```ts
import {
  createLongPress,
  isPointerInside,
  isPrimaryPointer,
  onContextMenu,
} from "@zealakit/ui-engine/pointer";

const stopPress = createLongPress(cell, {
  onLongPress: (event) => openMenuAt(event.clientX, event.clientY),
});

const stopMenu = onContextMenu(grid, ({ clientX, clientY, pointerType }) => {
  openMenu({ x: clientX, y: clientY, source: pointerType });
});

stopPress();
stopMenu();
```

`/pointer` ist zustandslos: Es fügt Listener pro Element hinzu und gibt eine Aufräumfunktion zurück. Long Press nutzt standardmäßig 500 ms und 10 px Bewegung, nur für Touch und Stift. `onContextMenu` vereinheitlicht Rechtsklick, die ContextMenu-Taste / Shift+F10 (Elementmitte) und Touch-Long-Press (iOS Safari) und unterdrückt das Browsermenü.

### Keyboard utilities (`/keyboard`)

```ts
import { createRovingFocus, createTypeahead } from "@zealakit/ui-engine/keyboard";

const getItems = () => [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')];

const roving = createRovingFocus({ container: menu, items: getItems });

const typeahead = createTypeahead({
  items: getItems,
  getActiveIndex: () => getItems().indexOf(document.activeElement as HTMLElement),
  onMatch: (item) => item.focus(),
});

menu.addEventListener("keydown", (event) => {
  if (typeahead.handleKeyDown(event)) event.preventDefault();
});
```

`createRovingFocus` hält exakt ein Element per Tab erreichbar, bewegt den Fokus mit Pfeiltasten (ausrichtungs- und RTL-bewusst), springt am Ende um, unterstützt Home/End und überspringt deaktivierte Elemente. `createTypeahead` ist ein 500-ms-Suchpuffer ohne eigene Listener (übergib ihm jedes `keydown`), startet nach dem aktiven Element mit Umbruch, wechselt bei wiederholten Zeichen durch und vergleicht ohne Berücksichtigung von Groß-/Kleinschreibung und Akzenten, einschließlich des vietnamesischen `đ` (`"dau"` findet `"Đậu"`). Leerzeichen setzen eine Suche fort, starten aber niemals eine neue.

Beide Helfer bieten zudem einen **Index-Modus** für virtualisierte Listen, in denen nur ein Ausschnitt der Elemente gerendert ist: Übergib `count` + `getItemAt` (und optional `ensureRendered`) an `createRovingFocus` oder `count` + `getTextAt` an `createTypeahead`. Bewegung und Typeahead arbeiten dann auf logischen Indizes, rendern ein Element vor dem Fokussieren und scannen nie mehr als `count` Elemente pro Tastendruck. Beide Modi bilden eine diskriminierte Union, sodass das Mischen von `items` und `count` nicht kompiliert.

`createCompositionGuard(element, { onStart, onUpdate, onEnd })` verfolgt die IME-Komposition eines Eingabefelds: `composing`, die markierten `data` sowie `justEnded(event)`, das nach `compositionend` für den Rest des Tasks `true` bleibt, damit Safaris bestätigendes Enter nicht als Befehl gewertet wird. `isImeComposing` wird erneut exportiert, sodass jeder Handler dieselbe Definition teilt (`isComposing || keyCode === 229`).

`createActiveDescendant(options)` steuert `aria-activedescendant`-Navigation, während der DOM-Fokus auf `container` bleibt (`E43`), unterstützt asynchrones `ensureRendered` mit Abbruch veralteter Züge (`E27`) sowie nächstgelegenes Scrollen in den Sichtbereich (`E44`) und ignoriert IME-Komposition (`E45`).

`parseShortcut` / `matchShortcut` (`E46`) bieten plattformübergreifendes (`Mod`) und layoutunabhängiges (`event.code`) Shortcut-Matching unter Herausfilterung von AltGr, Dead Keys und IME-Komposition. `createSeparatorKeys` / `handleSeparatorKey` (`E47`) setzen die WAI-ARIA-Window-Splitter-Tastaturnavigation mit RTL-Unterstützung und `aria-value*`-Aktualisierungen um.

### Positioning (`/position`)

```ts
import { autoUpdate, computePosition } from "@zealakit/ui-engine/position";

const update = () => {
  const { x, y, placement } = computePosition(trigger, panel, {
    placement: "bottom-start",
    offset: 8,
    flip: true,
    shift: true,
  });
  panel.style.transform = `translate(${x}px, ${y}px)`;
  panel.dataset.side = placement.split("-")[0];
};

const stop = autoUpdate(trigger, panel, update);
stop();
```

`computePosition` ist synchron (D19) und liefert `x`, `y`, das finale `placement`, `strategy`, gemessene `rects` und das angewendete `shift`. Placements sind die 12 Werte von floating-ui mit RTL-fähiger Ausrichtung; Optionen sind `offset` (`number | { mainAxis, crossAxis, alignmentAxis }`), `flip`, `shift`, `padding`, `boundary` und `strategy`. Es gibt kein Middleware-Array:

| `@floating-ui/dom` | `@zealakit/ui-engine/position` |
| --- | --- |
| `computePosition(ref, el, { middleware: [offset(8), flip(), shift()] })` | `computePosition(ref, el, { offset: 8, flip: true, shift: true })` |
| `autoUpdate(ref, el, update)` | `autoUpdate(ref, el, update)` |
| `middlewareData.arrow` / custom arrow middleware | aus `result.rects` und `result.shift` berechnen (D11) |

`autoUpdate` verwaltet Listener und Observer pro Instanz (D20), fasst Aktualisierungen auf eine pro Frame zusammen und entfernt beim Aufräumen alles. Die eigene Parity-Testsuite der Engine vergleicht sie mit `@floating-ui/dom` in Chromium, Firefox und WebKit.

### Floating (`/floating`)

```ts
import { createFloating } from "@zealakit/ui-engine/floating";

const floating = createFloating({
  anchor: trigger,
  floating: () => panel,
  placement: "bottom-start",
  offset: 8,
  flip: true,
  shift: true,
  portal: "auto",
  inside: [trigger],
  onOpenChange: (open) => {
    panel.hidden = !open;
  },
});

floating.open();
```

`createFloating` verbindet Positionierung, `autoUpdate`, Portal-Zielauflösung (`resolvePortalTarget`), Layer-Dismissal und optionales Focus Trapping in einem Handle (`open()`, `close()`, `setOptions()`, `destroy()`). Nutze `portal: "auto"`, damit innerhalb eines modalen Dialogs geöffnete Popover außerhalb `inert`-Vorfahren bleiben.

### Presence (`/presence`)

```ts
import { createPresence, waitForExit } from "@zealakit/ui-engine/presence";

const presence = createPresence(panel, { onExitComplete: () => panel.remove() });
panel.dataset.state = "closed";
presence.exit();
```

`waitForExit(el, { timeout?, subtree? })` löst auf, sobald endliche CSS/WAAPI-Animationen des Elements enden: sofort, wenn nichts animiert (E32), und erst nach dem Sicherheits-`timeout`, wenn Animationen nie enden (E33). `createPresence` umschließt dies mit `exit()`, `cancel()` (kein Abschluss nach Abbruch, E34) und `destroy()`. Der Standard-Timeout beträgt 1000 ms; notice übergibt 10000 ms für längere Toasts. `prefers-reduced-motion` liegt in der Entscheidung des Pakets: presence wartet auf tatsächlich laufende Animationen und löst sofort auf, wenn das Paket die Animation entfernt hat (E36). `/presence` exportiert auch die von Komponenten geteilten Timing-Typen (`AnimationTimingFunction`, `AnimationEasing`, `AnimationTiming`, `ResolvedAnimationTiming`): nur Typen, wobei jede Komponente ihre eigenen Standardwerte behält (E37).

### Drag (`/drag`)

```ts
import { createDragSession, getDropZone } from "@zealakit/ui-engine/drag";

const session = createDragSession(handle, {
  handleOwner: "my-widget",
  cursor: "grabbing",
  onMove: ({ delta }) => moveBy(delta.x, delta.y),
});
```

`createDragSession` beansprucht die seitenweite Geste am Schwellenwert vor dem Setzen des Pointer Capture (E23), respektiert fremde Besitzer von `data-zealakit-gesture-handle` (E25), bricht bei nativem `dragstart` (E26) oder Escape über einen temporären Layer ab, erwirbt den Interaction Lock, bündelt Bewegungen und optionale `createAutoScroll`-Aktualisierungen in einer `requestAnimationFrame`-Schleife (NP9) und unterdrückt den nachfolgenden `click`. Exportiert außerdem `clampPoint`, `snapToStep`, `snapToGrid` und `getDropZone`.

### Clipboard (`/clipboard`)

```ts
import { isSafeUrlScheme, readDataTransfer } from "@zealakit/ui-engine/clipboard";

const payload = readDataTransfer(event.clipboardData);
const safe = isSafeUrlScheme(payload.uriList[0] ?? "");
```

`readDataTransfer` extrahiert rohe `files`, `text`, `html`, `uriList` (`parseUriList`) und eigene MIME-Werte, ohne jemals HTML ins DOM zu parsen (`E49`, `NS8`), während `isSafeUrlScheme` verschleierte `javascript:`-, `vbscript:`- und Nicht-Bild-`data:`-URLs blockiert (`E50`, `NS9`).

## Server rendering

Der Import des Pakets hat keine Nebeneffekte: Weder `window`, `document`, Listener noch Timer werden vor einem API-Aufruf berührt. Seitenzustand wird träge angelegt und hält im Ruhezustand keine DOM-Referenzen.

`createId` nutzt einen seitenweiten Zähler und garantiert **nicht** denselben Wert auf Server und Client. Nutze bei SSR den Mechanismus des Frameworks (z. B. `useId` in React) für Markup und reserviere `createId` für reinen Client- oder Vanilla-Code.

## Browser support

Baseline „widely available“. Die Release-Matrix führt echte Browsertests auf Chromium, Firefox und WebKit sowie Unit-Tests unter Node mit `happy-dom` aus; siehe `docs/specs/` und die CI-Workflows.

## Security

- Kein `innerHTML`, `outerHTML` oder `insertAdjacentHTML`; Inhalte werden über DOM-Knoten und `textContent` geschrieben.
- Kein `eval`, `new Function`, keine injizierten `<style>`-Elemente und kein `setAttribute("style")`. Stile werden über das CSSOM (`element.style.setProperty`) gesetzt, sodass eine strikte CSP kein `unsafe-inline` benötigt und Trusted Types unberührt bleiben.
- Nichts Sensibles wird auf `globalThis` gespeichert: Jedes Skript auf der Seite kann `Symbol.for`-Schlüssel lesen.

## Size

Minifizierte Bytes pro Einstiegspunkt, gemessen mit `pnpm size` (inklusive gzip/brotli). Die Größe wird gemeldet, nicht erzwungen; ein Release wird dadurch nie blockiert.

| Entry | Minified (bytes) | gzip (bytes) | brotli (bytes) |
| --- | ---: | ---: | ---: |
| `createId` | 878 | 497 | 433 |
| `createLayer` | 7,419 | 2,748 | 2,481 |
| `createFocusScope` | 12,575 | 4,154 | 3,746 |
| `createScrollLock` | 2,183 | 966 | 851 |
| `announce` | 2,568 | 1,115 | 991 |
| full root entry | 20,316 | 6,488 | 5,845 |

## License

MIT
