# @zealakit/ui-engine Integration Guide

[English](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.en-US.md) | [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.vi-VN.md) | [中文](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.zh-CN.md) | [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ru-RU.md) | [Español](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.es-ES.md) | [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ja-JP.md) | [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.lo-LA.md) | [Français](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.fr-FR.md) | [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.de-DE.md)

Ce guide explique comment installer, composer et publier des applications ou des bibliothèques de composants construites sur `@zealakit/ui-engine` (`1.0.0-rc.1`).

## 1. Installation & Dependency Rules

### In an application

Installez `@zealakit/ui-engine` une seule fois à côté des paquets Zealakit UI que vous utilisez :

```bash
pnpm add @zealakit/ui-engine
```

### In a component library

Déclarez toujours `@zealakit/ui-engine` dans `peerDependencies` et `devDependencies` — jamais dans `dependencies`, et ne l’embarquez jamais dans la sortie de votre paquet :

```json
{
  "peerDependencies": {
    "@zealakit/ui-engine": "^1.0.0-rc.1"
  },
  "devDependencies": {
    "@zealakit/ui-engine": "^1.0.0-rc.1"
  }
}
```

Les 8 points d’entrée publics suivent SemVer à partir de `1.0.0` (`@zealakit/ui-engine/internal` a été supprimé avant `1.0.0` selon `D37`). Importez `acquireInteractionLock` et les utilitaires de gestes depuis `@zealakit/ui-engine/drag`, et `createRegion` / `createModalBackground` depuis `@zealakit/ui-engine`.

## 2. Public Subpaths

| Subpath | Purpose | Key Exports |
| --- | --- | --- |
| `@zealakit/ui-engine` | Runtime du noyau à l’échelle de la page | `createLayer`, `createFocusScope`, `createScrollLock`, `createModalBackground`, `createRegion`, `getOwningRegion`, `announce`, `clearAnnouncements`, `createId`, `getModality`, `subscribeModality`, `focusElement`, `getFocusableElements`, `isFocusable` |
| `@zealakit/ui-engine/floating` | Cycle de vie complet des surfaces flottantes | `createFloating`, `resolvePortalTarget` |
| `@zealakit/ui-engine/position` | Géométrie synchrone et mise à jour automatique | `computePosition`, `autoUpdate` |
| `@zealakit/ui-engine/presence` | Coordination des animations de sortie CSS/WAAPI | `createPresence`, `waitForExit` |
| `@zealakit/ui-engine/keyboard` | Roving focus, typeahead, IME, raccourcis | `createRovingFocus`, `createTypeahead`, `createActiveDescendant`, `createCompositionGuard`, `isImeComposing`, `parseShortcut`, `matchShortcut`, `createSeparatorKeys`, `handleSeparatorKey` |
| `@zealakit/ui-engine/pointer` | Appui long tactile/stylet et menu contextuel | `createLongPress`, `onContextMenu`, `isPointerInside`, `isPrimaryPointer` |
| `@zealakit/ui-engine/drag` | Sessions de glisser-déposer sûres | `createDragSession`, `createAutoScroll`, `getDropZone`, `clampPoint`, `snapToStep`, `snapToGrid` |
| `@zealakit/ui-engine/clipboard` | Lecture sûre de `DataTransfer` et validation d’URL | `readDataTransfer`, `parseUriList`, `isSafeUrlScheme` |

## 3. Core Recipes

### Modal Dialog

Combinez `createLayer`, `createFocusScope`, `createScrollLock` et `createModalBackground` afin que les dialogues imbriqués, popovers et verrouillages de défilement se coordonnent sur toute la page :

```ts
import {
  createFocusScope,
  createLayer,
  createModalBackground,
  createScrollLock,
} from "@zealakit/ui-engine";

function openDialog(dialogEl: HTMLElement, onClose: () => void) {
  const unlockScroll = createScrollLock();
  const restoreBackground = createModalBackground(dialogEl);
  const scope = createFocusScope({
    container: dialogEl,
    trap: true,
    initialFocus: "first",
    returnFocus: true,
  });

  const layer = createLayer({
    element: dialogEl,
    modal: true,
    onDismiss: () => {
      cleanup();
      onClose();
    },
  });

  scope.activate();

  function cleanup() {
    layer.release();
    scope.deactivate();
    restoreBackground();
    unlockScroll();
  }

  return cleanup;
}
```

### Floating Popover or Menu

Utilisez `@zealakit/ui-engine/floating` lorsque vous souhaitez combiner positionnement, `autoUpdate`, résolution de portail, fermeture des couches et gestion optionnelle du focus :

```ts
import { createFloating } from "@zealakit/ui-engine/floating";

const floating = createFloating({
  anchor: triggerButton,
  floating: () => popoverEl,
  placement: "bottom-start",
  offset: 8,
  flip: true,
  shift: true,
  portal: "auto",
  inside: [triggerButton],
  onOpenChange: (open) => {
    popoverEl.hidden = !open;
  },
});

triggerButton.addEventListener("click", () => {
  if (floating.isOpen) {
    void floating.close();
  } else {
    floating.open();
  }
});
```

### Keyboard Roving Focus & Vietnamese Typeahead

```ts
import { createRovingFocus, createTypeahead } from "@zealakit/ui-engine/keyboard";

const getItems = () => [...listbox.querySelectorAll<HTMLElement>('[role="option"]')];

const roving = createRovingFocus({
  container: listbox,
  items: getItems,
  orientation: "vertical",
  loop: true,
});

const typeahead = createTypeahead({
  items: getItems,
  getActiveIndex: () => getItems().indexOf(document.activeElement as HTMLElement),
  onMatch: (el) => el.focus(),
});

listbox.addEventListener("keydown", (event) => {
  if (typeahead.handleKeyDown(event)) {
    event.preventDefault();
  }
});
```

### Exit Animations (`@zealakit/ui-engine/presence`)

```ts
import { createPresence } from "@zealakit/ui-engine/presence";

const presence = createPresence(panel, {
  onExitComplete: () => panel.remove(),
});

panel.dataset.state = "closed";
presence.exit();
```

## 4. Server Rendering (SSR)

- L’importation de n’importe quel sous-chemin de `@zealakit/ui-engine` n’a aucun effet de bord et ne touche jamais `window` ni `document` lors de l’évaluation du module.
- Réservez `createId()` au code purement client ou vanilla ; utilisez la primitive d’ID sûre pour l’hydratation de votre framework (`useId` dans React/Vue, `$props.id()` dans Svelte 5) pendant le SSR.

## 5. Security & CSP Guarantees

- N’utilise jamais `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval` ni `style.cssText`.
- Écrit tous les styles via CSSOM (`element.style.setProperty`), préservant les politiques CSP strictes et Trusted Types.
- La coordination globale de page utilise des clés versionnées `Symbol.for("@zealakit/ui-engine/v1/...")` sur `globalThis`, en supposant que les scripts de la même origine sont fiables.

## 6. Further Reading

- [Vue d’ensemble (Français)](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.fr-FR.md)
- [Contrat Protocol v1](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.fr-FR.md)
- [Spécification du moteur](https://github.com/zealakit/ui-engine/blob/main/docs/specs/ui-engine-spec/ui-engine-spec.fr-FR.md)
- [Décisions d’architecture](https://github.com/zealakit/ui-engine/blob/main/docs/specs/decisions/decisions.fr-FR.md)
- [Changelog](https://github.com/zealakit/ui-engine/blob/main/CHANGELOG.md)
