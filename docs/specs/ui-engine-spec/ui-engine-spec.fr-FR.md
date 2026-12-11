# @zealakit/ui-engine — Spécification technique

Nov 23, 2026 · @nqhed

## 1. Vue d'ensemble

`@zealakit/ui-engine` est la couche 0 de l'écosystème headless Zealakit : un runtime unique par page, coordonnant les couches flottantes, le focus et les annonces pour tous les paquets. Ce document constitue la **conception cible**, et ne décrit pas le code existant. Le code copié depuis `overlay-core` n'a pas été vérifié ; lors de l'implémentation, le code doit être corrigé pour correspondre à cette spécification, et non l'inverse.

Principes de conception :

1. **Kernel petit et stable.** Le kernel est le protocole entre paquets. Chaque export du kernel est un engagement à long terme.
2. **N'extraire que lorsqu'au moins 2 paquets partagent la même sémantique.** Ne pas ajouter d'utilitaires « pour compléter ». Ne contient pas de fonctions génériques de type lodash.
3. **Zero-dependency, framework-agnostic, SSR-safe.** Aucune `dependencies` ; aucun import React/Vue/Svelte ; ne touche pas à `window`/`document` à l'import.
4. **Agnostique des paquets consommateurs.** L'engine n'importe aucun paquet `@zealakit/*` et n'a aucune notion de « popover », « select » ou « grid ».
5. **Singleton par page.** Plusieurs copies de l'engine et plusieurs frameworks sur une même page partagent toujours un même état (section 3).

Périmètre 1.0 :

| Composant | Couche | Inclus dans 1.0.0-beta.1 | Inclus dans 1.0.0 |
| --- | --- | --- | --- |
| Protocole d'état global de page | Kernel | Oui | Oui |
| Layer stack & dismissal | Kernel | Oui | Oui |
| Focus scope | Kernel | Oui | Oui |
| Scroll lock | Kernel | Oui | Oui |
| Id | Kernel | Oui | Oui |
| Announcer | Kernel | Non | Oui |
| `/pointer`, `/keyboard`, /position | Utility | Non | Oui |
| `/presence`, `/store` | Utility | Non | Après 1.0, selon les besoins |

## 2. Structure du dépôt et des paquets

`zealakit` est une organisation sur GitHub et npm. Chaque paquet est un dépôt distinct dans l'org ; `ui-engine` est également un dépôt distinct. Pas de monorepo.

### 2.1. Dépôts dans l'org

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

Les dépôts de paquets ne contiennent pas le code de ui-engine. Ils récupèrent ui-engine depuis npm comme n'importe quelle autre bibliothèque.

### 2.2. Où déclarer ui-engine

| Lieu | Déclarer dans | Pourquoi |
| --- | --- | --- |
| Dépôt de paquet (overlay, omniselect...) utilisant l'engine | `devDependencies` | Pour compiler et tester dans le dépôt |
| Dépôt de paquet, même paquet | `peerDependencies` (`^1`) | Informe l'application utilisatrice que l'engine est requis, sans installer sa propre copie |
| Application de l'utilisateur | `dependencies` | Installe exactement une copie de l'engine pour toute l'application ; tous les paquets Zealakit partagent cette copie |

Un paquet qui n'utilise pas l'engine ne déclare rien. Aucun paquet ne doit placer l'engine dans `dependencies` ni bundler l'engine dans son `dist`.

**Plage de peer lors de l'utilisation de `/internal` (D36, X23) :** un paquet utilisant uniquement les entrées publiques déclare une peer `^1.0.0-beta.1`. Un paquet important `@zealakit/ui-engine/internal` déclare une peer `~<minor>` — pendant la phase beta, **exactement** `1.0.0-beta.1` — car `/internal` ne peut changer que dans une mineure, jamais dans un patch. Ainsi, une application ne peut pas tirer silencieusement une version mineure de l'engine qui modifierait le coordinateur sous un paquet déjà publié.

Exemple de `package.json` pour `@zealakit/overlay-react` :

```json
{
  "peerDependencies": { "@zealakit/ui-engine": "^1.0.0", "react": "^18.0.0 || ^19.0.0" },
  "devDependencies": { "@zealakit/ui-engine": "^1.0.0" }
}
```

Application de l'utilisateur :

```bash
npm install @zealakit/ui-engine @zealakit/overlay-react
```

Lors du développement simultané de l'engine et d'un paquet, le dépôt du paquet pointe temporairement vers l'engine local via `pnpm link`, et doit revenir à la version npm avant la release.

### 2.3. Structure du dépôt ui-engine

```
ui-engine/
├── src/
│   ├── index.ts         # entrée racine : kernel (layer, focus, scroll-lock, id, announcer)
│   ├── internal/        # global-state, listener hub — non exporté publiquement
│   ├── layer/
│   ├── focus/
│   ├── scroll-lock/
│   ├── id/
│   ├── announcer/
│   ├── types/           # types partagés : Cleanup, DismissReason, ...
│   ├── pointer/         # subpath @zealakit/ui-engine/pointer
│   ├── keyboard/        # subpath @zealakit/ui-engine/keyboard
│   └── position/        # subpath @zealakit/ui-engine/position
├── tests/
├── package.json
├── tsconfig.json
├── README.md
└── LICENSE
```

`package.json` de l'engine :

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

Règles :

- L'engine n'a aucune `dependencies`. La CI échoue si ce champ est non vide.
- Seul ce qui figure dans `exports` constitue l'API publique. Aucun import profond du type `@zealakit/ui-engine/dist/layer/manager.js`.
- `internal/` n'apparaît jamais dans `exports`. Seule exception (D36) : le subpath `./internal` pointe vers le dossier mince `src/internal-api/`, n'exportant que les coordinateurs à l'échelle de la page (glisser-déposer, régions de focus F6) sur liste blanche, tagués `@internal`, exclus du barrel racine et de la documentation publique, sans garantie SemVer. Le dossier `src/internal/` n'est jamais exporté.
- Les subpaths ne s'importent pas entre eux, à l'exception de `types/` et `internal/`.

## 3. Protocole d'état global de page

Tout état partagé réside sur `globalThis` sous une clé `Symbol.for` versionnée. Ainsi, deux copies de l'engine (installation en double ou bundlées dans deux micro-frontends) partagent toujours une même layer stack.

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

Règles :

