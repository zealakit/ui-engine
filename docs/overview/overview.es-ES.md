# @zealakit/ui-engine

[English](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.en-US.md) | [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.vi-VN.md) | [中文](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.zh-CN.md) | [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ru-RU.md) | [Español](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.es-ES.md) | [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ja-JP.md) | [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.lo-LA.md) | [Français](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.fr-FR.md) | [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.de-DE.md)

![Zealakit UI Engine cover](https://github.com/zealakit/ui-engine/blob/main/assets/images/ui-engine-cover.jpg?raw=true)

Núcleo agnóstico del framework compartido por los paquetes de Zealakit UI: un único runtime en toda la página que coordina el cierre de capas, los ámbitos de foco (focus scopes), el bloqueo de scroll y los identificadores para cada copia del motor en la página. Cero dependencias en tiempo de ejecución, sin runtime de framework, sin estilos.

Estado: **`1.0.0-beta.3` — prelanzamiento beta; las APIs pueden cambiar hasta `1.0.0`.** La especificación técnica y las decisiones tomadas durante la implementación viven en [`docs/specs/`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/).

> **Note**
> `@zealakit/ui-engine` es un núcleo agnóstico del framework y un conjunto de utilidades para construir overlays, menús y otras interfaces en capas. No es una biblioteca de componentes: no incluye componentes, CSS ni adaptadores de frameworks. Instálalo una vez por página; los paquetes de Zealakit lo usan como peer dependency.

## API reference

Comienza con la [Guía de integración](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.es-ES.md) y la [Agent Skill](https://github.com/zealakit/ui-engine/blob/main/skills/ui-engine.md). Cada exportación pública lleva TSDoc y se rastrea en informes de API bajo [`etc/ui-engine.api.md`](https://github.com/zealakit/ui-engine/blob/main/etc/ui-engine.api.md) (con un informe por subpath). El contrato global de página entre copias del motor está documentado en [`docs/specs/protocol-v1/protocol-v1.es-ES.md`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.es-ES.md).

Puntos de entrada públicos: `@zealakit/ui-engine`, `/pointer`, `/keyboard`, `/position`, `/floating`, `/presence`, `/drag` y `/clipboard`. La entrada `@zealakit/ui-engine/internal` es solo para paquetes Zealakit: no tiene promesa de SemVer y no se documenta aquí. Solo cambia en una versión **minor** del motor, nunca en un patch, y un paquete que la importa declara el peer como `~<minor>` (durante la beta: exactamente `1.0.0-beta.3`).

## Install

En una aplicación, instala el motor una vez junto a los paquetes Zealakit que impulsa:

```bash
npm install @zealakit/ui-engine @zealakit/overlay-react
```

En un paquete que consume el motor, decláralo como peer **y** dev dependency, y nunca como una dependencia normal:

```json
{
  "peerDependencies": { "@zealakit/ui-engine": "^1.0.0-beta.3", "react": "^18.0.0 || ^19.0.0" },
  "devDependencies": { "@zealakit/ui-engine": "^1.0.0-beta.3" }
}
```

La aplicación es dueña de la única copia instalada. Ningún paquete debe poner el motor en `dependencies` ni empaquetarlo en su propio `dist`. Mantén como máximo una copia instalada; consulta la siguiente sección.

## One engine per page

El estado global de la página vive en `globalThis` bajo claves `Symbol.for` versionadas, no en variables de módulo. Por lo tanto, dos copias del motor (instalaciones duplicadas, dos micro-frontends) comparten una única pila de capas, una pila de foco, un contador de bloqueo de scroll y un contador de id.

El `v1` en cada clave es la versión del **protocolo**. Las copias que comparten un protocolo también comparten estado; la forma del estado solo gana campos opcionales. Un incremento de protocolo ocurre solo con un major del motor, momento en que las versiones antigua y nueva dejan de verse. Si dos versiones del motor comparten `v1`, el motor advierte una vez en desarrollo para facilitar la detección de instalaciones mixtas.

## Trust model

El estado global de página bajo `Symbol.for("@zealakit/ui-engine/v1/...")` es escribible por cualquier script del mismo origen. Los validadores protegen el motor contra formas faltantes o malformadas —incluido el estado escrito por otra copia o una versión obsoleta— no contra código hostil. Por ello, el protocolo asume que el código del mismo origen es de confianza; no ejecutes scripts no confiables en el mismo origen.

## API overview

Todo lo que sigue se exporta desde la raíz del paquete, con TSDoc y ejemplos en las declaraciones de tipos.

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

Cada superficie flotante —popover, menú, diálogo, celda de tabla en edición— registra una capa en una única pila global de página. Solo la pila decide qué cierran Escape y los clics externos, por lo que los componentes nunca adjuntan sus propios listeners al documento.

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

`onDismiss` es la única señal: el motor nunca cierra una capa por ti (§4 regla 5). Escape cierra como máximo una capa por pulsación; un clic externo puede cerrar varias, deteniéndose en la capa bajo el puntero o en una capa modal.

Opciones de cierre y la receta para un overlay paralelo (no modal):

| Option | Default | Parallel overlay |
| --- | --- | --- |
| `modal` | `false` (dialogs pass `true`) | `false` |
| Background inert | tarea del overlay, sigue a `modal` | no aplicable |
| `trap` en el focus scope vinculado | `false`; los diálogos lo activan | `false` |
| `dismiss.outsidePress` | `true` | `false` |
| `dismiss.escapeKey` | `true` | `"ignore"` (o `true` para cerrar con Escape) |
| `dismiss.focusOutside` | `false` | `false` |

Tres reglas evitan que los overlays paralelos rompan otras capas: `escapeKey: false` absorbe Escape (E1) mientras `"ignore"` lo deja pasar hacia abajo (E15); `outsidePress: false` se omite y no actúa como punto de parada (E16); un modal abierto sobre un overlay paralelo lo bloquea (E17).

### Layer stack recipes

Tres patrones cubren la mayoría de los consumidores: una barra de herramientas anclada a un editor, un arrastre que se comporta como capa temporal y un panel en el top layer nativo del navegador. Los paquetes Zealakit usan un gesture claim interno para que solo se ejecute un arrastre por página.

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

Un focus scope mueve el foco adentro al activarse, opcionalmente atrapa Tab y devuelve el foco al desactivarse.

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

El retorno del foco se omite si el usuario ya se movió fuera del ámbito (§5 regla 3). `getModality()` informa el último tipo de entrada (`"keyboard"`, `"pointer"`, `"virtual"`) para estilizar el anillo de foco; `subscribeModality` observa los cambios.

`createRegion({ element, parent, label })` y `getOwningRegion(target)` registran regiones landmark F6 desde la entrada raíz (`D30`).

### Scroll lock

```ts
const unlock = createScrollLock();
unlock(); // idempotent; the page unlocks when the last lock is released
```

Con conteo de referencias en toda la página y entre copias del motor: el primer bloqueo oculta el overflow en `documentElement` y compensa la barra de desplazamiento; el último desbloqueo restaura el `overflow` y `padding-right` en línea previos exactos (incluido `!important`).

`createModalBackground(roots, { exempt })` también lleva conteo de referencias por documento (`E48`), marcando los hermanos no exentos de `body` como `inert` y `aria-hidden="true"` mientras preserva las live regions y restaura los atributos previos al limpiar.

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

Se crea de forma diferida un par de live regions ocultas visualmente para toda la página, compartido por cada copia del motor. Los mensajes se escriben solo con `textContent` (el marcado nunca se interpreta), un mensaje idéntico se limpia y se vuelve a escribir en el siguiente frame para reanunciarse, y la región se limpia por defecto tras 7 segundos (D10). `announce` nunca mueve el foco; usa componentes reales para contenido interactivo. Limitación conocida: algunos lectores de pantalla ignoran las live regions renderizadas fuera de un diálogo `aria-modal` (verificado manualmente en el plan de pruebas de navegador).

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

`/pointer` no tiene estado: añade listeners por elemento y devuelve una función de limpieza. La pulsación larga usa 500 ms y 10 px de movimiento por defecto, solo para táctil y lápiz. `onContextMenu` normaliza el clic derecho del ratón, la tecla ContextMenu / Shift+F10 (centro del elemento) y la pulsación larga táctil (iOS Safari), y previene el menú del navegador.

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

`createRovingFocus` mantiene exactamente un elemento tabulable, mueve el foco con las flechas (consciente de la orientación y RTL), envuelve, soporta Home/End y omite los elementos deshabilitados. `createTypeahead` es un búfer de escritura rápida de 500 ms sin listeners propios (pásale cada `keydown`), empieza después del elemento activo y envuelve, cicla caracteres repetidos y compara sin distinguir mayúsculas ni acentos, incluida la `đ` vietnamita (`"dau"` encuentra `"Đậu"`). El espacio continúa una consulta pero nunca inicia una.

Ambos helpers también disponen de un **index mode** para colecciones virtualizadas, donde solo se renderiza una ventana de los elementos: pasa `count` + `getItemAt` (y opcionalmente `ensureRendered`) a `createRovingFocus`, o `count` + `getTextAt` a `createTypeahead`. El movimiento y el typeahead operan sobre índices lógicos, renderizan un elemento antes de enfocarlo y nunca escanean más de `count` elementos por pulsación. Los dos modos forman una unión discriminada, por lo que mezclar `items` con `count` no compila.

`createCompositionGuard(element, { onStart, onUpdate, onEnd })` rastrea la composición IME de un campo: `composing`, el `data` marcado y `justEnded(event)`, que permanece en `true` el resto de la tarea tras `compositionend` para que el Enter de confirmación en Safari no se trate como comando. `isImeComposing` se reexporta para compartir una sola definición (`isComposing || keyCode === 229`).

`createActiveDescendant(options)` dirige la navegación `aria-activedescendant` manteniendo el foco del DOM en `container` (`E43`), soporta `ensureRendered` asíncrono con cancelación de movimientos obsoletos (`E27`), desplazamiento al elemento más cercano (`E44`) e ignora la composición IME (`E45`).

`parseShortcut` / `matchShortcut` (`E46`) ofrecen coincidencia de atajos multiplataforma (`Mod`) y agnóstica de distribución (`event.code`) filtrando AltGr, teclas muertas y composición IME. `createSeparatorKeys` / `handleSeparatorKey` (`E47`) implementan navegación por teclado WAI-ARIA Window Splitter con soporte RTL y actualizaciones de `aria-value*`.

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

`computePosition` es síncrona (D19) y devuelve `x`, `y`, el `placement` final, `strategy`, `rects` medidos y el `shift` aplicado. Las ubicaciones son los 12 valores de floating-ui con alineación consciente de RTL; las opciones son `offset` (`number | { mainAxis, crossAxis, alignmentAxis }`), `flip`, `shift`, `padding`, `boundary` y `strategy`. No tiene array de middlewares:

| `@floating-ui/dom` | `@zealakit/ui-engine/position` |
| --- | --- |
| `computePosition(ref, el, { middleware: [offset(8), flip(), shift()] })` | `computePosition(ref, el, { offset: 8, flip: true, shift: true })` |
| `autoUpdate(ref, el, update)` | `autoUpdate(ref, el, update)` |
| `middlewareData.arrow` / custom arrow middleware | calcular desde `result.rects` y `result.shift` (D11) |

`autoUpdate` gestiona listeners y observadores por instancia (D20), agrupa actualizaciones a una por frame y limpia todo al destruirse. El arnés de paridad propio del motor lo compara con `@floating-ui/dom` en Chromium, Firefox y WebKit.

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

`createFloating` conecta el posicionamiento, `autoUpdate`, la resolución del destino de portal (`resolvePortalTarget`), el cierre de capas y el atrapado de foco opcional en un único handle (`open()`, `close()`, `setOptions()`, `destroy()`). Usa `portal: "auto"` para que los popovers abiertos dentro de un diálogo modal permanezcan fuera de los ancestros `inert`.

### Presence (`/presence`)

```ts
import { createPresence, waitForExit } from "@zealakit/ui-engine/presence";

const presence = createPresence(panel, { onExitComplete: () => panel.remove() });
panel.dataset.state = "closed";
presence.exit();
```

`waitForExit(el, { timeout?, subtree? })` se resuelve cuando las animaciones CSS/WAAPI finitas del elemento terminan: de inmediato si nada está animando (E32), y solo tras el `timeout` de seguridad si las animaciones nunca terminan (E33). `createPresence` lo envuelve con `exit()`, `cancel()` (sin finalización tras cancelar, E34) y `destroy()`. El tiempo límite por defecto es 1000 ms; notice usa 10000 ms para sus toasts más largos. `prefers-reduced-motion` es decisión del paquete: presence espera lo que realmente esté corriendo y se resuelve al instante si el paquete eliminó la animación (E36). `/presence` también exporta los tipos de temporización (`AnimationTimingFunction`, `AnimationEasing`, `AnimationTiming`, `ResolvedAnimationTiming`): solo tipos, y cada componente mantiene sus propios valores por defecto (E37).

### Drag (`/drag`)

```ts
import { createDragSession, getDropZone } from "@zealakit/ui-engine/drag";

const session = createDragSession(handle, {
  handleOwner: "my-widget",
  cursor: "grabbing",
  onMove: ({ delta }) => moveBy(delta.x, delta.y),
});
```

`createDragSession` reclama el gesto global de página en el umbral antes de tomar la captura del puntero (E23), respeta propietarios externos de `data-zealakit-gesture-handle` (E25), cancela en `dragstart` nativo (E26) o Escape mediante una capa temporal, adquiere el bloqueo de interacción, agrupa movimientos y actualizaciones opcionales de `createAutoScroll` en un único bucle `requestAnimationFrame` (NP9) y suprime el `click` posterior. También exporta `clampPoint`, `snapToStep`, `snapToGrid` y `getDropZone`.

### Clipboard (`/clipboard`)

```ts
import { isSafeUrlScheme, readDataTransfer } from "@zealakit/ui-engine/clipboard";

const payload = readDataTransfer(event.clipboardData);
const safe = isSafeUrlScheme(payload.uriList[0] ?? "");
```

`readDataTransfer` extrae `files`, `text`, `html`, `uriList` (`parseUriList`) y valores MIME personalizados sin analizar HTML en el DOM (`E49`, `NS8`), mientras que `isSafeUrlScheme` bloquea URLs ofuscadas `javascript:`, `vbscript:` y `data:` que no sean imágenes (`E50`, `NS9`).

## Server rendering

Importar el paquete no tiene efectos secundarios: no se tocan `window`, `document`, listeners ni temporizadores hasta llamar a una API. El estado de la página se crea de forma diferida y no retiene referencias al DOM mientras está inactivo.

`createId` usa un contador global por página y **no** promete el mismo valor en el servidor y en el cliente. En SSR, usa el mecanismo del framework (por ejemplo `useId` en React) para el marcado y reserva `createId` para código exclusivo de cliente o vanilla.

## Browser support

Baseline «widely available». La matriz de lanzamiento ejecuta pruebas reales en Chromium, Firefox y WebKit, además de pruebas unitarias en Node con `happy-dom`; consulta `docs/specs/` y los flujos de CI.

## Security

- Sin `innerHTML`, `outerHTML` ni `insertAdjacentHTML`; el contenido se escribe mediante nodos y `textContent`.
- Sin `eval`, `new Function`, elementos `<style>` inyectados ni `setAttribute("style")`. Los estilos se escriben mediante CSSOM (`element.style.setProperty`), por lo que una CSP estricta no necesita `unsafe-inline` y Trusted Types no se ven afectados.
- No se guarda nada sensible en `globalThis`: cualquier script en la página puede leer claves `Symbol.for`.

## Size

Bytes minificados por entrada, medidos con `pnpm size` (gzip/brotli incluidos). El tamaño se informa, no se impone; nunca bloquea un lanzamiento.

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
