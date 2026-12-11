# BRD — Refactoring des Zealakit Headless-Ökosystems & @zealakit/ui-engine

Nov 23, 2026 · @nqhed

## 1. Dokumentinformationen & Zusammenfassung

| Punkt | Inhalt |
| --- | --- |
| Projekt | Refactoring des Zealakit Headless-Ökosystems rund um `@zealakit/ui-engine` |
| Version | 2.0 (ersetzt BRD 1.1 vom 23.11.2026) |
| Umfang | overlay, omniselect, chrono, datagrid, disclosure, notice, pattern-input, quill (noch nicht initialisiert) |
| Grundlage | Direkte Untersuchung der Repos in `starup-projects` am 23.11.2026 |

Kernentscheidung: `@zealakit/ui-engine` als Schicht 0 aufbauen, extrahiert aus dem Code in `overlay-core` statt neu geschrieben. Der kopierte Code ist noch nicht verifiziert und muss bei der Implementierung an die technische Spezifikation (separates Dokument) angepasst werden, nicht umgekehrt. Alle `*-core` importieren die Engine; kein Core importiert einen anderen Core. Die Engine wird zuerst veröffentlicht, die Repos werden später schrittweise mit Versionskontrolle aktualisiert.

Wesentliche Unterschiede zu BRD 1.1:

- Trennung zweier Probleme: horizontale Abhängigkeiten (sofort lösbar, ohne Engine) und seitenweite Zustandskoordination (erfordert zwingend die Engine).
- Die Engine ist zweigeteilt: ein sehr kleiner, stabiler zustandsbehafteter Kernel; zustandslose Utilities über Subpaths.
- Singleton wird durch `peerDependencies` plus versioniertes `globalThis`-Register gewährleistet, nicht allein durch `peerDependencies`.
- Der Kernel muss vorliegen, bevor quill und die Bridge-Schicht datagrid ↔ quill geschrieben werden, statt auf die Fertigstellung aller Pakete vor der Extraktion zu warten.

## 2. Kontext & aktueller Stand

Jedes Headless-Paket ist ein eigenes pnpm-Workspace-Repo mit `core` und den Adaptern `react`, `vue`, `svelte`, `vanilla`. Die Untersuchung vom 23.11.2026 ergab Folgendes.

| Paket | Version | Core (TS-Zeilen) | Horizontale Abhängigkeit | Hinweise |
| --- | --- | --- | --- | --- |
| overlay | 1.0.1 | \~4.900 | Nein | Besitzt bereits positioning, layer stack, dismissal, focus, scroll-lock, portal, events, animation. `overlay-core` hat `@floating-ui/dom` in `dependencies`. |
| omniselect | 1.0.0-beta.1 | \~2.500 | **Ja**: alle Adapter deklarieren `overlay-*` in `dependencies` | `omniselect-react` re-exportiert den Typ `Placement` von overlay in die öffentliche API. |
| chrono | 1.0.0-beta.1 | \~21.000 | Ja, aber korrekt | Popover nach `chrono-picker-*` ausgelagert, deklariert overlay in `peerDependencies`. Dies ist das Referenzmuster zur Übernahme. |
| datagrid | 0.0.0 / 1.0.0-beta.1 | \~16.000 | Nein | `datagrid-react` implementiert ein eigenes Kontextmenü ohne Registrierung im gemeinsamen Layer Stack. Mit rslib gebaut, abweichend von den übrigen Repos. |
| notice | 1.0.0-beta.1 | \~3.600 | Nein | Hat eigenen announcer, presence, animation, global-state. |
| disclosure | 1.1.0 | \~1.000 (vanilla) | Nein | Kein Core-Paket; Logik liegt im vanilla-Adapter. |
| pattern-input | 1.0.0-beta.1 | \~5.600 | Nein | Spezifische Eingabelogik, wenig Überschneidung mit anderen Paketen. |
| quill | — | — | — | Noch kein Repo in `starup-projects`. |