1. **Liste fermée de noms.** `StateName` est une union fixe. L'ajout d'un nouveau nom est autorisé dans une version mineure ; renommer ou supprimer un nom impose d'incrémenter `PROTOCOL`.
2. **La structure d'état fait partie du protocole.** Une ancienne copie de l'engine et une nouvelle partageant `v1` liront mutuellement leur état. Seul l'**ajout** de champs optionnels est autorisé ; ne jamais changer le type, changer la sémantique ni supprimer un champ.
3. **L'incrémentation de `PROTOCOL` accompagne uniquement une majeure de l'engine.** `v1` et `v2` coexistent alors sans se voir. Les notes de release doivent l'indiquer explicitement.
4. **Paresseux et SSR-safe.** L'état n'est créé qu'à la première utilisation. Sur le serveur, les requêtes ne doivent pas écrire d'état DOM sur `globalThis` (layer, focus ne sont créés que lorsque `document` existe).
5. **Hub de listeners.** Le kernel attache exactement un listener `keydown` et un `pointerdown` (capture) sur `document` pour toute la page, stockés dans `listeners`. Les listeners sont retirés lorsqu'aucune couche n'est plus enregistrée.
6. **Détection de copies multiples.** L'état `layers` enregistre la version de l'engine qui l'a créé. En mode dev, si deux versions différentes sont détectées simultanément, un avertissement est émis une seule fois.

## 4. Kernel : Layer stack & dismissal

Toute couche flottante sur la page (popover, menu, dialog, cellule en édition d'une grille, barre d'outils d'éditeur) s'enregistre dans **une seule** pile. Seule la pile décide quelle couche reçoit Esc ou le clic extérieur ; les composants n'écoutent pas ces événements directement.

```ts
type DismissReason = "escape-key" | "outside-press" | "focus-outside" | "parent-dismissed";

type ElementSource = HTMLElement | null | (() => HTMLElement | null);

type LayerOptions = {
  element: ElementSource;            // région appartenant à la couche
  parent?: LayerHandle | null;       // parent logique (utilisé lorsque la couche est portalisée hors du DOM parent)
  inside?: ElementSource[];          // autres régions considérées comme "à l'intérieur", par ex. bouton déclencheur
  modal?: boolean;                   // par défaut false ; true = bloque les clics extérieurs vers les couches inférieures (inertie de fond gérée par overlay)
  dismiss?: {
    escapeKey?: boolean | "ignore";             // par défaut true
    outsidePress?: boolean | ((event: PointerEvent) => boolean); // par défaut true
    focusOutside?: boolean;          // par défaut false
  };
  onDismiss: (reason: DismissReason, event?: Event) => void;
};

type LayerHandle = {
  readonly id: string;
  readonly depth: number;            // 0 = couche la plus basse
  isTopmost(): boolean;
  update(options: Partial<LayerOptions>): void;
  release(): void;                   // appelé lorsque la couche se ferme ou se démonte
};

export function createLayer(options: LayerOptions): LayerHandle;
export function getTopLayer(): LayerHandle | null;
export function subscribeLayers(listener: (layers: readonly LayerHandle[]) => void): () => void;
```

Sémantique :

1. **Ordre.** Les couches enregistrées plus tard sont au-dessus. `parent` sert uniquement à connaître la relation parent–enfant et la région « intérieure », sans modifier l'ordre.
2. **Région intérieure d'une couche** = `element` + `inside` + régions intérieures de toutes les couches enfants (y compris les couches enfants portalisées).
3. **Esc.** Seule la couche supérieure le reçoit. Si cette couche a `escapeKey: false`, l'événement est absorbé et aucune couche ne se ferme (E1). Si cette couche a `escapeKey: "ignore"`, la couche est ignorée et Esc descend vers la couche située en dessous (E15). Ignoré si `event.defaultPrevented` ou `event.isComposing` (saisie IME).
4. **Clic extérieur.** Parcourt de la couche supérieure vers le bas. Chaque couche dont le point d'appui se trouve hors de sa région intérieure reçoit `outside-press`. S'arrête à la première couche contenant le point d'appui, ou à une couche `modal`. Résultat : cliquer dans une zone vide de la page ferme toute la chaîne de menus ; cliquer dans la couche parente ne ferme que la couche enfant. Une couche avec `outsidePress: false` est ignorée plutôt que de servir de point d'arrêt, afin que les couches inférieures puissent toujours se fermer (E16).
5. **La décision de fermeture appartient au composant.** L'engine appelle uniquement `onDismiss`. Le composant met lui-même à jour son état et appelle `release()`. Si le composant ne ferme pas, la couche reste dans la pile.
6. **Fermeture en cascade.** Lorsqu'une couche parente appelle `release()`, toutes les couches enfants encore ouvertes reçoivent `parent-dismissed` en premier, de l'enfant le plus profond vers le haut.
7. **Moment d'écoute.** `pointerdown` en phase capture sur `document` ; `keydown` en phase bubble afin qu'un composant interne (par ex. un champ de saisie) ait la possibilité d'appeler `preventDefault` avant.

&#91;contenu embarqué : flux de dismissal · Esc et clic extérieur\]

Esc ne ferme jamais plus d'une couche. Le clic extérieur peut fermer plusieurs couches, mais s'arrête immédiatement à la couche contenant le point d'appui ou à une couche modale.

### Couches non-modales et overlays parallèles

Par défaut, une couche modale bloque tout le reste : le focus est piégé, le clic extérieur ne traverse pas, le fond est rendu inert. Certains overlays doivent coexister avec la page (panneau épinglé, bulle de chat, toast avec boutons) : ouverts tout en permettant d'interagir avec l'extérieur, fermés via un bouton manuel. Ce n'est pas le comportement par défaut ; le développeur le configure via les options indépendantes ci-dessous.

| Option | Défaut | Overlay parallèle |
| --- | --- | --- |
| modal | false pour popover, true pour dialog | false |
| inertie de fond (gérée par overlay, hors engine) | suit modal | non applicable |
| trap du focus scope | false, activé pour dialog | false |
| dismiss.outsidePress | true | false |
| dismiss.escapeKey | true | "ignore" (ou true si Esc doit pouvoir le fermer) |

Trois règles pour que les overlays parallèles ne perturbent pas les autres couches :

- `escapeKey: false` reste E1 (absorbe Esc, la couche a un travail en cours). Pour signifier « Esc ne concerne pas cette couche », utilisez `"ignore"`.
- `outsidePress: false` signifie que la couche n'est pas un point d'arrêt lors du parcours du clic extérieur, de sorte qu'un popover situé en dessous se ferme toujours lors d'un clic extérieur.
- Une modale ouverte au-dessus d'un overlay parallèle le verrouille également (`inert` s'applique à tous les éléments frères). Un overlay parallèle ouvert alors qu'une modale est active doit se trouver dans l'arbre de la modale, sinon il reste interactif pendant que le reste est verrouillé (E17).

## 5. Kernel : Focus scope

Le focus scope maintient le focus dans la région active et le restaure au bon endroit à la fermeture. Les scopes forment également une pile à l'échelle de la page, distincte de la layer stack mais pouvant être liée à une couche.

