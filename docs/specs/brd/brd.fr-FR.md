# BRD — Refactorisation de l'écosystème Zealakit Headless & @zealakit/ui-engine

Nov 23, 2026 · @nqhed

## 1. Informations sur le document et résumé

| Élément | Contenu |
| --- | --- |
| Projet | Refactorisation de l'écosystème Zealakit Headless autour de `@zealakit/ui-engine` |
| Version | 2.0 (remplace le BRD 1.1 du 23/11/2026) |
| Périmètre | overlay, omniselect, chrono, datagrid, disclosure, notice, pattern-input, quill (non encore initialisé) |
| Base | Audit direct des dépôts dans `starup-projects` le 23/11/2026 |

Décision centrale : construire `@zealakit/ui-engine` comme couche 0, extraite du code de `overlay-core` plutôt que réécrite de zéro. Le code copié n'a pas encore été vérifié ; lors de l'implémentation, il doit être corrigé pour correspondre à la spécification technique (document séparé), et non l'inverse. Tous les `*-core` importent l'engine ; aucun core n'importe un autre core. L'engine est publié en premier, et les dépôts sont mis à niveau ensuite par lots avec contrôle de version.

Principales différences par rapport au BRD 1.1 :

- Séparer deux problèmes : les dépendances horizontales (résolubles immédiatement, sans engine) et la coordination d'état à l'échelle de la page (nécessite obligatoirement l'engine).
- L'engine est divisé en deux couches : un kernel stateful très petit et stable ; des utilitaires stateless via des subpaths.
- Le singleton est garanti par `peerDependencies` plus un registre `globalThis` versionné, sans s'appuyer uniquement sur `peerDependencies`.
- Le kernel doit être prêt avant d'écrire quill et la couche bridge datagrid ↔ quill, au lieu d'attendre que tous les paquets soient terminés pour extraire.

## 2. Contexte et état actuel

Chaque paquet headless est un dépôt pnpm workspace distinct, comprenant `core` et les adaptateurs `react`, `vue`, `svelte`, `vanilla`. L'audit du 23/11/2026 donne les résultats suivants.

| Paquet | Version | Core (lignes TS) | Dépendance horizontale | Notes |
| --- | --- | --- | --- | --- |
| overlay | 1.0.1 | \~4.900 | Non | Contient déjà positioning, layer stack, dismissal, focus, scroll-lock, portal, events, animation. `overlay-core` a `@floating-ui/dom` dans `dependencies`. |
| omniselect | 1.0.0-beta.1 | \~2.500 | **Oui** : tous les adaptateurs déclarent `overlay-*` dans `dependencies` | `omniselect-react` ré-exporte le type `Placement` d'overlay dans son API publique. |
| chrono | 1.0.0-beta.1 | \~21.000 | Oui, mais correctement | Popover séparé dans `chrono-picker-*`, déclare overlay dans `peerDependencies`. C'est le modèle de référence à reproduire. |
| datagrid | 0.0.0 / 1.0.0-beta.1 | \~16.000 | Non | `datagrid-react` implémente son propre context menu sans l'enregistrer dans la layer stack partagée. Compilé avec rslib, contrairement aux autres dépôts. |
| notice | 1.0.0-beta.1 | \~3.600 | Non | Possède ses propres announcer, presence, animation, global-state. |
| disclosure | 1.1.0 | \~1.000 (vanilla) | Non | Pas de paquet core ; la logique se trouve dans l'adaptateur vanilla. |
| pattern-input | 1.0.0-beta.1 | \~5.600 | Non | Logique de saisie spécifique, peu de duplication avec les autres paquets. |
| quill | — | — | — | Pas encore de dépôt dans `starup-projects`. |

Code dupliqué confirmé :

- `global-state.ts` identique dans overlay, omniselect, notice et chrono, ne différant que par le namespace de la clé `Symbol.for("@zealakit/<pkg>-core/v1/...")`.
- Announcer : 2 implémentations (notice, chrono).
- Animation / presence : 4 implémentations (overlay, notice, disclosure, omniselect).
- Compteur d'id : un par paquet.

Avancement de `ui-engine` : le dépôt `starup-projects/ui-engine` a été créé et contient une copie du kernel depuis `overlay-core` (layer, focus, events, lifecycle, scroll-lock, utils, types). Il reste 3 fichiers de types superflus (`animation`, `positioner`, `positioning`), pas encore de tests, build propre non confirmé, et `package.json` a encore `private: true`.

## 3. Problèmes à résoudre

Il y a quatre problèmes distincts. Seul P2 nécessite véritablement un engine.

| Code | Problème | Conséquence | Besoin de l'engine ? |
| --- | --- | --- | --- |
| P1 | Dépendance horizontale : omniselect tire overlay via `dependencies`, expose les types d'overlay dans son API | Les utilisateurs installant omniselect tirent overlay ; modifier overlay peut casser omniselect | Non. Utiliser le modèle `chrono-picker` |
| P2 | État global de la page fragmenté : chaque paquet a sa propre layer stack, id, announcer en raison de namespaces différents | Imbriquer quill → datagrid → omniselect fait qu'Esc et le clic extérieur ferment la mauvaise couche et que le focus fuit | **Oui** |
| P3 | Code dupliqué (global-state, announcer, animation, id) | Corriger un bug à un endroit en oublie trois autres ; comportement divergent entre paquets | Recommandé |
| P4 | Engagement Zero-Dependency enfreint : `overlay-core` utilise `@floating-ui/dom` | Contradiction avec le message produit | Oui, si l'engine fournit lui-même le positioning |

De plus, chaque paquet étant un dépôt distinct, lorsque l'engine change, il faut publier puis mettre à jour la version dans 6–7 dépôts. C'est un obstacle opérationnel, pas un défaut technique (voir section 10).

## 4. Objectifs

Objectifs métier :

1. **Installation à la demande :** les utilisateurs n'installent que `ui-engine` et exactement les paquets dont ils ont besoin. Aucun paquet n'entraîne un autre paquet de composant.
2. **Composabilité :** imbriquer plusieurs composants (omniselect dans une cellule datagrid, datagrid dans un document quill) sans conflit de raccourcis clavier, clic droit ou focus. C'est l'avantage concurrentiel clé de Zealakit.
3. **Expérience cohérente :** tous les paquets réagissent de manière uniforme au clavier, à la souris, au tactile et aux lecteurs d'écran.
4. **Respecter l'engagement Zero-Dependency** dans le runtime de l'utilisateur.

Objectifs techniques :

1. Un unique runtime de coordination par page, même si plusieurs copies de l'engine sont installées en double ou si plusieurs frameworks sont mélangés sur la même page.
2. Le kernel a une API réduite et peu changeante ; chaque breaking change du kernel est un événement rare.
3. Une seule implémentation par comportement partagé.
4. Migrer chaque dépôt sans casser les utilisateurs existants sans version majeure ni guide de migration.

## 5. Architecture cible et règles de dépendance

Les dépendances vont uniquement de la couche supérieure vers la couche inférieure. Les cores importent l'engine ; l'engine ne contient et ne connaît aucun core.

&#91;contenu embarqué : architecture cible · 4 couches, dépendances uniquement descendantes\]

Règles obligatoires, vérifiées par lint ou CI :

1. `ui-engine` n'importe aucun paquet `@zealakit/*`.
2. Un `*-core` ne peut importer que `ui-engine`, jamais un autre `*-core`.
3. Un adaptateur ne peut dépendre que de son propre core, plus l'engine en peer.
4. Les dépendances croisées entre deux composants ne peuvent exister que dans un paquet composite, et uniquement sous forme de `peerDependencies`.
5. Ne pas ré-exporter les types d'un autre paquet dans l'API publique. Les types partagés (par ex. `Placement`) résident dans l'engine.

## 6. Périmètre de ui-engine

L'engine comporte deux couches avec des niveaux d'engagement de stabilité différents. Le kernel est le protocole entre paquets et ne doit donc presque jamais changer. Les utilities peuvent évoluer plus rapidement.

| Module | Couche | Entry | Source d'extraction | Paquets consommateurs principaux |
| --- | --- | --- | --- | --- |
| global-state (registre versionné) | Kernel | `@zealakit/ui-engine` | overlay, omniselect, notice, chrono | Tous |
| Layer stack & dismissal (Esc, clic extérieur, ordre des couches) | Kernel | `@zealakit/ui-engine` | `overlay-core/layer` | overlay, omniselect, datagrid, chrono-picker, quill |
| Focus scope (confinement, restauration, distinction clavier/souris) | Kernel | `@zealakit/ui-engine` | `overlay-core/focus` | overlay, omniselect, datagrid, disclosure |
| Scroll lock | Kernel | `@zealakit/ui-engine` | `overlay-core/scroll-lock` | overlay, boîtes de dialogue |
| Id | Kernel | `@zealakit/ui-engine` | tous les paquets | Tous |
| Announcer (live region) | Kernel | `@zealakit/ui-engine` | notice, chrono | notice, omniselect, chrono, pattern-input |
| Positioning (maison, remplace `@floating-ui/dom`) | Utility | `/position` | `overlay-core/positioning` | overlay, omniselect, chrono-picker, barre d'outils quill |
| Presence & animation | Utility | `/presence` | overlay, notice, disclosure, omniselect | notice, overlay, disclosure |
| Keyboard : roving focus, typeahead, list nav | Utility | `/keyboard` | omniselect, overlay menu | omniselect, disclosure, chrono |
| Pointer : outside press, primary pointer, long press | Utility | `/pointer` | `overlay-core/events` | datagrid, quill, overlay, ripple |
| Store léger (subscribe/notify) | Utility | `/store` | omniselect, chrono | les `*-core` |

Périmètre 1.0 : kernel (global-state, layer stack, focus scope, scroll lock, id, announcer) ainsi que /pointer, /keyboard, /position. /presence et /store relèvent d'après la 1.0, selon les besoins ; par conséquent, la migration des animations de notice, disclosure et omniselect vers /presence ne se fera qu'à la sortie de /presence.

Hors périmètre :

- CSS, couleurs, typographie : relèvent d'une future couche d'interface, pas encore construite et sans nom officiel.
- Logique métier propre à chaque paquet : grid navigation de datagrid, drag engine de chrono, lexer de pattern-input. À n'extraire que lorsqu'au moins 2 paquets partagent la même sémantique.
- Code lié à un framework (hook, composable, rune) : appartient à l'adaptateur.
- Contrôleurs d'overlay (tooltip, context menu, popover) : restent dans `overlay-core`.

Protocole singleton : tout état à l'échelle de la page réside sous la clé `Symbol.for("@zealakit/ui-engine/v<N>/<name>")`. Deux copies de l'engine partageant `v<N>` partagent le même état. Lorsque la structure d'état change, `N` doit être incrémenté ; cela ne peut se faire qu'avec une version majeure de l'engine.

## 7. Changements par paquet

| Paquet | Changements | Niveau de version | Breaking pour les utilisateurs ? |
| --- | --- | --- | --- |
| ui-engine (nouveau) | Finaliser le kernel, écrire les tests, retirer `private`, publier `1.0.0-beta.1` puis `1.0.0` | 1.0.0-beta.1 → 1.0.0 | Non (nouveau paquet) |
| overlay | `overlay-core` importe le kernel depuis l'engine, conserve tous les anciens exports via re-export ; déclare l'engine en peer ; puis remplace `@floating-ui/dom` par `/position` | 1.x minor, puis 2.0 lors de la suppression des anciens exports | Uniquement lors du passage en 2.0 |
| omniselect | Séparer popover vers `omniselect-popover-*` (modèle chrono-picker), passer overlay en peer ; retirer le re-export `Placement` ; core utilise l'engine pour id, announcer, presence, typeahead | 1.0.0 (actuellement en beta) ou 2.0 | **Oui**, guide de migration requis |
| chrono | `chrono-core` utilise l'engine pour id, announcer, global-state ; picker conserve le modèle actuel | minor | Non |
| datagrid | Le context menu et l'éditeur de cellule s'enregistrent dans la layer stack et le focus scope de l'engine ; standardiser la toolchain de build avec les autres dépôts (utilise actuellement rslib) | pré-1.0 | Non (pas encore stable) |
| notice | Utiliser announcer, presence, id, global-state de l'engine ; region focus et raccourcis utilisent focus scope | minor | Non |
| disclosure | L'animation utilise `/presence` ; envisager d'extraire `disclosure-core` pour homogénéiser la structure | minor | Non |
| pattern-input | Utiliser uniquement id et announcer de l'engine | minor | Non |
| quill (nouveau) | Construit de zéro sur l'engine ; la barre d'outils flottante utilise `/position`, les menus utilisent layer stack | — | — |
| Editor bridge datagrid ↔ quill | Paquet composite, peer : `datagrid-*` + `quill-*` + engine ; isole les événements et synchronise undo/redo | — | — |

## 8. Scénarios d'utilisation clés

**Scénario 1 : installation à la demande.** L'utilisateur installe `@zealakit/ui-engine`, `@zealakit/datagrid-react` et `@zealakit/omniselect-react`. Aucun paquet overlay n'apparaît dans `node_modules`. Pour avoir un dropdown flottant pour omniselect, il installe en plus `omniselect-popover-react` et `overlay-react`.

**Scénario 2 : imbrication sur 3 niveaux quill → datagrid → omniselect.** L'utilisateur insère un tableau dans un document via le bridge, fait un clic droit pour ouvrir le menu de colonne, puis ouvre omniselect dans une cellule. Tous s'enregistrent dans la même layer stack et le même focus scope.

1. Esc 1re fois : ferme la liste omniselect, le focus revient à la cellule en cours d'édition.
2. Esc 2e fois : quitte le mode édition de cellule, le focus revient à la cellule dans la grille.
3. Esc 3e fois : replace le curseur dans le texte quill juste après le tableau.
4. Clic en dehors d'omniselect mais toujours dans le tableau : ferme uniquement la couche supérieure, ne quitte pas le mode édition de cellule.
5. Clic droit dans le tableau ouvre le menu de datagrid, pas le menu de quill.

**Scénario 3 : notifications système.** Lorsqu'un nouveau toast apparaît, `/presence` coordonne l'animation d'entrée/sortie, et announcer diffuse le contenu via la live region partagée. La position de saisie actuelle de l'utilisateur n'est pas perdue.

**Scénario 4 : mélange de frameworks ou installation en double.** La page contient overlay-react et omniselect-vue (par ex. dans des micro-frontends), ou npm installe deux copies de l'engine à cause de plages de versions divergentes. Les deux partagent toujours une même layer stack via le registre `globalThis`, tant qu'ils partagent le même protocole `v<N>`.

## 9. Exigences non fonctionnelles

| Code | Exigence | Méthode de vérification |
| --- | --- | --- |
| NFR-1 | Zero-dependency : `ui-engine` n'a aucune `dependencies` | La CI vérifie le `package.json` de l'engine et de tous les `*-core` |
| NFR-2 | Tree-shake : `sideEffects: false`, chaque groupe d'utilitaires est un subpath export | Bundle de test n'important que `/position`, vérifiant qu'il ne tire ni focus ni announcer |
| NFR-3 | Mesurer et suivre la taille du kernel et de chaque subpath pour détecter toute hausse anormale ; ne pas bloquer la release sur la taille, privilégier la fiabilité | `size-budgets.json` suivant le modèle du dépôt chrono, exécuté en CI |
| NFR-4 | Framework-agnostic : aucun import React, Vue, Svelte ; fonctionne dans les webviews Tauri/Electron | Le lint bloque les imports ; exemple vanilla exécuté en webview |
| NFR-5 | SSR-safe : ne touche pas à `window`/`document` à l'import | Test d'import dans Node sans DOM |
| NFR-6 | Performance : les listeners globaux (keydown, pointerdown) sont attachés une seule fois pour toute la page, pas par couche | Le benchmark datagrid existant ne ralentit pas après migration vers l'engine |
| NFR-7 | Tests indépendants : chaque règle du kernel a des tests unitaires avec happy-dom ; les scénarios imbriqués ont des tests e2e dans de vrais navigateurs | Tests migrés depuis `overlay-core/tests` ; e2e avec Playwright (datagrid a déjà la configuration) |
| NFR-8 | Accessibilité : conforme aux patterns WAI-ARIA APG pour dialog, menu, listbox, grid | Vérification manuelle avec VoiceOver et NVDA pour les scénarios 2 et 3 |

## 10. Versioning, compatibilité et migration

Principe : publier l'engine en premier, modifier les dépôts ensuite. Les dépôts non encore mis à niveau continuent de fonctionner avec les anciennes versions publiées, afin que les utilisateurs existants ne soient pas affectés tant qu'ils ne mettent pas activement à jour leur version.

1. **Déclaration de l'engine :** chaque adaptateur et paquet composite déclare `@zealakit/ui-engine` dans `peerDependencies` (plage `^1`) et `devDependencies`. L'engine ne doit pas être bundlé dans l'adaptateur.
2. **Migration non-breaking (minor) :** le paquet passe à l'engine tout en conservant tous les anciens exports publics via re-export. Les anciens exports sont marqués `@deprecated` et ne sont supprimés qu'à la version majeure suivante.
3. **Breaking (major) :** suppression d'une dépendance horizontale (omniselect → overlay), suppression d'un type exposé ou suppression d'anciens exports. Chaque version majeure inclut un guide de migration dans README et CHANGELOG.
4. **Une nouvelle peer est aussi breaking :** l'utilisateur doit installer l'engine lui-même. Si une peer est ajoutée dans une version mineure, il faut un avertissement clair à l'exécution lorsque l'engine est absent, accompagné des instructions d'installation.
5. **Engine 1.0.0-beta :** phase où l'API n'est pas encore figée. Seul overlay l'expérimente en premier. Une fois que le kernel a fait ses preuves sur overlay, omniselect et datagrid, on fige la `1.0.0`.
6. **Protocole `v<N>` :** distinct du semver du paquet. Incrémenté uniquement lorsque la structure d'état partagée change, et toujours accompagné d'une version majeure de l'engine.
7. **Publication :** utiliser changesets pour enregistrer les changements et synchroniser les versions, car chaque paquet est un dépôt distinct.

Pendant le développement, les dépôts consommateurs peuvent pointer vers l'engine local via `link:` ou `pnpm link`. Il faut revenir aux versions publiées avant la release.

## 11. Feuille de route de mise en œuvre

Changement par rapport au BRD 1.1 : le kernel est fait en premier, quill et le bridge sont faits en dernier. La feuille de route n'a pas de dates fixes ; chaque phase ne démarre qu'après validation du jalon précédent.

&#91;contenu embarqué : feuille de route · 5 phases, 3 jalons de contrôle\]

Mettre en pause le développement des autres bibliothèques jusqu'à la release d'ui-engine pour éviter la perte de contexte. Après la release, réintégrer l'ensemble des UI headless. La suppression de la dépendance horizontale (omniselect → overlay) se situe en Phase 2, car la faire plus tôt casserait les applications.

## 12. Risques et mesures d'atténuation

| Risque | Impact | Mesure d'atténuation |
| --- | --- | --- |
| L'engine devient un "god package" | Chaque breaking change entraîne une version majeure de tout l'écosystème | Séparer kernel et utilities ; n'extraire dans l'engine que lorsqu'au moins 2 paquets partagent la même sémantique ; revoir l'API du kernel avant la 1.0 |
| Copies multiples de l'engine dans `node_modules` | Deux layer stacks, Esc ferme la mauvaise couche | Peer `^1` plus registre `globalThis` versionné (scénario 4) |
| Casser les utilisateurs existants lors de la séparation d'omniselect | Erreurs de module manquant, perte du type `Placement` | Publier une majeure ou profiter du statut beta ; guide de migration ; conserver des re-exports deprecated pendant une version |
| Réécrire positioning pour remplacer `@floating-ui/dom` introduit des bugs de positionnement | Popover décalé, mauvais retournement aux bords | Faire après le kernel ; exécuter des tests comparatifs face à floating-ui sur la même suite de cas avant remplacement |
| Des dépôts séparés ralentissent le développement simultané de l'engine et des paquets consommateurs | Publication et montée de version incessantes, dérive de version facile | Garder des dépôts séparés dans l'org (décidé, pas de monorepo) ; utiliser `pnpm link` en développement parallèle |
| Sémantique divergente entre implémentations dupliquées (ex. 4 versions d'animation) | Après fusion, le comportement d'un paquet change silencieusement | Écrire des tests comportementaux pour chaque implémentation avant fusion ; fusionner paquet par paquet, pas tout d'un coup |
| quill et bridge écrits avant la stabilisation du kernel | Ajout d'une autre implémentation layer/focus à fusionner plus tard | Blocage : quill ne démarre qu'après le jalon G1 (section 11) |
| Ressource d'une seule personne, plusieurs dépôts | Délais étirés, risque d'abandon en cours de route | Chaque phase apporte une valeur autonome en cas d'arrêt ; prioriser overlay, omniselect, datagrid |

## 13. Critères d'acceptation

- [ ] Aucun paquet `*-core` ni adaptateur n'a d'autre paquet de composant dans `dependencies`. Les dépendances croisées ne se trouvent que dans les paquets composites, en tant que peer.
- [ ] Installer datagrid-react + omniselect-react dans un projet vide : `node_modules` contient exactement un `@zealakit/ui-engine` et aucun paquet overlay.
- [ ] `ui-engine` et tous les `*-core` ont des `dependencies` vides (y compris suppression de `@floating-ui/dom`).
- [ ] Plus aucun fichier `global-state.ts` ni d'announcer propre dans les paquets ; toutes les clés d'état global de page sont sous le namespace `@zealakit/ui-engine/v<N>`.
- [ ] E2e scénario 2 réussi sur Chromium, Firefox, WebKit : 3 appuis Esc ferment dans le bon ordre, clic extérieur ferme uniquement la couche supérieure, clic droit ouvre le bon menu.
- [ ] E2e scénario 4 réussi : overlay-react et omniselect-vue sur la même page partagent la même layer stack.
- [ ] La taille de chaque entry est mesurée et consignée (ne bloque pas la release) ; le benchmark datagrid ne ralentit pas.
- [ ] Chaque version majeure dispose d'un guide de migration ; les utilisateurs de versions mineures n'ont pas à modifier leur code.

## 14. Décisions de conception

| Question | Options | Proposition |
| --- | --- | --- |
| Organisation des dépôts | Un dépôt distinct par paquet dans l'org zealakit (décidé). Monorepo écarté | Garder des dépôts séparés ; engine minimaliste, partagé via npm. Décidé |
| Positioning | Garder `@floating-ui/dom` / Écrire en interne dans `/position` | Écrire en interne dans /position pour préserver Zero-Dependency ; fait partie de la 1.0, overlay doit retirer @floating-ui/dom avant le passage de l'engine en 1.0. Décidé |
| Séparation d'omniselect | Nouvelle majeure / Profiter du statut `1.0.0-beta` | Faire en Phase 2, après la release de l'engine ; si omniselect est encore en beta, fusionner dans 1.0.0 |
| Budget de taille du kernel et des subpaths | Mesurer et suivre ; ne pas bloquer la release sur la taille | Mesurer après un build propre, consigner dans le README ; la qualité et la réduction des bugs priment sur la taille. Décidé |
| disclosure a-t-il son propre paquet core ? | Garder la logique dans vanilla / Extraire `disclosure-core` | Extraire, pour que tous les paquets aient la même structure |
| Nommage | `ui-engine` (BRD) / `client engine` (ancien diagramme) | Uniformiser sur `@zealakit/ui-engine` |
| Toolchain de build | tsc (majorité des dépôts) / rslib (datagrid) | Uniformiser sur une seule approche, à décider lors de la mise à niveau de chaque dépôt |
| Fond inert pour modal | Dans overlay / Dans l'engine | Garder dans overlay (comptage de références interne), appliqué uniquement aux couches modales ; déplacer dans l'engine lorsqu'un deuxième paquet aura besoin de modal. Décidé |
| Overlay parallèle (non-modal) | Modal par défaut / Permettre de désactiver chaque comportement | Comportement sûr par défaut ; le développeur désactive chaque option sur la couche (modal, outsidePress, escapeKey). Détails dans la spécification technique section 4. Décidé |
| Conventions d'API | type ou interface ; nommage des fonctions ; préfixe d'id | Utiliser type, pas interface ; les fonctions créant des ressources à libérer s'appellent create\* ; les id ont le préfixe zealakit-. Détails dans la spécification technique. Décidé |