Bestätigte Code-Duplizierung:

- `global-state.ts` ist in overlay, omniselect, notice und chrono identisch, nur der Namespace des Schlüssels `Symbol.for("@zealakit/<pkg>-core/v1/...")` unterscheidet sich.
- Announcer: 2 Implementierungen (notice, chrono).
- Animation / presence: 4 Implementierungen (overlay, notice, disclosure, omniselect).
- ID-Zähler: ein eigener pro Paket.

Fortschritt `ui-engine`: Das Repo `starup-projects/ui-engine` wurde erstellt und enthält eine Kernel-Kopie aus `overlay-core` (layer, focus, events, lifecycle, scroll-lock, utils, types). Es gibt noch 3 überflüssige Typdateien (`animation`, `positioner`, `positioning`), noch keine Tests, keinen bestätigten sauberen Build, und `package.json` hat noch `private: true`.

## 3. Zu lösende Probleme

Es gibt vier verschiedene Probleme. Nur P2 erfordert tatsächlich eine Engine.

| Code | Problem | Auswirkung | Engine erforderlich? |
| --- | --- | --- | --- |
| P1 | Horizontale Abhängigkeit: omniselect zieht overlay über `dependencies`, legt overlay-Typen in der API offen | Nutzer, die omniselect installieren, ziehen overlay mit; Änderungen an overlay können omniselect brechen | Nein. Muster `chrono-picker` verwenden |
| P2 | Geteilter seitenweiter Zustand: jedes Paket hat eigenen Layer Stack, ID, Announcer wegen unterschiedlicher Namespaces | Beim Verschachteln quill → datagrid → omniselect schließen Esc und Klick außerhalb die falsche Ebene, Fokus leckt | **Ja** |
| P3 | Duplizierter Code (global-state, announcer, animation, id) | Fehler an einer Stelle behoben, an drei vergessen; abweichendes Verhalten zwischen Paketen | Empfohlen |
| P4 | Zero-Dependency-Versprechen verletzt: `overlay-core` nutzt `@floating-ui/dom` | Widerspruch zur Produktaussage | Ja, wenn die Engine Positioning selbst bereitstellt |

Außerdem ist jedes Paket ein eigenes Repo, sodass bei Änderungen an der Engine diese veröffentlicht und anschließend die Version in 6–7 Repos aktualisiert werden muss. Dies ist eine betriebliche Hürde, kein technischer Fehler (siehe Abschnitt 10).

## 4. Ziele

Geschäftsziele:

1. **Installation nach Bedarf:** Nutzer installieren nur `ui-engine` und genau die Pakete, die sie benötigen. Kein Paket zieht ein anderes Komponentenpaket mit.
2. **Komponierbarkeit:** Mehrere Komponenten verschachteln (omniselect in einer datagrid-Zelle, datagrid in einem quill-Dokument), ohne Konflikte bei Tastenkürzeln, Rechtsklick oder Fokus. Dies ist das Wettbewerbsmerkmal von Zealakit.
3. **Konsistente Erfahrung:** Alle Pakete reagieren einheitlich auf Tastatur, Maus, Touch und Screenreader.
4. **Einhalten des Zero-Dependency-Versprechens** in der Laufzeitumgebung des Nutzers.

Technische Ziele:

1. Eine einzige Koordinations-Laufzeit pro Seite, selbst wenn mehrere Engine-Kopien doppelt installiert oder mehrere Frameworks auf derselben Seite gemischt werden.
2. Der Kernel hat eine kleine, sich selten ändernde API; jeder Breaking Change am Kernel ist ein seltenes Ereignis.
3. Nur noch eine Implementierung pro gemeinsam genutztem Verhalten.
4. Schrittweise Migration jedes Repos, ohne bestehende Nutzer ohne Major-Version und Migrationsleitfaden zu brechen.

## 5. Zielarchitektur & Abhängigkeitsregeln