```ts
type FocusScopeOptions = {
  container: ElementSource;
  trap?: boolean;                                   // Tab/Shift+Tab boucle à l'intérieur ; par défaut false
  initialFocus?: ElementSource | "first" | "container" | "none"; // par défaut "first"
  returnFocus?: boolean | ElementSource;            // par défaut true : élément ayant le focus lors de activate
  layer?: LayerHandle;                              // le focus quitte le scope -> la couche reçoit "focus-outside" si activé
}

type FocusScopeHandle = {
  activate(): void;
  deactivate(options?: { returnFocus?: boolean }): void;
  readonly active: boolean;
}

export function createFocusScope(options: FocusScopeOptions): FocusScopeHandle;

// Utilitaires stateless
export function getFocusableElements(container: Element): HTMLElement[];
export function isFocusable(element: Element): boolean;
export function focusElement(element: Element | null | undefined): boolean;

// Modalité d'entrée la plus récente (pour focus-visible)
export type Modality = "keyboard" | "pointer" | "virtual";
export function getModality(): Modality;
export function subscribeModality(listener: (m: Modality) => void): () => void;
```

Sémantique :

1. **Pile.** Le scope nouvellement activé se place au sommet et met en pause le scope inférieur. Seul le scope au sommet est piégé. Lors de `deactivate`, le scope immédiatement inférieur est restauré.
2. **Restauration du focus.** L'élément est enregistré lors de `activate`. Lors de `deactivate`, si cet élément est toujours dans le DOM et focusable, il reçoit le focus ; sinon, les règles de repli de la section 8 s'appliquent.
3. **Ne pas voler le focus si l'utilisateur l'a déplacé ailleurs.** Si, lors de `deactivate`, le focus se trouve déjà sur un autre élément hors du scope (par ex. l'utilisateur a cliqué dans un autre champ), ne pas restaurer le focus.
4. **Trap.** Tab sur le dernier élément boucle vers le premier, et inversement. S'il n'y a aucun élément focusable, garder le focus sur `container` (`container` nécessite `tabindex="-1"`).
5. **Modality.** Mis à jour depuis `keydown` (keyboard), `pointerdown` (pointer) et tout focus sans événement préalable (virtual, par ex. lecteur d'écran). Partage le hub de listeners de la section 3.

## 6. Kernel : Scroll lock, Id, Announcer

### Scroll lock

```ts
export function createScrollLock(): () => void; // retourne la fonction de déverrouillage
```

- Comptage de références à l'échelle de la page : seul le premier verrouillage modifie les styles, seul le dernier déverrouillage les restaure. Deux dialogues imbriqués ne font pas défiler la page lorsque le dialogue enfant se ferme.
- Sauvegarde et restaure exactement les valeurs précédentes de `overflow` et `padding-right` de `document.documentElement` ; compense la largeur de la barre de défilement pour éviter tout saut de mise en page.
- Appeler deux fois la fonction de déverrouillage ne doit pas rendre le compteur négatif.

### Id

```ts
export function createId(prefix?: string): string; // "zealakit-<prefix>-<n>"
```

- Compteur à l'échelle de la page, partagé par tous les paquets afin que les id ne entrent jamais en collision, même en mélangeant plusieurs frameworks.
- Ne garantit pas de correspondance entre serveur et client. Les adaptateurs utilisent le mécanisme propre à leur framework lorsque le SSR est nécessaire (par ex. `useId` de React) et n'utilisent `createId` que côté client ou en vanilla.

### Announcer

```ts
export type Politeness = "polite" | "assertive";
export function announce(message: string, options?: { politeness?: Politeness; clearAfterMs?: number }): void;
export function clearAnnouncements(politeness?: Politeness): void;
```

- Une paire de live regions à l'échelle de la page (`polite` et `assertive`), créées paresseusement au premier appel de `announce`, masquées via CSS visually-hidden, attachées à `document.body`.
- Une annonce identique à la précédente doit tout de même être relue : vider le contenu puis réécrire à la frame suivante.
- `announce` ne doit pas prendre le focus. Ne pas utiliser pour du contenu interactif (c'est le rôle du composant, par ex. un toast avec boutons).

## 7. Utilities

Les utilities ne conservent pas d'état à l'échelle de la page et peuvent évoluer plus rapidement que le kernel. Chaque subpath n'est ajouté que lorsqu'au moins 2 paquets en ont besoin.

| Subpath | API prévue | Paquets demandeurs | Jalon |
| --- | --- | --- | --- |
| `/pointer` | `isPrimaryPointer(e)`, `isPointerInside(e, sources)`, `createLongPress(el, opts)`, `onContextMenu(el, handler)` — normalise le clic droit et l'appui long sur tactile | overlay, datagrid, quill | 1.0 |
| `/keyboard` | `createRovingFocus(opts)` (flèches, Home/End, wrap, orientation, RTL), `createActiveDescendant(opts)` (déplace `aria-activedescendant` sans voler le focus DOM, `ensureRendered` async + `scrollIntoView: "nearest"`), `createTypeahead(opts)` (frappe rapide pour rechercher, réinitialisation après délai), `createCompositionGuard(el, { onEnd })` (état de composition d'un input : `composing`, `data`, `justEnded(event)`, `destroy()`), `parseShortcut` / `matchShortcut` (raccourcis multiplateformes `Mod`, repli sur `code`, ignore AltGr/Dead/IME), `createSeparatorKeys` / `handleSeparatorKey` (Window Splitter selon APG). `createRovingFocus` et `createTypeahead` disposent d'un **index mode** pour les collections virtualisées : `{ count, getItemAt, ensureRendered? }` pour roving et `{ count, getTextAt, onMatch(item \| null, index) }` pour typeahead ; un seul des deux modes est passé (union, `exactOptionalPropertyTypes` rejette le mélange) | omniselect, overlay menu, disclosure, chrono, treeview (virtualisé), quill (menu de mention) | 1.0 |
| `/position` | `computePosition(reference, floating, { placement, offset, flip, shift })`, `autoUpdate(...)` — remplace `@floating-ui/dom`. `autoUpdate` suit le `contextElement` de la référence virtuelle pour scroll/resize et écoute également `scroll` du visual viewport (A.1, D11) | overlay, omniselect, chrono-picker, barre d'outils quill | 1.0 (obligatoire pour qu'overlay retire @floating-ui/dom) |
| `/presence` | `createPresence(el, { onExitComplete, timeout? })` → `{ exit(), cancel(), destroy() }` et `waitForExit(el, { timeout?, subtree? })` ; attend la fin de l'animation/transition avant de retirer du DOM, avec timeout de sécurité, plus les types de timing d'animation (E37). **Déjà construit dans beta.1** selon X14 (utilisateur OK 2026-11-24) | overlay, notice, disclosure, omniselect, treeview, resizable, dashboard-grid | 1.0 |
| `/drag` | `createDragSession`, `createAutoScroll`, `autoScrollSpeed`, `autoScrollStep`, `clampPoint`, `snapToStep`, `snapToGrid`, `getDropZone`, plus les ré-exports `claimGesture` / `acquireInteractionLock` | chrono, datagrid, quill, treeview, resizable, dashboard-grid | 1.0 |
| `/clipboard` | `readDataTransfer`, `parseUriList`, `isSafeUrlScheme` (extraction brute de `DataTransfer` sans parsing HTML DOM + validation du schéma d'URL) | datagrid, quill, pattern-input | 1.0 |
| `/store` | `createStore(initial)` avec `get`, `set`, `subscribe` | les `*-core` | Après 1.0, uniquement si les paquets s'accordent sur la sémantique |

Hors engine : grid navigation de datagrid, drag engine de chrono, lexer de pattern-input, et toute fonction générique sans rapport avec les interactions navigateur.

## 8. Règles de comportement aux limites

Les cas ci-dessous sont ceux où les paquets ont tendance à diverger. Chaque ligne est une proposition ; une fois décidée, elle devient un cas de test obligatoire (section 9).

| # | Situation | Règle proposée |
| --- | --- | --- |
| E1 | Couche supérieure avec `escapeKey: false` | Esc est absorbé, aucune couche ne se ferme, ne descend pas aux couches inférieures (décidé) |
| E2 | Esc pendant une saisie IME (vietnamien, japonais) | Ignorer si `isComposing` ou `keyCode === 229` |
| E3 | Un input dans la couche gère Esc lui-même (par ex. vider un champ de recherche) | L'input appelle `preventDefault` ; l'engine ignore les événements déjà empêchés |
| E4 | Clic sur le déclencheur de la couche actuellement ouverte | Non compté comme clic extérieur si le déclencheur est dans `inside` ; le composant bascule lui-même. Évite le bug de fermeture puis réouverture immédiate |
| E5 | Clic extérieur mais avec le bouton droit ou du milieu | Seul le bouton principal (`button === 0`) ou le tactile compte comme clic extérieur. Un clic droit à l'extérieur ouvre un nouveau menu ; le nouveau menu enregistre sa couche et l'ancien se ferme via `parent-dismissed` ou par le composant |
| E6 | Appui démarré dans la couche, glisser et relâcher à l'extérieur (sélection de texte) | Ne ferme pas : seule la position de `pointerdown` est prise en compte |
| E7 | Clic sur la barre de défilement de la page | Ne ferme pas si le point d'appui se situe hors de `clientWidth`/`clientHeight` de `documentElement` |
| E8 | Clic dans une iframe d'origine différente | Aucun `pointerdown` reçu. Seule une couche avec `focusOutside: true` se ferme (via blur) |
| E9 | L'élément vers lequel restaurer le focus a été retiré du DOM | Essayer dans l'ordre : `container` du scope immédiatement inférieur, `container` de la couche parente, `document.body`. Ne lève pas d'erreur |
| E10 | Une couche est démontée sans appeler `release()` | Lors du traitement d'un événement, l'engine retire automatiquement les couches dont `element` n'est plus `isConnected` et avertit en dev |
| E11 | Deux couches enregistrées dans la même frame | Ordre selon l'ordre d'appel à `createLayer`, pas selon l'ordre du DOM |
| E12 | Couche enfant portalisée vers `body` | Toujours considérée à l'intérieur du parent grâce à `parent`. Cliquer dans l'enfant ne ferme pas le parent |
| E13 | La cellule en cours d'édition de datagrid est une « couche » même si elle n'est pas flottante | Autorisé : tout état pouvant être quitté par Esc enregistre une couche. C'est la condition pour que le scénario Esc à 3 niveaux fonctionne |
| E14 | Deux copies de l'engine de versions différentes mais partageant `v1` | Partagent l'état ; avertissement en dev (section 3) |
| E15 | Couche supérieure avec `escapeKey: "ignore"` (overlay parallèle) | La couche est ignorée lors de l'évaluation d'Esc ; Esc descend vers la couche suivante qui accepte Esc. Contrairement à E1 : n'absorbe pas |
| E16 | Couche supérieure avec `outsidePress: false` | Ignorée lors du parcours du clic extérieur, ne sert pas de point d'arrêt ; la couche inférieure reçoit toujours `outside-press` si le point d'appui est hors de sa région |
| E18 | Deux endroits dépassent simultanément le seuil de mouvement sur un même `pointermove` | Le listener qui s'exécute en premier gagne (§13.3) ; l'autre reçoit `null` et ne doit pas démarrer le glissement (décidé) |
| E19 | L'élément du détenteur du geste est retiré en plein glissement sans `release()` | Élagué selon §13.6 ; la revendication suivante réussit, dev avertit une fois (décidé) |
| E20 | F6 lorsque le focus est dans une iframe d'origine différente | La page parente ne reçoit pas la touche donc rien ne se passe ; aucun contournement (décidé) |
| E21 | L'élément d'une région est retiré sans `release()` | Élagué au prochain F6, `getOwningRegion` ou `update()`, dev avertit une fois (type E10, décidé) ; une région jamais montée n'est pas élaguée (attend un portal ou un rendu paresseux) |
| E17 | Overlay parallèle ouvert alors qu'une couche modale est active | Doit se trouver dans l'arbre de la modale (ou être exclu de la liste inert) ; sinon il reste interactif pendant que le fond est verrouillé. Une modale ouverte au-dessus d'un overlay parallèle le verrouille également |
| E22 | Région de focus dans un shadow root, et ordre F6 entre shadow hosts | La propriété et l'ordre F6 suivent l'**arbre composé**. Une cible dans un shadow root appartient à la région la plus interne dont l'élément contient la chaîne d'hôtes de la cible. Deux régions dans deux shadow trees différents sont ordonnées selon l'hôte le plus externe où elles partagent un arbre, puis selon leur position dans cet hôte (décidé) |
| E23 | `setPointerCapture` avant de revendiquer le geste | Capturer **après** que `claimGesture` a réussi. Une session capturant avant casserait §13.3 car tous les `pointermove` suivants seraient redirigés vers elle, empêchant l'élément interne de voir le seuil (décidé) |
| E24 | Où détecter le seuil de mouvement | Écouter sur **l'élément même du geste** (phase bubble) ou sur la cible de capture, jamais sur `window`/`document`. `window` n'est utilisé que pour `blur` comme signal d'annulation (décidé) |
| E25 | Priorité des poignées lors de gestes imbriqués | Un élément avec `data-zealakit-gesture-handle="<owner>"` appartient au composant nommé `<owner>`. Une session ignore `pointerdown` si `composedPath()` rencontre la poignée d'un autre propriétaire **avant** sa propre racine. Ainsi la barre de titre du dashboard ou le séparateur de panneau prime sur le contenu interne (décidé) |
| E26 | Le drag natif du navigateur interfère avec la session pointer | La poignée de glissement par pointeur place `draggable="false"` sur elle-même et sur les images internes. Un `dragstart` natif survenant pendant la session annule la session avec la raison `"native-drag"` (décidé) |
| E27 | Un nouveau déplacement arrive alors que `ensureRendered` du précédent n'est pas terminé | Le plus récent gagne : le focus en attente de l'ancien est annulé, seul le dernier index reçoit le focus après rendu (décidé) |
| E28 | `count` de la collection tombe en dessous de l'index actif | L'index actif est borné au dernier élément activé ; si `count === 0`, il n'y a plus d'index actif (`-1`) (décidé) |
| E32 | `waitForExit` lorsque l'élément n'a aucune animation | Résout immédiatement dans la même tâche, sans attendre le timeout (décidé) |
| E33 | `waitForExit` lorsque l'animation tourne à l'infini (`iteration-count: infinite`) | Les animations infinies sont ignorées (pas de `endTime` fini) ; seul le timeout de sécurité résout (décidé) |
| E34 | `cancel()` dans `createPresence` pendant qu'une sortie est en attente | `onExitComplete` n'est pas appelé ; le prochain `exit()` repart de zéro (décidé) |
| E35 | L'élément est retiré du DOM en pleine attente de sortie | Le timeout de sécurité résout ; `onExitComplete` s'exécute exactement une fois. Ne pas lire le layout après déconnexion de l'élément (décidé) |
| E36 | `prefers-reduced-motion: reduce` | Presence ne change pas son comportement : le paquet décide de l'animation (souvent supprimée), presence attend simplement ce qui tourne. Si l'animation se termine aussitôt, résout aussitôt (E32) (décidé) |
| E37 | Types de timing d'animation partagés par les composants | `/presence` exporte `AnimationTimingFunction`, `AnimationEasing`, `AnimationTiming` et `ResolvedAnimationTiming` uniquement comme types (aucun code runtime). Chaque composant définit ses propres valeurs par défaut et les étend avec ses propres champs |
| E30 | Touche arrivant juste après `compositionend` (Safari envoie `compositionend` avant le `keydown` de validation Entrée) | `justEnded(event)` retourne `true` pour le reste de la **tâche courante** et se réinitialise à la tâche suivante. Le consommateur ignore la touche lorsque `composing` ou `justEnded` est vrai (décidé) |
| E31 | Plusieurs endroits doivent définir « saisie IME en cours » | Une définition unique dans `isImeComposing(event)` (`isComposing \|\| keyCode === 229`), utilisée pour Escape (E2), typeahead et `createCompositionGuard` ; aucun endroit ne réécrit la comparaison (décidé) |
| E29 | Typeahead en index mode | Recherche à partir de `activeIndex + 1`, boucle exactement une fois, ne parcourt pas plus de `count` éléments pour une touche ; `onMatch` reçoit `item === null` car l'élément peut ne pas être encore rendu. Lorsque l'élément actif n'est pas rendu, roving maintient `tabindex="0"` sur le conteneur afin que Tab puisse y revenir (décidé) |
| E38 | Assistants de glissement purs (`clampPoint`, `snapToStep`, `snapToGrid`, `getDropZone`) | Fonctionnent dans Node/SSR sans DOM et gèrent de manière déterministe les coordonnées négatives et le RTL |
| E39 | Partitionnement de `getDropZone` | Découpe `"before"` / `"after"` (50/50 quand `inside: false`) ou `"before"` / `"inside"` / `"after"` (`insideRatio` central, par défaut `0.5`, quand `inside: true`), en inversant `"before"` / `"after"` sur l'axe horizontal en RTL |
| E40 | Comportement de frame stateless de `createAutoScroll` | Ne démarre jamais sa propre boucle `requestAnimationFrame` (`NP9`) ; fait défiler l'ancêtre défilable le plus proche ou le conteneur explicite selon la distance au bord et s'arrête sur `stop()` |
| E41 | Deltas de glissement corrigés de l'échelle et suppression du clic | Divise les deltas du pointeur par l'échelle de transformation CSS sur `element` et supprime le `click` final après un glissement terminé |
| E42 | Déclencheurs d'annulation du glissement | `pointercancel`, `lostpointercapture`, `window` `blur`, Escape sur la couche temporaire, `dragstart` natif (E26) ou déconnexion de l'élément annule la session, libère claim/lock/layer et appelle `onCancel(reason)` une fois |
| E43 | `createActiveDescendant` garde le focus DOM sur le conteneur | Le déplacement de l'index actif met à jour `container.setAttribute("aria-activedescendant", id)` et le supprime lorsqu'il est effacé (`index === -1`) tandis que `document.activeElement` reste sur `container` |
| E44 | `createActiveDescendant` scroll-into-view | Fait défiler `getItemAt(index)` dans la vue avec `block: "nearest"` / `inline: "nearest"` sans voler le focus DOM, et respecte `scrollIntoView: false` |
| E45 | Garde de composition IME de `createActiveDescendant` | Les touches pendant une composition IME active (`isImeComposing(event)`) sont ignorées sans modifier `aria-activedescendant` |
| E46 | `matchShortcut` multi-dispositions | Correspond aux lettres sans tenir compte de la casse, se replie sur `event.code` pour les chiffres/ponctuations sur les dispositions non latines, associe `Mod` à `metaKey` sur macOS ou `ctrlKey` sinon, ignore `AltGr` Windows/Linux, les touches mortes et `isImeComposing(event)` |
| E47 | `createSeparatorKeys` APG Window Splitter | Gère `ArrowUp`/`ArrowDown` (`horizontal`) ou `ArrowLeft`/`ArrowRight` avec inversion RTL (`vertical`), `Shift+Arrow` (`largeStep`), `Home`/`End`, bascule `Enter` optionnelle, met à jour `aria-valuenow`/`aria-valuemin`/`aria-valuemax`, ignore l'IME et n'appelle preventDefault que lorsque géré |
| E48 | Gestionnaire d'inertie de fond modal avec comptage de références `createModalBackground` | Marque les éléments frères de premier niveau non exemptés de `document.body` avec `inert` et `aria-hidden="true"`, exempte les live regions (`[data-zealakit-announcer]`, `[aria-live]`, `role="status"\|"alert"\|"log"`), les balises non visuelles (`SCRIPT`, `STYLE`, `LINK`, `META`, `TEMPLATE`) et les éléments `exempt` optionnels ; les modales imbriquées empilent les frontières et restaurent proprement les attributs antérieurs (libération idempotente) |
| E49 | Extraction brute de charge utile `readDataTransfer` | Retourne `{ files, text, html, uriList, custom, truncated }` depuis `DataTransfer` (en dédupliquant `files` vs `items` `getAsFile()`), plafonne text/html à `maxTextLength` (par défaut 10 Mo) et ne parse jamais de HTML dans le DOM (`NS8`) |
| E50 | Validation d'URL `isSafeUrlScheme` | Supprime les espaces/caractères de contrôle ASCII, décode les entités HTML et le percent-encoding une fois, autorise `http`/`https`/`mailto`/`tel`/relatif/`#hash`, autorise `data:image/(png\|jpeg\|gif\|webp)` uniquement lorsque `allowDataImage: true`, et rejette `javascript:`/`vbscript:`/`data:text/html` (`NS9`) |

## 9. Tests obligatoires

Les tests sont la documentation vivante de cette spécification : chaque règle des sections 4, 5, 6 et chaque ligne décidée de la section 8 possède au moins un test portant le même code.

| Couche | Outils | Périmètre |
| --- | --- | --- |
| Unitaire | `node:test` + happy-dom (comme overlay-core) | Layer stack, focus scope, scroll lock, id, announcer, global-state ; lignes E1–E14 |
| Vrais navigateurs | Playwright : Chromium, Firefox, WebKit | Focus, Tab trap, IME (E2), barre de défilement (E7), iframe (E8) — ce que happy-dom ne simule pas fidèlement |
| Protocole | Unitaire | Deux copies de l'engine chargées séparément (deux instances de module) partagent une pile ; `v1` et `v2` ne se voient pas |
| SSR | Node sans DOM | L'import de toutes les entrées ne lève pas d'erreur et n'écrit rien sur `globalThis` |
| Paquet | Script CI | `dependencies` vide ; `exports` n'expose pas `src/internal/` (uniquement `./internal` → `src/internal-api/` selon D36) ; budget de taille par entrée ; aucun export inutilisé (knip) |
| Tree-shake | Bundle de test avec esbuild | N'importer que `createId` produit un bundle ne contenant ni layer ni focus |

Scénarios d'intégration (exécutés dans le dépôt de l'engine avec des composants simulés, sans dépendre des vrais paquets) :

1. Trois couches imbriquées (éditeur → cellule en édition → dropdown) : 3 appuis sur Esc ferment dans le bon ordre, le focus revient au bon endroit après chaque appui.
2. Cliquer dans la couche intermédiaire ne ferme que la couche supérieure ; cliquer dans la zone vide ferme les trois.
3. Dialogue modal imbriqué dans un dialogue modal : le scroll lock est maintenu jusqu'à la fermeture du dialogue externe ; Tab ne s'échappe pas vers le dialogue externe tant que le dialogue interne est ouvert.

## 10. Exigences de qualité

Chaque exigence dispose d'une vérification concrète pour que la CI bloque automatiquement. Les chiffres marqués « proposés » seront figés après la mesure du premier build propre.

### 10.1. Security

| Code | Exigence | Méthode de vérification |
| --- | --- | --- |
| S1 | Pas d'`innerHTML`, `outerHTML`, `insertAdjacentHTML`. L'announcer n'écrit que via `textContent` (protection XSS lorsque l'application passe du contenu utilisateur dans les annonces) | Le lint bloque ces API |
| S2 | Pas d'`eval`, `new Function`, ni d'injection de balise `<style>`. Les styles ne sont définis que via CSSOM (`el.style.overflow = ...`), jamais via `setAttribute('style')`. Ainsi l'engine fonctionne sous une CSP stricte (sans `unsafe-inline`) et avec Trusted Types | Tests e2e exécutés sous en-tête CSP strict |
| S3 | L'état sur `globalThis` utilise `Map` ou `Object.create(null)`. La lecture d'un état écrit par une autre copie de l'engine doit valider sa structure avant usage. Ne pas y stocker de données sensibles, car tout script sur la page peut lire `Symbol.for` | Tests unitaires avec état écrit dans une structure invalide |
| S4 | Chaîne d'approvisionnement : zéro dépendance, aucun script `postinstall`, publication depuis GitHub Actions avec `--provenance`, 2FA activée pour l'org npm | La CI vérifie `package.json` ; configuration de l'org |

### 10.2. Performance

| Code | Exigence | Méthode de vérification |
| --- | --- | --- |
| P1 | Lorsqu'aucune couche n'est enregistrée, l'engine n'exécute rien : aucun listener, aucun timer | Test comptant les listeners revenus à 0 après avoir tout libéré avec `release` |
| P2 | Chaque type d'événement n'a qu'un seul listener pour toute la page. Les listeners n'ayant pas besoin de `preventDefault` sont marqués `passive` | Tests unitaires du hub de listeners |
| P3 | Les chemins critiques (`keydown`, `pointerdown`) ne lisent pas le layout dans une boucle. Au plus une lecture (vérification de barre de défilement, E7), et toutes les lectures avant les écritures | Revue de code ; panneau Performance sur un grand datagrid |
| P4 | Aucune fuite mémoire : après enregistrement puis libération de 10 000 couches, la pile est vide et aucune référence aux éléments ne subsiste | Tests unitaires et heap snapshot en e2e |
| P5 | L'import est sans effet de bord ; tree-shakeable par subpath | Bundle de test avec esbuild (section 9) |
| P6 | Mesurer et suivre la taille de chaque entrée pour détecter toute hausse anormale. Ne pas bloquer la release sur la taille ; privilégier moins de bugs que la taille | `size-limit` ou `size-budgets.json` en CI |
| P7 | Le benchmark de datagrid ne ralentit pas après migration vers l'engine | Benchmark existant dans le dépôt datagrid |

### 10.3. Quality

| Code | Exigence | Méthode de vérification |
| --- | --- | --- |
| Q1 | TypeScript `strict` plus `exactOptionalPropertyTypes`. Aucun `any` dans l'API publique. Utiliser uniformément `type`, pas `interface` | `tsc`, lint |
| Q2 | API publique verrouillée : tout changement de signature apparaît dans la PR | API Extractor génère le fichier de rapport API ; la CI échoue si le fichier change sans changeset |
| Q3 | `exports` et `.d.ts` valides pour ESM, TypeScript et les bundlers | `publint` et `@arethetypeswrong/cli` en CI |
| Q4 | Chaque règle de la spécification a un test portant le même code. Couverture du kernel ≥ 90% des lignes (proposé) | `node --test --experimental-test-coverage` |
| Q5 | Fonctionne correctement sur Chromium, Firefox, WebKit. Plage de support navigateur documentée explicitement (par ex. Baseline "widely available") | Matrice Playwright |
| Q6 | Avertissements dev entièrement éliminés du build de production | Bundle de test en mode production, vérifiant l'absence de chaînes d'avertissement |
| Q7 | Aucun export inutilisé | knip en CI |
| Q8 | Chaque export possède un TSDoc ; référence API générée automatiquement | Lint TSDoc |
| Q9 | Chaque release dispose d'un changeset, conforme à semver | changesets |

## 11. Critères de release

**1.0.0-beta.1 : kernel expérimental.** L'API peut encore évoluer.

- [ ] Le code du kernel correspond aux sections 3–6 (le code copié depuis overlay-core a été relu et corrigé selon la spécification).
- [ ] Build propre, typecheck propre, plus de fichiers superflus (types positioning, animation).
- [ ] Les tests unitaires pour layer stack, focus scope, scroll lock, id, global-state passent.
- [ ] `package.json` n'a plus `private`, dispose d'un court README et d'une LICENSE.
- [ ] Publié sur npm sous le tag `next`.

**1.0.0 : protocole figé.** Après ce jalon, tout changement de l'API du kernel est breaking.

- [ ] Toutes les lignes de la section 8 sont décidées et testées.
- [ ] Inclut announcer, `/pointer`, `/keyboard`, /position ; overlay a retiré `@floating-ui/dom`.
- [ ] Les tests sur vrais navigateurs passent sur Chromium, Firefox, WebKit.
- [ ] Les trois scénarios d'intégration de la section 9 passent.
- [ ] Au moins un vrai paquet (overlay) a migré vers l'engine `next` sans nécessiter de changement d'API du kernel.
- [ ] La taille de chaque entrée a été mesurée et consignée dans le README.
- [ ] Référence API générée depuis TSDoc.

## 12. Décisions de conception

| Sujet | Décision | Statut |
| --- | --- | --- |
| `/position` et zero-dependency | Garantir zero-dependency sur tout le système. `/position` fait partie de la 1.0 ; overlay doit retirer `@floating-ui/dom` avant que l'engine passe en 1.0 | Décidé |
| Préfixe d'id | `zealakit-` (nom explicite pour limiter les collisions avec d'autres bibliothèques) | Décidé |
| E1 : couche supérieure désactivant Esc | Absorbe l'événement, ne descend pas aux couches inférieures. Raison : une couche enfant désactive généralement Esc parce qu'un travail est en cours (formulaire non enregistré, glisser-déposer) ; si Esc descendait fermer la couche parente, la couche enfant serait perdue aussi, exactement ce qu'elle veut empêcher | Décidé |
| Taille | Aussi petite que possible, mais priorité à la qualité et à la réduction des bugs. Mesurer et suivre, ne pas bloquer la release sur la taille | Décidé |
| Nommage des fonctions | Uniformiser le préfixe `create*` pour les fonctions créant des ressources à libérer : `createLayer`, `createFocusScope`, `createScrollLock`, `createId`. Les fonctions d'action ou de requête gardent un verbe : `announce`, `getTopLayer`, `subscribeLayers` | Décidé |
| Fond inert pour modal | Laisser dans overlay, avec comptage de références interne, car seul overlay crée des modales actuellement (règle des 2 paquets ou plus). Déplacer dans l'engine lorsqu'un deuxième paquet aura besoin de modal ; c'est un ajout mineur sans casser l'API. Inert ne s'applique qu'aux couches modales | Décidé |

## 13. Coordinateur interne : gesture (D26, D36)

`@zealakit/ui-engine/internal` maintient l'état `gestures` afin que toute la page n'ait qu'un seul geste actif à la fois (glisser-déposer, redimensionnement de colonne, déplacement de bloc). Les paquets y accèdent via le subpath interne, sans lire `globalThis`.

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

Règles :

1. **`§13.1` Un seul détenteur par page.** L'état réside sur `globalThis` sous la clé de protocole `v1`, donc toutes les copies de l'engine sur la page partagent un seul détenteur.
2. **`§13.2` `claimGesture(options)` retourne un claim s'il n'y a pas encore de détenteur, sinon `null`.** Premier arrivé, premier servi ; pas de préemption.
3. **`§13.3` Revendiquer sur l'événement ayant dépassé le seuil de mouvement, depuis le listener en phase bubble.** Ainsi l'élément interactif le plus interne (une poignée de redimensionnement dans un bloc d'éditeur) revendique en premier, et le geste externe reçoit `null`.
4. **`§13.4` `claim.release()` est idempotent.** Libérer un ancien claim (dont le détenteur a déjà changé) ne fait rien.
5. **`§13.5` `cancelActiveGesture(reason)` appelle le `cancel` du détenteur exactement une fois puis efface le détenteur.** Si `cancel` lève une erreur, la signaler via `reportLayerError` et effacer tout de même le détenteur.
6. **`§13.6` Un claim dont `element` a été connecté puis déconnecté est élagué au prochain `claimGesture`, `getActiveGesture` ou `cancelActiveGesture`** (type E10, avertissement dev une seule fois). Un claim jamais encore monté reste détenteur : il ne se termine que par `release()` ou `cancelActiveGesture`, car l'élément peut monter plus tard (portal, rendu paresseux).

Le coordinateur **n'ajoute ni listener ni timer** (P1). Les pointer events, Escape (via une couche temporaire) et `pointercancel` appartiennent à la drag session dans le paquet.

### `§13.7` Verrouillage d'interaction à l'échelle de la page (interaction lock)

Lorsqu'un geste s'exécute, le curseur et la sélection de texte sont des effets **à l'échelle de la page**. Si chaque paquet sauvegardait et restaurait `body.style` de son côté, deux gestes imbriqués (ou deux copies de l'engine) écraseraient mutuellement leurs valeurs et laisseraient la page verrouillée. C'est donc un état interne de l'engine, compté par références comme le scroll lock (D26, X24).

```ts
type InteractionLockOptions = {
  cursor?: string | null;      // par ex. "grabbing", "col-resize"
  userSelect?: string | null;  // par défaut "none"
  gestureId?: string | null;   // claim auquel ce verrou appartient
};
type InteractionLock = {
  readonly id: string;
  update(options: { cursor?: string | null; userSelect?: string | null }): void;
  release(): void;             // idempotent
};
export function acquireInteractionLock(options?: InteractionLockOptions): InteractionLock;
```

Règles :

1. Le premier `acquireInteractionLock` sauvegarde les valeurs actuelles de `document.documentElement` (cursor) et `body` (`user-select`, `-webkit-user-select`) ; les appels suivants incrémentent simplement le compteur. Chaque verrou conserve sa requête dans `owners` ; le dernier `update`/`acquire` l'emporte lors de l'écriture du style.
2. Les styles ne doivent être écrits que via CSSOM `style.setProperty(name, value, "important")`. Pas de `setAttribute("style")`, pas de `cssText` (S2).
3. Le dernier `release()` restaure **exactement** les valeurs sauvegardées, y compris les valeurs vides et la priorité initiale. `release()` est idempotent ; les appels superflus ne rendent pas le compteur négatif.
4. Un verrou peut déclarer `gestureId`. Lorsque `cancelActiveGesture` s'exécute, ou que §13.6 élague le détenteur, les verrous de ce geste sont libérés en conséquence.
5. Aucun listener, aucun timer (P1). SSR : ne pas toucher à `document` lorsqu'il n'existe pas.
6. Validateur (S3) pour l'état lu depuis `globalThis` ; un état de structure invalide est remplacé avec un avertissement dev.

## 14. Coordinateur interne : régions de focus F6 (D26, D36)

L'état `regions` conserve l'arbre des régions de focus et indique quelle région détient actuellement le clavier. Les paquets l'utilisent via `@zealakit/ui-engine/internal`.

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

Règles :

1. **`§14.1` `createRegion({ element, parent?, label? })` enregistre une région et retourne `{ id, update(), release() }`.** `release()` est idempotent et remonte le lien `parent` des régions enfants vers le parent de la région supprimée (même esprit que D4). `update()` résout de nouveau `element` (appelle le getter une fois) : si la région a déjà été connectée et que l'élément a disparu, la région est élaguée avec un avertissement dev (E21) ; une région jamais encore montée est conservée ; `update()` est un no-op après `release()` et après élagage.
2. **`§14.2` `getOwningRegion(target)` retourne la région enregistrée la plus interne dont l'élément contient `target`.** Une région enfant portalisée est toujours trouvée grâce à son propre élément, donc `parent` n'intervient pas dans la détermination du propriétaire. `null` s'il n'y en a aucune.
3. **`§14.3` F6 déplace le focus vers la région suivante, Shift+F6 vers la précédente, selon l'ordre du document des éléments de région** (spatial, distinct de l'ordre des couches E11), avec bouclage. Les régions imbriquées font partie d'une même boucle plate. Exception : une région déclarant `parent` (lorsque le parent est enregistré et dans le même document) est visitée juste après son parent, dans l'ordre du document parmi les enfants partageant ce parent, plutôt qu'à sa propre position dans le document ; ainsi une région portalisée vers `body` reste adjacente à la région qui l'a ouverte. Lorsque le parent appelle `release()`, le lien `parent` des enfants est promu (§14.1), et s'il n'y a plus de parent, les enfants reviennent à l'ordre du document.
4. **`§14.4` La cible du focus dans une région est le dernier élément focalisé s'il est encore focusable, sinon le premier élément tabbable, sinon l'élément de la région lui-même** (nécessite `tabindex="-1"`).
5. **`§14.5` Lorsqu'une couche modale est ouverte, F6 ne boucle que parmi les régions situées à l'intérieur de l'élément de la modale supérieure.**
6. **`§14.6` F6 est ignoré lorsque `defaultPrevented`, pendant une saisie IME (`isImeComposing`) et lorsqu'il n'y a aucune région.** Lorsqu'il est traité, il appelle `preventDefault` (afin que le navigateur ne déplace pas le focus vers sa propre UI). C'est le seul endroit où l'engine empêche le comportement par défaut, noté à côté de D2.
7. **`§14.7` Le coordinateur utilise le hub existant : un abonnement `keydown` et un `focusin` (pour `lastFocused`), attachés à la première région et retirés à la dernière** (P1, P2). Ne modifie pas le protocole de `listeners`.
8. **`§14.8` Les régions dans des documents différents (iframe) sont indépendantes : chaque `Document` a son propre cycle.** Le hub n'écoute que sur le document où s'exécute la copie de l'engine, de sorte qu'une iframe parcourt ses propres régions via la copie de l'engine dans l'iframe et la page parente ne voit jamais cette touche (cohérent avec E20). Les régions dont l'élément appartient à un autre document sont ignorées lors du cycle.

