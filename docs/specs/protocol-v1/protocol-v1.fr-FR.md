# Protocole v1 (contrat publié)

`@zealakit/ui-engine` conserve chaque objet à l'échelle de la page sur `globalThis` sous `Symbol.for("@zealakit/ui-engine/v1/<name>")`. Deux copies de l'engine (installations en double, micro-frontends) partagent donc une seule layer stack, une seule pile de focus-scope, un seul scroll lock, une seule séquence d'id, un seul announcer et un seul hub de listeners par document.

`PROTOCOL = 1` fait partie de la clé. Un engine `v2` peut coexister à côté de `v1` sans le voir. Ce fichier est le contrat exact de `v1` ; `tests/protocol.test.ts` (`[§3.2]`) vérifie chaque forme d'état par rapport à celui-ci.

## Règles

1. **Additif uniquement.** Après la `1.0.0`, un champ ne peut être ajouté qu'en tant que *optionnel*. Changer un type,
   changer la signification ou supprimer un champ nécessite `PROTOCOL = 2` et une release majeure de l'engine.
2. **Validation à la lecture.** Une métadonnée manquante/erronée ou une forme rejetée est remplacée, jamais crue sur parole.
   Les métadonnées sont un `Symbol.for("@zealakit/ui-engine/state-meta")` non énumérable contenant
   `{ protocol, version }`.
3. **Tant que non publié (D23)**, les formes peuvent encore changer, mais chaque modification met à jour ce fichier et le
   test de forme dans le même commit.
4. **Aucun nœud DOM avant l'existence de `document`.** Les états `layers` et `focus-scopes` existent sur le serveur ; les éléments de région n'apparaissent qu'une fois `document` disponible (`announcer`). `createId` utilise un compteur local lorsque `document` est `undefined` afin que les requêtes SSR ne mutent jamais `globalThis`, initialise l'état `ids` depuis ce compteur si `document` apparaît ensuite dans le même runtime et valide que `next` est un entier sûr `< Number.MAX_SAFE_INTEGER`.
5. Les collections indexées par des objets de page sont `Set`, `Map` ou `WeakMap` ; les documents sont des clés `WeakMap` afin que
   les documents détachés ne soient pas retenus (`listeners`, `modal-background`).
6. **Sécurité de non-extensibilité.** `writeMeta` lève une `TypeError` si une fabrique d'état retourne un objet non extensible afin d'éviter une réinitialisation silencieuse du singleton. Le suivi des avertissements de discordance de version protège contre les objets externes non extensibles et les descripteurs `state-warned` non configurables, en basculant vers une `WeakMap` partagée sur `globalThis` sous `Symbol.for("@zealakit/ui-engine/state-warned-fallback")` (ou locale au module si `globalThis` n'est pas extensible).

## Modèle de confiance

L'état global de page sous `Symbol.for("@zealakit/ui-engine/v1/...")` est modifiable par tout script de même origine. Les validateurs protègent l'engine contre les formes manquantes ou malformées — y compris l'état écrit par une autre copie ou une version obsolète — pas contre du code hostile. Le protocole suppose donc que le code de même origine est de confiance ; n'exécutez pas de scripts non fiables sur la même origine.

## `layers`

| Champ | Type | Requis | Signification |
| --- | --- | --- | --- |
| `stack` | `LayerRecord[]` | oui | Ordre d'enregistrement ; le dernier est au sommet. |
| `subscribers` | `Set<(layers) => void>` | oui | Listeners de `subscribeLayers`. |
| `listeners` | `{ keydown, pointerdown }` | oui | Cleanups pour les listeners de dismissal partagés (les deux peuvent être `null`). |

Champs de `LayerRecord` : `id: string`, `handle: LayerHandle`, `options: NormalizedLayerOptions`, `released: boolean`.

## `focus-scopes`

| Champ | Type | Requis | Signification |
| --- | --- | --- | --- |
| `stack` | `FocusScopeRecord[]` | oui | Scopes actifs, le dernier est au sommet. |
| `modality` | `"keyboard" \| "pointer" \| "virtual"` | oui | Modalité de saisie actuelle (D7/D17). |
| `modalitySubscribers` | `Set<(modality) => void>` | oui | Listeners de `subscribeModality`. |
| `trackingRetainers` | `number` | oui | Compteur de références maintenant les listeners de modalité actifs. |
| `tracking` | `{ keydown, pointerdown, focusin, resetTimer }` | oui | Cleanups/timer de suivi des listeners (chacun peut être `null`). |
| `hadInputInTask` | `boolean` | oui | D17 : si une saisie a eu lieu dans cette tâche. |
| `listeners` | `{ keydown, focusin, focusout }` | oui | Listeners partagés de focus/dismissal (chacun peut être `null`). |

## `scroll-lock`

| Champ | Type | Requis | Signification |
| --- | --- | --- | --- |
| `count` | `number` | oui | Compteur de références ; `0` signifie déverrouillé. |
| `saved` | `SavedScrollLockStyles \| null` | oui | Styles en ligne capturés au premier verrouillage ; `null` lorsque déverrouillé. |

`SavedScrollLockStyles` = `{ overflow: SavedProperty; paddingRight: SavedProperty }` où `SavedProperty` = `{ value: string; priority: string }`.

## `ids`

| Champ | Type | Requis | Signification |
| --- | --- | --- | --- |
| `next` | `number` | oui | Prochain entier ≥ 1 ; les id sont `zealakit-<prefix>-<n>`. |

## `announcer`

| Champ | Type | Requis | Signification |
| --- | --- | --- | --- |
| `regions` | `{ polite: HTMLElement \| null; assertive: HTMLElement \| null }` | oui | Live regions créées paresseusement. |
| `pending` | `{ polite: slot; assertive: slot }` | oui | Identifiants de frame/clear en attente par niveau de politesse. |

`slot` = `{ frame: number \| Timeout \| null; clear: Timeout \| null }`.

## `gestures`

Un seul geste actif à l'échelle de la page (glisser, redimensionner, déplacer un bloc), revendiqué par le listener le plus interne qui franchit son seuil de mouvement (§13).

| Champ | Type | Requis | Signification |
| --- | --- | --- | --- |
| `owner` | `GestureRecord \| null` | oui | Le détenteur actuel, ou `null` lorsque la page est inactive. |

`GestureRecord` = `{ id: string; kind: string; element: ElementSource; pointerId: number \| null; cancel: (reason: string) => void; mounted?: boolean }`. `mounted` est additif et optionnel : il est défini une fois que l'élément s'est résolu vers un nœud connecté, afin que l'élagage E19 ne confonde jamais un élément pas encore monté avec un élément supprimé.

Note de confiance : comme tout état v1, celui-ci est modifiable par tout script de même origine. Le validateur rejette une mauvaise forme (un owner non-record, un `cancel` manquant) et l'état est recréé, mais il ne peut pas empêcher du code hostile de prendre la revendication.

## `regions`

Régions de focus et cycle F6 (§14).

| Champ | Type | Requis | Signification |
| --- | --- | --- | --- |
| `records` | `Map<string, RegionRecord>` | oui | Régions enregistrées par id. |
| `lastFocused` | `WeakMap<Element, Element>` | oui | Élément de région → le dernier élément focalisé à l'intérieur. |
| `detach` | `(() => void) \| null` | oui | Libère les abonnements partagés `keydown`/`focusin` ; `null` lorsque inutilisé. |

`RegionRecord` = `{ id: string; element: ElementSource; parent: string | null; label: string | null; mounted?: boolean }`. `mounted` est additif et optionnel : il est défini une fois que l'élément s'est résolu vers un nœud connecté, afin que l'élagage E21 ne supprime jamais une région qui n'a pas encore été montée.

`parent` ne décide jamais de l'appartenance (c'est le confinement dans `getOwningRegion`) ; il ordonne uniquement le cycle F6, en visitant un enfant enregistré juste après son parent plutôt qu'à sa propre position dans le document. Un cycle n'inclut que les régions dont l'élément appartient au document parcouru ; les listeners partagés vivent sur le document où s'exécute la copie de l'engine, de sorte qu'une iframe parcourt ses propres régions.