Abhängigkeiten verlaufen nur von oberen zu unteren Schichten. Die Cores importieren die Engine; die Engine enthält und kennt keinen Core.

&#91;eingebetteter Inhalt: Zielarchitektur · 4 Schichten, Abhängigkeiten nur nach unten\]

Verbindliche Regeln, geprüft per Lint oder CI:

1. `ui-engine` importiert kein `@zealakit/*`-Paket.
2. Ein `*-core` darf nur `ui-engine` importieren, keinen anderen `*-core`.
3. Ein Adapter darf nur von seinem eigenen Core abhängen, plus Engine als Peer.
4. Querverbindungen zwischen zwei Komponenten dürfen nur in einem Verbundpaket liegen, und nur als `peerDependencies`.
5. Keine Typen anderer Pakete in die öffentliche API re-exportieren. Gemeinsame Typen (z. B. `Placement`) liegen in der Engine.

## 6. Umfang von ui-engine

Die Engine hat zwei Schichten mit unterschiedlichen Stabilitätszusagen. Der Kernel ist das Protokoll zwischen Paketen und darf sich daher kaum ändern. Utilities dürfen sich schneller weiterentwickeln.

| Modul | Schicht | Entry | Extraktionsquelle | Hauptnutzer |
| --- | --- | --- | --- | --- |
| global-state (versioniertes Register) | Kernel | `@zealakit/ui-engine` | overlay, omniselect, notice, chrono | Alle |
| Layer stack & dismissal (Esc, Klick außerhalb, Ebenenreihenfolge) | Kernel | `@zealakit/ui-engine` | `overlay-core/layer` | overlay, omniselect, datagrid, chrono-picker, quill |
| Focus scope (Containment, Restore, Tastatur/Maus-Unterscheidung) | Kernel | `@zealakit/ui-engine` | `overlay-core/focus` | overlay, omniselect, datagrid, disclosure |
| Scroll lock | Kernel | `@zealakit/ui-engine` | `overlay-core/scroll-lock` | overlay, Dialoge |
| Id | Kernel | `@zealakit/ui-engine` | alle Pakete | Alle |
| Announcer (Live-Region) | Kernel | `@zealakit/ui-engine` | notice, chrono | notice, omniselect, chrono, pattern-input |
| Positioning (Eigenentwicklung, ersetzt `@floating-ui/dom`) | Utility | `/position` | `overlay-core/positioning` | overlay, omniselect, chrono-picker, quill-Toolbar |
| Presence & animation | Utility | `/presence` | overlay, notice, disclosure, omniselect | notice, overlay, disclosure |
| Keyboard: roving focus, typeahead, list nav | Utility | `/keyboard` | omniselect, overlay menu | omniselect, disclosure, chrono |
| Pointer: outside press, primary pointer, long press | Utility | `/pointer` | `overlay-core/events` | datagrid, quill, overlay, ripple |
| Leichtgewichtiger Store (subscribe/notify) | Utility | `/store` | omniselect, chrono | die `*-core` |

Umfang 1.0: Kernel (global-state, layer stack, focus scope, scroll lock, id, announcer) zusammen mit /pointer, /keyboard, /position. /presence und /store folgen nach 1.0 je nach Bedarf; daher erfolgt die Umstellung der Animationen von notice, disclosure und omniselect auf /presence erst mit dem Erscheinen von /presence.

Außerhalb des Umfangs:

- CSS, Farben, Typografie: gehören zu einer künftigen UI-Schicht, noch nicht gebaut und noch ohne offiziellen Namen.
- Paketspezifische Fachlogik: Grid-Navigation von datagrid, Drag-Engine von chrono, Lexer von pattern-input. Erst extrahieren, wenn 2 oder mehr Pakete dieselbe Semantik nutzen.
- Framework-gebundener Code (Hook, Composable, Rune): gehört in den Adapter.
- Overlay-Controller (Tooltip, Kontextmenü, Popover): bleiben in `overlay-core`.