## 15. `/floating` : panneau ancré à un élément (00-E3, FQ1–FQ7)

Subpath public `@zealakit/ui-engine/floating`. `createFloating` place un panneau à côté d'une ancre, le déplace vers une cible de portal lorsqu'il est ouvert, le ferme via une couche non-modale et le referme après son animation de sortie. Son implémentation réside dans `src/internal/` et `src/floating/` (le subpath n'importe que ses propres fichiers, `types/` et `internal/`).

| Code | Règle |
| --- | --- |
| F1 | Rien n'écoute tant que fermé. `destroy()` ne laisse aucun listener, couche ni observateur |
| F2 | `open()` déplace le panneau vers la cible de portal (`"auto"` : la couche modale ouverte la plus interne contenant l'ancre, sinon `document.body` ; `null` : sur place ; un élément : tel que fourni), démarre `autoUpdate` et crée une couche non-modale. Un `open()` répété ne fait rien |
| F3 | Escape ferme uniquement ce panneau, en signalant `escape-key`. `escapeKey: "ignore"` laisse Escape passer à la couche inférieure |
| F4 | Un appui extérieur ferme ce panneau avec `outside-press`. Un appui dans l'ancre, le panneau ou `inside` ne le ferme pas |
| F5 | `close()` attend l'animation de sortie, puis replace le panneau à sa position d'origine. Il résout après la restauration. Un second `close()` pendant la fermeture retourne la même sortie en attente, y compris lorsqu'il est appelé depuis `onOpenChange(false)` ; l'attente de l'animation commence après le retour de ce callback |
| F6 | `open()` pendant une sortie annule la restauration en attente ; le panneau reste dans le portal |
| F7 | `parent` relie un panneau flottant enfant à un `FloatingHandle` ou `LayerHandle` parent. Fermer ou libérer le parent ferme les enfants ouverts avec `"parent-dismissed"`, et les appuis à l'intérieur d'un enfant comptent comme à l'intérieur du parent (E12) |
| F8 | `restoreFocus` restaure le focus après une fermeture par Escape ou appui extérieur, ou lorsque le focus était à l'intérieur du panneau |
| F9 | `destroy()` alors qu'ouvert libère tout, restaure le panneau et n'appelle pas `onOpenChange` |
| F10 | `onOpenChange` est appelé une fois par changement d'état ouvert ; un panneau fermé signale sa raison une fois |
| F11 | `resolvePortalTarget(anchor)` retourne la cible utilisée par `"auto"` : le contenu de la couche modale ouverte la plus interne contenant l'ancre, sinon `document.body` ; `null` sans document. Un framework rend dedans et passe `portal: null` |

**`/position`, `strategy: "absolute"`.** `offsetParent` désigne un `body`, `td`, `th` ou `table` statique, qui ne contiennent aucun enfant absolu. Ceux-ci sont ignorés ; un élément de document non positionné représente le bloc englobant initial (rectangle du viewport plus défilement de la page). Le défilement de la page n'est jamais ajouté en plus d'un rectangle de body ou html, qui l'inclut déjà.