Note de confiance : identique à `gestures`. Tout script de même origine peut ajouter, supprimer ou renommer une région ; le validateur rejette uniquement une mauvaise forme (un `records` non-`Map`, un enregistrement malformé) et recrée l'état.

## `interaction-lock`

Verrouillage global de page du curseur et de la sélection de texte maintenu pendant qu'un geste s'exécute (§13.7, X24). Compté par références à travers chaque copie de l'engine sur la page, afin que les glissements imbriqués restaurent la page exactement une fois.

| Champ | Type | Requis | Signification |
| --- | --- | --- | --- |
| `count` | `number` | oui | Compteur de références ; `0` signifie que la page est déverrouillée. |
| `cursor` | `string \| null` | oui | La valeur de curseur actuellement appliquée, ou `null`. |
| `saved` | `SavedInteractionStyles \| null` | oui | Valeurs de page capturées lors de la première acquisition ; `null` lorsque déverrouillé. |
| `owners` | `Map<string, InteractionLockRequest>` | oui | Id du verrou → la requête actuellement souhaitée par ce verrou. |

`SavedInteractionStyles` = `{ cursor: SavedProperty; userSelect: SavedProperty; webkitUserSelect: SavedProperty }` utilisant le même type `SavedProperty` que `scroll-lock`. `InteractionLockRequest` = `{ cursor: string | null; userSelect: string | null; gestureId: string | null }`.

Note de confiance : identique à `gestures`. Le validateur rejette un `owners` non-`Map`, un `count` négatif ou non fini, et un enregistrement `saved`/requête malformé, puis recrée l'état.

## `listeners`
Le niveau supérieur est un `WeakMap<Document, DocumentListeners>` (un hub par document). Chaque entrée :

| Champ | Type | Requis | Signification |
| --- | --- | --- | --- |
| `keydown` | `ListenerHub` | oui | Listener en phase bubble pour Escape. |
| `pointerdown` | `ListenerHub` | oui | Listener en phase capture pour l'appui extérieur. |
| `focusin` | `ListenerHub` | optionnel (D8) | Listener en phase capture ; ajouté sur place pour les anciennes copies. |
| `focusout` | `ListenerHub` | optionnel (D8) | Listener en phase capture ; ajouté sur place pour les anciennes copies. |

`ListenerHub` = `{ subscriptions: Set<{ handler, passive }>; listener: ((event) => void) | null; passive: boolean }`. Les listeners sont attachés à l'arrivée du premier abonné et retirés avec le dernier.

## `modal-background`
Le niveau supérieur est un `WeakMap<Document, ModalBackgroundState>` créé paresseusement uniquement lorsque `document` existe :

| Champ | Type | Requis | Signification |
| --- | --- | --- | --- |
| `entries` | `Element[][]` | oui | Pile des ensembles de racines modales actives ; l'entrée supérieure définit la frontière non-inerte active. |
| `hidden` | `Map<HTMLElement, SavedAttributes>` | oui | Éléments frères de premier niveau de `document.body` actuellement marqués `inert` + `aria-hidden="true"` et leurs valeurs d'origine `{ inert: string \| null; ariaHidden: string \| null }`. |

La libération d'une entrée la dépile de `entries` et réapplique l'entrée supérieure précédente, ou restaure tous les attributs sauvegardés et supprime l'entrée du document lorsque `entries` devient vide.