Singleton-Protokoll: Jeder seitenweite Zustand liegt unter dem Schlüssel `Symbol.for("@zealakit/ui-engine/v<N>/<name>")`. Zwei Engine-Kopien mit demselben `v<N>` teilen denselben Zustand. Ändert sich die Zustandsstruktur, wird `N` erhöht; dies darf nur zusammen mit einer Major-Version der Engine erfolgen.

## 7. Änderungen pro Paket

| Paket | Änderungen | Versionsstufe | Breaking für Nutzer? |
| --- | --- | --- | --- |
| ui-engine (neu) | Kernel fertigstellen, Tests schreiben, `private` entfernen, `1.0.0-beta.1` dann `1.0.0` veröffentlichen | 1.0.0-beta.1 → 1.0.0 | Nein (neues Paket) |
| overlay | `overlay-core` importiert Kernel aus der Engine, behält alle alten Exporte per Re-Export; deklariert Engine als Peer; ersetzt danach `@floating-ui/dom` durch `/position` | 1.x minor, dann 2.0 beim Entfernen alter Exporte | Nur beim Wechsel auf 2.0 |
| omniselect | Popover nach `omniselect-popover-*` auslagern (Muster chrono-picker), overlay auf Peer umstellen; Re-Export `Placement` entfernen; Core nutzt Engine für id, announcer, presence, typeahead | 1.0.0 (derzeit Beta) oder 2.0 | **Ja**, Migrationsleitfaden erforderlich |
| chrono | `chrono-core` nutzt Engine für id, announcer, global-state; Picker behält aktuelles Muster | minor | Nein |
| datagrid | Kontextmenü und Zell-Editor registrieren sich in Layer Stack und Focus Scope der Engine; Build-Toolchain an übrige Repos angleichen (nutzt derzeit rslib) | vor 1.0 | Nein (noch instabil) |
| notice | Nutzt announcer, presence, id, global-state der Engine; Fokusregion und Hotkeys nutzen Focus Scope | minor | Nein |
| disclosure | Animation nutzt `/presence`; Abspaltung von `disclosure-core` zur Strukturvereinheitlichung prüfen | minor | Nein |
| pattern-input | Nutzt nur id und announcer der Engine | minor | Nein |
| quill (neu) | Von Grund auf auf der Engine aufgebaut; schwebende Toolbar nutzt `/position`, Menüs nutzen Layer Stack | — | — |
| Editor-Bridge datagrid ↔ quill | Verbundpaket, Peer: `datagrid-*` + `quill-*` + Engine; isoliert Events und synchronisiert Undo/Redo | — | — |

## 8. Zentrale Nutzungsszenarien

**Szenario 1: Installation nach Bedarf.** Nutzer installiert `@zealakit/ui-engine`, `@zealakit/datagrid-react` und `@zealakit/omniselect-react`. Kein Overlay-Paket erscheint in `node_modules`. Für ein schwebendes Dropdown bei omniselect werden zusätzlich `omniselect-popover-react` und `overlay-react` installiert.

**Szenario 2: 3-stufige Verschachtelung quill → datagrid → omniselect.** Nutzer fügt über die Bridge eine Tabelle in das Dokument ein, öffnet per Rechtsklick das Spaltenmenü und öffnet dann omniselect in einer Zelle. Alle registrieren sich im selben Layer Stack und Focus Scope.

1. 1. Esc: schließt die omniselect-Liste, Fokus kehrt zur bearbeiteten Zelle zurück.
2. 2. Esc: beendet den Zellbearbeitungsmodus, Fokus kehrt zur Zelle im Grid zurück.
3. 3. Esc: setzt den Cursor zurück in den quill-Text direkt nach der Tabelle.
4. Klick außerhalb von omniselect, aber noch in der Tabelle: schließt nur die oberste Ebene, beendet nicht den Zellbearbeitungsmodus.
5. Rechtsklick in der Tabelle öffnet das datagrid-Menü, nicht das quill-Menü.

