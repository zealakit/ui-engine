# @zealakit/ui-engine

[English](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.en-US.md) | [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.vi-VN.md) | [中文](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.zh-CN.md) | [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ru-RU.md) | [Español](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.es-ES.md) | [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ja-JP.md) | [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.lo-LA.md) | [Français](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.fr-FR.md) | [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.de-DE.md)

![Zealakit UI Engine cover](https://github.com/zealakit/ui-engine/blob/main/assets/images/ui-engine-cover.jpg?raw=true)

Noyau agnostique du framework partagé par les paquets Zealakit UI : un runtime unique à l’échelle de la page qui coordonne la fermeture des couches (layer dismissal), les focus scopes, le verrouillage du défilement (scroll locking) et les identifiants pour chaque copie du moteur sur la page. Zéro dépendance à l’exécution, aucun runtime de framework, aucun style.

Statut : **`1.0.0-beta.3` — préversion bêta ; les API peuvent changer jusqu’à `1.0.0`.** La spécification technique et les décisions prises lors de l’implémentation se trouvent dans [`docs/specs/`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/).

> **Note**
> `@zealakit/ui-engine` est un noyau agnostique du framework et un ensemble d’utilitaires pour construire des overlays, des menus et d’autres interfaces en couches. Ce n’est pas une bibliothèque de composants : il ne fournit aucun composant, aucun CSS et aucun adaptateur de framework. Installez-le une seule fois par page ; les paquets Zealakit l’utilisent comme peer dependency.

## API reference

Commencez par le [Guide d’intégration](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.fr-FR.md) et l’[Agent Skill](https://github.com/zealakit/ui-engine/blob/main/skills/ui-engine.md). Chaque export public dispose de TSDoc et est suivi dans les rapports d’API sous [`etc/ui-engine.api.md`](https://github.com/zealakit/ui-engine/blob/main/etc/ui-engine.api.md) (avec un rapport par sous-chemin). Le contrat global de page entre copies du moteur est décrit dans [`docs/specs/protocol-v1/protocol-v1.fr-FR.md`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.fr-FR.md).

Points d’entrée publics : `@zealakit/ui-engine`, `/pointer`, `/keyboard`, `/position`, `/floating`, `/presence`, `/drag` et `/clipboard`. L’entrée `@zealakit/ui-engine/internal` est réservée aux paquets Zealakit : elle n’offre aucune promesse SemVer et n’est pas documentée ici. Elle ne change que dans une version **minor** du moteur, jamais dans un patch, et un paquet qui l’importe déclare la peer dependency en `~<minor>` (pendant la bêta : exactement `1.0.0-beta.3`).

## Install

Dans une application, installez le moteur une seule fois à côté des paquets Zealakit qu’il alimente :

```bash
npm install @zealakit/ui-engine @zealakit/overlay-react
```

Dans un paquet qui consomme le moteur, déclarez-le en peer **et** dev dependency, et jamais en dépendance classique :

```json
{
  "peerDependencies": { "@zealakit/ui-engine": "^1.0.0-beta.3", "react": "^18.0.0 || ^19.0.0" },
  "devDependencies": { "@zealakit/ui-engine": "^1.0.0-beta.3" }
}
```

L’application possède l’unique copie installée. Aucun paquet ne doit placer le moteur dans `dependencies` ni l’embarquer dans son propre `dist`. Conservez au plus une copie installée ; voir la section suivante.

## One engine per page

L’état global de la page réside sur `globalThis` sous des clés `Symbol.for` versionnées, et non dans des variables de module. Deux copies du moteur (installations dupliquées, deux micro-frontends) partagent donc une seule pile de couches, une pile de focus, un compteur de verrouillage de défilement et un compteur d’identifiants.

Le `v1` dans chaque clé correspond à la version du **protocole**. Les copies partageant un protocole partagent aussi l’état ; la forme de l’état ne gagne jamais que des champs optionnels. Une incrémentation de protocole n’intervient qu’avec une version majeure du moteur, moment auquel l’ancienne et la nouvelle version cessent de se voir. Si deux versions du moteur partagent `v1`, le moteur émet un avertissement unique en développement afin de repérer facilement une installation mixte.

## Trust model

L’état global de la page sous `Symbol.for("@zealakit/ui-engine/v1/...")` est accessible en écriture par tout script de la même origine. Les validateurs protègent le moteur contre les formes manquantes ou malformées — y compris un état écrit par une autre copie ou une version obsolète — et non contre du code hostile. Le protocole suppose donc que le code de la même origine est fiable ; n’exécutez pas de scripts non fiables sur la même origine.

## API overview

Tout ce qui suit est exporté depuis la racine du paquet, avec TSDoc et exemples dans les déclarations de types.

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

Chaque surface flottante — popover, menu, boîte de dialogue, cellule de grille en cours d’édition — enregistre une couche sur une pile unique à l’échelle de la page. Seule la pile décide ce que ferment Échap et les clics extérieurs, de sorte que les composants n’attachent jamais leurs propres écouteurs sur `document`.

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

`onDismiss` est l’unique signal : le moteur ne ferme jamais une couche à votre place (§4 règle 5). Échap ferme au plus une couche par pression ; un clic extérieur peut en fermer plusieurs, en s’arrêtant à la couche sous le pointeur ou à une couche modale.

Options de fermeture et recette pour un overlay parallèle (non modal) :

| Option | Default | Parallel overlay |
| --- | --- | --- |
| `modal` | `false` (dialogs pass `true`) | `false` |
| Background inert | rôle de l’overlay, suit `modal` | sans objet |
| `trap` sur le focus scope lié | `false` ; les dialogues l’activent | `false` |
| `dismiss.outsidePress` | `true` | `false` |
| `dismiss.escapeKey` | `true` | `"ignore"` (ou `true` pour fermer avec Échap) |
| `dismiss.focusOutside` | `false` | `false` |

Trois règles empêchent les overlays parallèles de casser les autres couches : `escapeKey: false` absorbe Échap (E1) tandis que `"ignore"` le transmet plus bas (E15) ; `outsidePress: false` est ignoré et ne sert pas de point d’arrêt (E16) ; une modale ouverte au-dessus d’un overlay parallèle le verrouille (E17).

### Layer stack recipes

Trois motifs couvrent la majorité des besoins : une barre d’outils ancrée à un éditeur, un glisser-déposer se comportant comme une couche temporaire et un panneau dans la top layer native du navigateur. Les paquets Zealakit utilisent un gesture claim interne afin qu’un seul glisser-déposer s’exécute par page.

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

Un focus scope déplace le focus à l’intérieur lors de l’activation, piège éventuellement Tab et restitue le focus à la désactivation.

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

Le retour du focus est ignoré lorsque l’utilisateur s’est déjà déplacé hors du scope (§5 règle 3). `getModality()` indique le dernier type d’entrée (`"keyboard"`, `"pointer"`, `"virtual"`) pour styliser l’anneau de focus ; `subscribeModality` observe les changements.

`createRegion({ element, parent, label })` et `getOwningRegion(target)` enregistrent des régions landmark F6 depuis l’entrée racine (`D30`).

### Scroll lock

```ts
const unlock = createScrollLock();
unlock(); // idempotent; the page unlocks when the last lock is released
```

Comptabilisé par référence sur toute la page et entre copies du moteur : le premier verrou masque le débordement sur `documentElement` et compense la barre de défilement, le dernier déverrouillage restaure exactement les valeurs en ligne `overflow` et `padding-right` précédentes (y compris `!important`).

`createModalBackground(roots, { exempt })` est également comptabilisé par référence par document (`E48`), marquant les frères non exemptés de `body` comme `inert` et `aria-hidden="true"` tout en préservant les live regions et en restaurant les attributs initiaux lors du nettoyage.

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

Une paire de live regions visuellement masquées est créée paresseusement pour toute la page et partagée par chaque copie du moteur. Les messages sont écrits uniquement via `textContent` (le balisage n’est jamais interprété), un message identique est effacé puis réécrit à la frame suivante afin d’être réannoncé, et la région s’efface automatiquement après 7 secondes par défaut (D10). `announce` ne déplace jamais le focus ; utilisez de vrais composants pour le contenu interactif. Limitation connue : certains lecteurs d’écran ignorent les live regions rendues hors d’un dialogue `aria-modal` (vérifié manuellement dans le plan de test navigateur).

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

`/pointer` est sans état : il ajoute des écouteurs par élément et renvoie une fonction de nettoyage. L’appui long est réglé par défaut sur 500 ms et 10 px de déplacement, uniquement pour tactile et stylet. `onContextMenu` normalise le clic droit souris, la touche ContextMenu / Shift+F10 (centre de l’élément) et l’appui long tactile (iOS Safari), et empêche le menu du navigateur.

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

`createRovingFocus` conserve exactement un élément tabulable, déplace le focus avec les flèches (selon l’orientation et le RTL), boucle, gère Home/End et ignore les éléments désactivés. `createTypeahead` est un tampon de saisie de 500 ms sans écouteurs propres (transmettez-lui chaque `keydown`), démarre après l’élément actif et boucle, fait tourner les caractères répétés et compare sans tenir compte de la casse ni des accents, y compris le `đ` vietnamien (`"dau"` trouve `"Đậu"`). L’espace prolonge une requête mais n’en démarre jamais une.

Les deux utilitaires disposent aussi d’un **index mode** pour les collections virtualisées, où seule une fenêtre des éléments est rendue : passez `count` + `getItemAt` (et éventuellement `ensureRendered`) à `createRovingFocus`, ou `count` + `getTextAt` à `createTypeahead`. Le déplacement et la recherche s’effectuent alors sur des index logiques, rendent un élément avant de lui donner le focus et ne parcourent jamais plus de `count` éléments par frappe. Les deux modes forment une union discriminée, donc mélanger `items` et `count` ne compile pas.

`createCompositionGuard(element, { onStart, onUpdate, onEnd })` suit la composition IME d’un champ : `composing`, les `data` marquées et `justEnded(event)`, qui reste `true` jusqu’à la fin de la tâche après `compositionend` afin que la touche Entrée de validation sur Safari ne soit pas interprétée comme une commande. `isImeComposing` est réexporté pour que chaque gestionnaire partage la même définition (`isComposing || keyCode === 229`).

`createActiveDescendant(options)` pilote la navigation `aria-activedescendant` tout en gardant le focus DOM sur `container` (`E43`), gère `ensureRendered` asynchrone avec annulation des déplacements obsolètes (`E27`) ainsi que le défilement au plus proche (`E44`), et ignore la composition IME (`E45`).

`parseShortcut` / `matchShortcut` (`E46`) assurent la correspondance de raccourcis multiplateforme (`Mod`) et indépendante de la disposition (`event.code`) tout en filtrant AltGr, les touches mortes et la composition IME. `createSeparatorKeys` / `handleSeparatorKey` (`E47`) implémentent la navigation clavier WAI-ARIA Window Splitter avec prise en charge RTL et mise à jour de `aria-value*`.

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

`computePosition` est synchrone (D19) et renvoie `x`, `y`, le `placement` final, `strategy`, les `rects` mesurés et le `shift` appliqué. Les placements sont les 12 valeurs de floating-ui avec alignement sensible au RTL ; les options sont `offset` (`number | { mainAxis, crossAxis, alignmentAxis }`), `flip`, `shift`, `padding`, `boundary` et `strategy`. Il n’y a pas de tableau de middlewares :

| `@floating-ui/dom` | `@zealakit/ui-engine/position` |
| --- | --- |
| `computePosition(ref, el, { middleware: [offset(8), flip(), shift()] })` | `computePosition(ref, el, { offset: 8, flip: true, shift: true })` |
| `autoUpdate(ref, el, update)` | `autoUpdate(ref, el, update)` |
| `middlewareData.arrow` / custom arrow middleware | calculer depuis `result.rects` et `result.shift` (D11) |

`autoUpdate` gère les écouteurs et observateurs par instance (D20), regroupe les mises à jour à une par frame et supprime tout lors du nettoyage. Le harnais de parité du moteur le compare à `@floating-ui/dom` sur Chromium, Firefox et WebKit.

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

`createFloating` relie positionnement, `autoUpdate`, résolution de la cible de portail (`resolvePortalTarget`), fermeture des couches et piégeage optionnel du focus en un seul handle (`open()`, `close()`, `setOptions()`, `destroy()`). Utilisez `portal: "auto"` pour que les popovers ouverts dans un dialogue modal restent hors des ancêtres `inert`.

### Presence (`/presence`)

```ts
import { createPresence, waitForExit } from "@zealakit/ui-engine/presence";

const presence = createPresence(panel, { onExitComplete: () => panel.remove() });
panel.dataset.state = "closed";
presence.exit();
```

`waitForExit(el, { timeout?, subtree? })` se résout lorsque les animations CSS/WAAPI finies de l’élément se terminent : immédiatement si rien n’est animé (E32), et seulement après le `timeout` de sécurité si les animations ne se terminent jamais (E33). `createPresence` l’enveloppe avec `exit()`, `cancel()` (aucune complétion après annulation, E34) et `destroy()`. Le délai par défaut est de 1000 ms ; notice passe 10000 ms pour ses toasts plus longs. `prefers-reduced-motion` relève de la décision du paquet : presence attend ce qui s’exécute réellement et se résout aussitôt si le paquet a retiré l’animation (E36). `/presence` exporte aussi les types de temporisation partagés par les composants (`AnimationTimingFunction`, `AnimationEasing`, `AnimationTiming`, `ResolvedAnimationTiming`) : types uniquement, chaque composant conservant ses propres valeurs par défaut (E37).

### Drag (`/drag`)

```ts
import { createDragSession, getDropZone } from "@zealakit/ui-engine/drag";

const session = createDragSession(handle, {
  handleOwner: "my-widget",
  cursor: "grabbing",
  onMove: ({ delta }) => moveBy(delta.x, delta.y),
});
```

`createDragSession` revendique le geste global de page au seuil avant de prendre la capture du pointeur (E23), respecte les propriétaires externes de `data-zealakit-gesture-handle` (E25), annule sur `dragstart` natif (E26) ou Échap via une couche temporaire, acquiert le verrou d’interaction, regroupe les déplacements et les mises à jour optionnelles de `createAutoScroll` dans une seule boucle `requestAnimationFrame` (NP9), et supprime le `click` suivant. Exporte également `clampPoint`, `snapToStep`, `snapToGrid` et `getDropZone`.

### Clipboard (`/clipboard`)

```ts
import { isSafeUrlScheme, readDataTransfer } from "@zealakit/ui-engine/clipboard";

const payload = readDataTransfer(event.clipboardData);
const safe = isSafeUrlScheme(payload.uriList[0] ?? "");
```

`readDataTransfer` extrait les valeurs brutes `files`, `text`, `html`, `uriList` (`parseUriList`) et les types MIME personnalisés sans jamais analyser de HTML dans le DOM (`E49`, `NS8`), tandis que `isSafeUrlScheme` bloque les URLs obfusquées `javascript:`, `vbscript:` et `data:` autres que des images (`E50`, `NS9`).

## Server rendering

L’importation du paquet n’a aucun effet de bord : ni `window`, ni `document`, ni écouteurs, ni minuteurs ne sont touchés avant l’appel d’une API. L’état de la page est créé paresseusement et ne conserve aucune référence DOM au repos.

`createId` utilise un compteur global par page et ne garantit **pas** la même valeur côté serveur et côté client. En SSR, utilisez le mécanisme du framework (par exemple `useId` de React) pour le balisage et réservez `createId` au code purement client ou vanilla.

## Browser support

Baseline « widely available ». La matrice de publication exécute des tests sur de vrais navigateurs (Chromium, Firefox et WebKit) ainsi que des tests unitaires sous Node avec `happy-dom` ; voir `docs/specs/` et les workflows CI.

## Security

- Aucun `innerHTML`, `outerHTML` ni `insertAdjacentHTML` ; le contenu est écrit via des nœuds et `textContent`.
- Aucun `eval`, `new Function`, élément `<style>` injecté ni `setAttribute("style")`. Les styles passent par le CSSOM (`element.style.setProperty`), si bien qu’une CSP stricte n’a pas besoin de `unsafe-inline` et Trusted Types reste intact.
- Rien de sensible n’est stocké sur `globalThis` : tout script de la page peut lire les clés `Symbol.for`.

## Size

Octets minifiés par entrée, mesurés avec `pnpm size` (gzip/brotli inclus). La taille est signalée, pas imposée ; elle ne bloque jamais une publication.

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