**Szenario 3: Systembenachrichtigungen.** Erscheint ein neuer Toast, koordiniert `/presence` die Ein-/Ausblend-Animation, announcer gibt den Inhalt über die gemeinsame Live-Region aus. Die aktuelle Eingabeposition des Nutzers geht nicht verloren.

**Szenario 4: Framework-Mix oder Doppelinstallation.** Die Seite enthält overlay-react und omniselect-vue (z. B. in Micro-Frontends), oder npm installiert zwei Engine-Kopien aufgrund abweichender Versionsbereiche. Beide teilen weiterhin denselben Layer Stack über das `globalThis`-Register, sofern dasselbe Protokoll `v<N>` verwendet wird.

## 9. Nicht-funktionale Anforderungen

| Code | Anforderung | Prüfmethode |
| --- | --- | --- |
| NFR-1 | Zero-dependency: `ui-engine` hat keine `dependencies` | CI prüft `package.json` der Engine und aller `*-core` |
| NFR-2 | Tree-shake: `sideEffects: false`, jede Utility-Gruppe ist ein Subpath-Export | Test-Bundle importiert nur `/position` und bestätigt, dass weder focus noch announcer mitgezogen werden |
| NFR-3 | Größe des Kernels und jedes Subpaths messen und verfolgen, um ungewöhnliches Wachstum zu erkennen; Release nicht wegen Größe blockieren, Fehlerfreiheit hat Vorrang | `size-budgets.json` nach Muster des chrono-Repos, ausgeführt in CI |
| NFR-4 | Framework-agnostic: kein Import von React, Vue, Svelte; läuft in Tauri/Electron-Webviews | Lint blockiert Imports; Vanilla-Beispiel läuft im Webview |
| NFR-5 | SSR-safe: berührt beim Import nicht `window`/`document` | Import-Test in Node ohne DOM |
| NFR-6 | Performance: globale Listener (keydown, pointerdown) werden einmal für die gesamte Seite registriert, nicht pro Ebene | Bestehender datagrid-Benchmark verlangsamt sich nach Umstellung auf die Engine nicht |
| NFR-7 | Unabhängige Tests: jede Kernel-Regel hat Unit-Tests mit happy-dom; verschachtelte Szenarien haben E2E-Tests in echten Browsern | Tests aus `overlay-core/tests` übernommen; E2E mit Playwright (datagrid hat bereits Konfiguration) |
| NFR-8 | Barrierefreiheit: entspricht den WAI-ARIA-APG-Mustern für dialog, menu, listbox, grid | Manuelle Prüfung mit VoiceOver und NVDA für Szenario 2 und 3 |

## 10. Versionierung, Kompatibilität & Migration

Grundsatz: Engine zuerst veröffentlichen, andere Repos danach anpassen. Noch nicht aktualisierte Repos laufen weiterhin mit der alten veröffentlichten Version, sodass bestehende Nutzer nicht betroffen sind, bis sie aktiv die Version anheben.

1. **Engine-Deklaration:** Jeder Adapter und jedes Verbundpaket deklariert `@zealakit/ui-engine` in `peerDependencies` (Bereich `^1`) und `devDependencies`. Die Engine darf nicht in den Adapter gebundelt werden.
2. **Nicht-brechende Umstellung (minor):** Das Paket stellt auf die Engine um, behält aber alle alten öffentlichen Exporte per Re-Export bei. Alte Exporte werden mit `@deprecated` markiert und erst in der nächsten Major-Version entfernt.
3. **Breaking (major):** Entfernen horizontaler Abhängigkeiten (omniselect → overlay), Entfernen offengelegter Typen oder Entfernen alter Exporte. Jede Major-Version enthält einen Migrationsleitfaden in README und CHANGELOG.
4. **Neue Peer ist ebenfalls breaking:** Nutzer müssen die Engine selbst installieren. Wird eine Peer in einer Minor-Version eingeführt, muss zur Laufzeit bei fehlender Engine eine klare Warnung samt Installationsanleitung erscheinen.
5. **Engine 1.0.0-beta:** Phase mit noch nicht eingefrorener API. Nur overlay testet zuerst. Sobald der Kernel sich in overlay, omniselect und datagrid bewährt hat, wird `1.0.0` festgeschrieben.
6. **Protokoll `v<N>`:** Getrennt vom Semver des Pakets. Wird nur erhöht, wenn sich die gemeinsame Zustandsstruktur ändert, und geht immer mit einer Major-Version der Engine einher.
7. **Veröffentlichung:** Changesets zur Erfassung von Änderungen und Versionssynchronisation nutzen, da jedes Paket ein eigenes Repo ist.

Während der Entwicklung können konsumierende Repos per `link:` oder `pnpm link` auf die lokale Engine verweisen. Vor dem Release muss auf die veröffentlichte Version zurückgestellt werden.

## 11. Umsetzungs-Roadmap

Änderung gegenüber BRD 1.1: Der Kernel wird zuerst gebaut, quill und Bridge zuletzt. Die Roadmap hat keine festen Daten; jede Phase startet erst nach Passieren des vorherigen Gates.

&#91;eingebetteter Inhalt: Roadmap · 5 Phasen, 3 Kontroll-Gates\]

Entwicklung anderer Bibliotheken pausieren, bis ui-engine veröffentlicht ist, um Kontextverlust zu vermeiden. Nach dem Release die gesamte Headless-UI wieder aufnehmen. Das Entfernen der horizontalen Abhängigkeit (omniselect → overlay) liegt in Phase 2, da ein früherer Zeitpunkt Apps brechen würde.

## 12. Risiken & Gegenmaßnahmen

| Risiko | Auswirkung | Gegenmaßnahme |
| --- | --- | --- |
| Engine bläht sich zum „God Package“ auf | Jeder Breaking Change erzwingt Major-Update im gesamten Ökosystem | Kernel und Utilities trennen; erst in die Engine ziehen, wenn mindestens 2 Pakete dieselbe Semantik nutzen; Kernel-API vor 1.0 prüfen |
| Doppelte Engine-Kopien in `node_modules` | Zwei Layer Stacks, Esc schließt falsche Ebene | Peer `^1` plus versioniertes `globalThis`-Register (Szenario 4) |
| Bestehende Nutzer beim Aufteilen von omniselect brechen | Fehler wegen fehlender Module, Verlust des Typs `Placement` | Major veröffentlichen oder Beta-Status nutzen; Migrationsleitfaden; deprecated Re-Exports eine Version lang behalten |
| Neuimplementierung von positioning statt `@floating-ui/dom` verursacht Positionierungsfehler | Popover verrutscht, falsches Flippen am Rand | Nach dem Kernel umsetzen; Vergleichstests gegen floating-ui auf derselben Testsuite vor dem Austausch |
| Getrennte Repos verlangsamen parallele Entwicklung von Engine und Konsumenten | Ständiges Veröffentlichen und Version-Bumping, leicht abweichende Versionen | Getrennte Repos in der Org beibehalten (beschlossen, kein Monorepo); bei paralleler Entwicklung `pnpm link` nutzen |
| Abweichende Semantik zwischen Duplikaten (z. B. 4 Animations-Implementierungen) | Nach Zusammenführung ändert sich Paketverhalten unbemerkt | Verhaltenstests für jede Implementierung vor dem Zusammenführen schreiben; paketweise zusammenführen, nicht alles auf einmal |
| quill und Bridge werden vor Kernel-Stabilisierung geschrieben | Weitere eigene Layer-/Focus-Implementierung, die später zusammengeführt werden muss | Blockieren: quill startet erst nach Meilenstein G1 (Abschnitt 11) |
| Ein-Personen-Ressource, viele Repos | Verzögerter Fortschritt, Gefahr des Abbruchs mittendrin | Jede Phase liefert bei Stopp eigenständigen Mehrwert; overlay, omniselect, datagrid priorisieren |

## 13. Abnahmekriterien

- [ ] Kein `*-core` oder Adapter hat ein anderes Komponentenpaket in `dependencies`. Querverbindungen liegen nur in Verbundpaketen als Peer.
- [ ] Installation von datagrid-react + omniselect-react in einem leeren Projekt: `node_modules` enthält genau ein `@zealakit/ui-engine` und kein overlay-Paket.
- [ ] `ui-engine` und alle `*-core` haben leere `dependencies` (einschließlich Entfernen von `@floating-ui/dom`).
- [ ] Keine `global-state.ts`-Dateien oder eigene Announcer mehr in den Paketen; alle seitenweiten Zustandsschlüssel liegen unter dem Namespace `@zealakit/ui-engine/v<N>`.
- [ ] E2E Szenario 2 bestanden auf Chromium, Firefox, WebKit: 3-mal Esc schließt in korrekter Reihenfolge, Klick außerhalb schließt nur oberste Ebene, Rechtsklick öffnet korrektes Menü.
- [ ] E2E Szenario 4 bestanden: overlay-react und omniselect-vue auf derselben Seite teilen denselben Layer Stack.
- [ ] Größe jedes Entry gemessen und dokumentiert (blockiert Release nicht); datagrid-Benchmark wird nicht langsamer.
- [ ] Jede Major-Version hat einen Migrationsleitfaden; Nutzer von Minor-Versionen müssen keinen Code ändern.

## 14. Design-Entscheidungen

| Frage | Optionen | Vorschlag |
| --- | --- | --- |
| Repo-Organisation | Ein eigenes Repo pro Paket in der Org zealakit (beschlossen). Monorepo verworfen | Getrennte Repos beibehalten; minimale Engine, über npm geteilt. Beschlossen |
| Positioning | `@floating-ui/dom` behalten / Selbst schreiben in `/position` | Selbst schreiben in /position für Zero-Dependency; gehört zu 1.0, overlay muss @floating-ui/dom vor Engine 1.0 entfernen. Beschlossen |
| Aufteilung von omniselect | Neue Major / `1.0.0-beta`-Status nutzen | In Phase 2 nach Engine-Release umsetzen; falls omniselect noch Beta ist, in 1.0.0 aufnehmen |
| Größenbudget für Kernel und Subpaths | Messen und verfolgen; Release nicht wegen Größe blockieren | Nach sauberem Build messen, in README dokumentieren; Qualität und Fehlerarmut haben Vorrang vor Größe. Beschlossen |
| Hat disclosure ein eigenes Core-Paket? | Logik in vanilla belassen / `disclosure-core` abspalten | Abspalten, damit alle Pakete dieselbe Struktur haben |
| Benennung | `ui-engine` (BRD) / `client engine` (altes Diagramm) | Einheitlich `@zealakit/ui-engine` |
| Build-Toolchain | tsc (meiste Repos) / rslib (datagrid) | Einheitliches Verfahren, Entscheidung bei Aktualisierung jedes Repos |
| Hintergrund-Inert für Modal | In overlay / In der Engine | In overlay belassen (interne Referenzzählung), nur für modale Ebenen angewandt; in die Engine verschieben, sobald ein zweites Paket Modal benötigt. Beschlossen |
| Parallele Overlays (nicht-modal) | Standardmäßig wie Modal / Einzelne Verhalten abschaltbar | Sicherer Standard; Entwickler schaltet Optionen pro Ebene einzeln ab (modal, outsidePress, escapeKey). Details in der technischen Spezifikation Abschnitt 4. Beschlossen |
| API-Konventionen | type oder interface; Funktionsnamen; ID-Präfix | type verwenden, kein interface; ressourcenerzeugende Funktionen mit create\* benennen; IDs mit Präfix zealakit-. Details in der technischen Spezifikation. Beschlossen |
