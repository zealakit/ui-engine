# @zealakit/ui-engine — Especificación técnica

Nov 23, 2026 · @nqhed

## 1. Visión general

`@zealakit/ui-engine` es la capa 0 del ecosistema Zealakit headless: un único runtime por página que coordina capas flotantes, foco y anuncios para todos los paquetes. Este documento es el **diseño objetivo**, no describe el código existente. El código copiado de `overlay-core` aún no ha sido verificado; durante la implementación, el código debe corregirse para coincidir con esta especificación, no al revés.

Principios de diseño:

1. **Kernel pequeño y estable.** El kernel es el protocolo entre paquetes. Cada exportación del kernel es un compromiso a largo plazo.
2. **Extraer solo cuando 2 o más paquetes usen la misma semántica.** No añadir utilidades «por completar». No incluir funciones genéricas estilo lodash.
3. **Zero-dependency, framework-agnostic, SSR-safe.** Sin `dependencies`; sin importar React/Vue/Svelte; sin tocar `window`/`document` al importar.
4. **Agnóstico respecto a los paquetes consumidores.** El engine no importa ningún paquete `@zealakit/*` y no tiene conceptos de «popover», «select» ni «grid».
5. **Singleton por página.** Múltiples copias del engine y múltiples frameworks en la misma página siguen compartiendo un único estado (sección 3).

Alcance 1.0:

| Componente | Capa | Incluido en 1.0.0-beta.1 | Incluido en 1.0.0 |
| --- | --- | --- | --- |
| Protocolo de estado global de página | Kernel | Sí | Sí |
| Layer stack & dismissal | Kernel | Sí | Sí |
| Focus scope | Kernel | Sí | Sí |
| Scroll lock | Kernel | Sí | Sí |
| Id | Kernel | Sí | Sí |
| Announcer | Kernel | No | Sí |
| `/pointer`, `/keyboard`, /position | Utility | No | Sí |
| `/presence`, `/store` | Utility | No | Después de 1.0, según necesidad |

## 2. Estructura de repositorio y paquete

`zealakit` es una organización en GitHub y npm. Cada paquete es un repositorio independiente en la org; `ui-engine` también es un repositorio independiente. No se usa monorepo.

### 2.1. Repositorios en la org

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

Los repositorios de paquetes no contienen código de `ui-engine`. Obtienen `ui-engine` de npm como cualquier otra librería.

### 2.2. Dónde se declara ui-engine

| Lugar | Se declara en | Por qué |
| --- | --- | --- |
| Repo del paquete (overlay, omniselect...) que usa el engine | `devDependencies` | Para compilar y probar dentro del repo |
| Repo del paquete, el mismo paquete | `peerDependencies` (`^1`) | Indica a la app del usuario que necesita el engine, pero sin instalar una copia propia adicional |
| App del usuario | `dependencies` | Instala exactamente una copia del engine para toda la app; todos los paquetes Zealakit la comparten |

Los paquetes que no usan el engine no declaran nada. Ningún paquete debe poner el engine en `dependencies` ni incluirlo en su `dist`.

**Rango peer al usar `/internal` (D36, X23):** un paquete que solo usa entradas públicas declara peer `^1.0.0-beta.1`. Un paquete que importa `@zealakit/ui-engine/internal` declara peer `~<minor>` — durante la fase beta es **exactamente** `1.0.0-beta.1` — porque `/internal` solo puede cambiar en un minor, nunca en un patch. Así una app no puede arrastrar por su cuenta un minor del engine que cambie el coordinador por debajo de un paquete ya publicado.

Ejemplo de `package.json` de `@zealakit/overlay-react`:

```json
{
  "peerDependencies": { "@zealakit/ui-engine": "^1.0.0", "react": "^18.0.0 || ^19.0.0" },
  "devDependencies": { "@zealakit/ui-engine": "^1.0.0" }
}
```

App del usuario:

```bash
npm install @zealakit/ui-engine @zealakit/overlay-react
```

Al desarrollar el engine y un paquete al mismo tiempo, el repo del paquete apunta temporalmente al engine local mediante `pnpm link`, y debe volver a la versión de npm antes del release.

### 2.3. Estructura del repositorio ui-engine

```
ui-engine/
├── src/
│   ├── index.ts         # entrada raíz: kernel (layer, focus, scroll-lock, id, announcer)
│   ├── internal/        # global-state, listener hub — no se exporta públicamente
│   ├── layer/
│   ├── focus/
│   ├── scroll-lock/
│   ├── id/
│   ├── announcer/
│   ├── types/           # tipos compartidos: Cleanup, DismissReason, ...
│   ├── pointer/         # subpath @zealakit/ui-engine/pointer
│   ├── keyboard/        # subpath @zealakit/ui-engine/keyboard
│   └── position/        # subpath @zealakit/ui-engine/position
├── tests/
├── package.json
├── tsconfig.json
├── README.md
└── LICENSE
```

`package.json` del engine:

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

Reglas:

- El engine no tiene `dependencies`. CI falla si este campo no está vacío.
- Solo lo que figura en `exports` es API pública. Prohibidas importaciones profundas como `@zealakit/ui-engine/dist/layer/manager.js`.
- `internal/` nunca aparece en `exports`. Única excepción (D36): el subpath `./internal` apunta a la carpeta ligera `src/internal-api/`, que exporta solo los coordinadores globales de página (arrastre, regiones de foco F6) mediante lista blanca, marcados `@internal`, fuera del barrel raíz y de la documentación pública, y sin compromiso SemVer. La carpeta `src/internal/` sigue sin exportarse nunca.
- Los subpaths no se importan entre sí, salvo `types/` e `internal/`.

## 3. Protocolo de estado global de página

Todo estado compartido reside en `globalThis` bajo una clave `Symbol.for` versionada. Gracias a ello, dos copias del engine (instalación duplicada o bundles en dos micro-frontends) siguen compartiendo una misma pila de capas.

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

Reglas:

1. **Lista cerrada de nombres.** `StateName` es una unión fija. Añadir un nuevo nombre está permitido en minor; cambiar o eliminar un nombre requiere incrementar `PROTOCOL`.
2. **La estructura del estado es parte del protocolo.** Una copia antigua y una nueva del engine con `v1` leerán el estado la una de la otra. Solo se permite **añadir** campos opcionales; no se puede cambiar el tipo, cambiar el significado ni eliminar campos.
3. **Incrementar `PROTOCOL` solo va acompañado de una major del engine.** En ese caso `v1` y `v2` coexisten en paralelo y no se ven entre sí. Las notas de la versión deben indicarlo claramente.
4. **Perezoso y SSR-safe.** El estado solo se crea en el primer uso. En el servidor, cada petición no debe escribir estado DOM en `globalThis` (layer y focus solo se crean cuando existe `document`).
5. **Hub de listeners.** El kernel adjunta exactamente un listener `keydown` y un `pointerdown` (capture) en `document` para toda la página, guardados en `listeners`. Los listeners se retiran cuando no queda ninguna capa registrada.
6. **Detección de copias duplicadas.** El estado `layers` registra la versión del engine que lo creó. En modo dev, si se detectan dos versiones distintas usándose a la vez, se imprime una advertencia una sola vez.

## 4. Kernel: Layer stack & dismissal

Todas las capas flotantes de la página (popover, menu, dialog, celda en edición de grid, barra de herramientas del editor) se registran en **una** única pila. Solo la pila decide qué capa recibe Esc o el clic exterior; los componentes no escuchan estos eventos por su cuenta.

```ts
type DismissReason = "escape-key" | "outside-press" | "focus-outside" | "parent-dismissed";

type ElementSource = HTMLElement | null | (() => HTMLElement | null);

type LayerOptions = {
  element: ElementSource;            // región perteneciente a la capa
  parent?: LayerHandle | null;       // padre lógico (usado cuando la capa se porta fuera del DOM del padre)
  inside?: ElementSource[];          // otras regiones consideradas «dentro», p. ej. botón disparador
  modal?: boolean;                   // por defecto false; true = bloquea clics exteriores hacia capas inferiores (el inert del fondo lo gestiona overlay)
  dismiss?: {
    escapeKey?: boolean | "ignore";             // por defecto true
    outsidePress?: boolean | ((event: PointerEvent) => boolean); // por defecto true
    focusOutside?: boolean;          // por defecto false
  };
  onDismiss: (reason: DismissReason, event?: Event) => void;
};

type LayerHandle = {
  readonly id: string;
  readonly depth: number;            // 0 = capa inferior
  isTopmost(): boolean;
  update(options: Partial<LayerOptions>): void;
  release(): void;                   // llamar al cerrar o desmontar la capa
};

export function createLayer(options: LayerOptions): LayerHandle;
export function getTopLayer(): LayerHandle | null;
export function subscribeLayers(listener: (layers: readonly LayerHandle[]) => void): () => void;
```

Semántica:

1. **Orden.** La capa registrada después queda arriba. `parent` solo sirve para conocer la relación padre–hijo y la región «dentro», no cambia el orden.
2. **Región interior de una capa** = `element` + `inside` + regiones interiores de todas las capas hijas (incluidas las capas hijas portadas).
3. **Esc.** Solo lo recibe la capa superior. Si tiene `escapeKey: false`, el evento se absorbe y ninguna capa se cierra (E1). Si tiene `escapeKey: "ignore"`, la capa se omite y Esc continúa hacia la capa inferior (E15). Se ignora si `event.defaultPrevented` o `event.isComposing` (escritura IME activa).
4. **Clic exterior.** Recorre desde la capa superior hacia abajo. Cada capa cuyo punto de pulsación esté fuera de su región interior recibe `outside-press`. Se detiene en la primera capa que contenga el punto de pulsación, o en una capa `modal`. Resultado: hacer clic en una zona vacía de la página cierra toda la cadena de menús; hacer clic en la capa padre solo cierra la capa hija. Una capa con `outsidePress: false` se omite en lugar de actuar como punto de parada, para que la capa inferior aún pueda cerrarse (E16).
5. **La decisión de cerrar pertenece al componente.** El engine solo llama a `onDismiss`. El componente cambia su propio estado y llama a `release()`. Si el componente no cierra, la capa permanece en la pila.
6. **Cierre en cadena.** Cuando una capa padre llama a `release()`, todas las capas hijas aún abiertas reciben `parent-dismissed` primero, desde la más profunda hacia arriba.
7. **Momento de escucha.** `pointerdown` en fase capture en `document`; `keydown` en fase bubble para que un componente interno (por ejemplo un campo de entrada) tenga oportunidad de llamar a `preventDefault` antes.

&#91;embedded content: flujo de dismissal · Esc y clic exterior\]

Esc nunca cierra más de una capa. El clic exterior puede cerrar múltiples capas, pero se detiene inmediatamente en la capa que contiene el punto de pulsación o en la capa modal.

### Capas no modales y overlays paralelos

El comportamiento por defecto de una capa modal es bloquear todo el resto: el foco queda atrapado, el clic exterior no atraviesa hacia abajo y el fondo queda inerte. Algunos overlays necesitan coexistir con la página (panel fijado, burbuja de chat, toast con botón): permanecen abiertos pero permiten interactuar con el exterior, y se cierran manualmente con un botón. Esto no es el comportamiento por defecto; el desarrollador lo elige mediante las opciones independientes de abajo.

| Opción | Por defecto | Overlay paralelo |
| --- | --- | --- |
| modal | false para popover, true para dialog | false |
| inert del fondo (gestionado por overlay, fuera del engine) | según modal | no aplica |
| trap de focus scope | false, dialog lo activa | false |
| dismiss.outsidePress | true | false |
| dismiss.escapeKey | true | "ignore" (o true si se desea que Esc cierre) |

Tres reglas para que los overlays paralelos no rompan otras capas:

- `escapeKey: false` sigue siendo E1 (absorbe Esc, la capa tiene trabajo pendiente). Si se desea «Esc no aplica a esta capa», usar `"ignore"`.
- `outsidePress: false` significa que la capa no es punto de parada al recorrer el clic exterior, por lo que un popover debajo seguirá cerrándose al hacer clic fuera.
- Un modal abierto sobre un overlay paralelo lo bloquea también (inert aplica a todos los hermanos). Un overlay paralelo abierto mientras hay un modal debe estar dentro del árbol del modal; de lo contrario seguiría siendo interactivo mientras el resto está bloqueado (E17).

## 5. Kernel: Focus scope

Focus scope mantiene el foco dentro de la zona activa de trabajo y lo devuelve al lugar correcto al cerrar. Los scopes también se apilan en una pila global de página, separada de la pila de capas pero asociable a una capa.

```ts
type FocusScopeOptions = {
  container: ElementSource;
  trap?: boolean;                                   // Tab/Shift+Tab rotan dentro; por defecto false
  initialFocus?: ElementSource | "first" | "container" | "none"; // por defecto "first"
  returnFocus?: boolean | ElementSource;            // por defecto true: elemento con foco al activar
  layer?: LayerHandle;                              // el foco sale del scope -> la capa recibe "focus-outside" si está activo
}

type FocusScopeHandle = {
  activate(): void;
  deactivate(options?: { returnFocus?: boolean }): void;
  readonly active: boolean;
}

export function createFocusScope(options: FocusScopeOptions): FocusScopeHandle;

// Utilidades sin estado
export function getFocusableElements(container: Element): HTMLElement[];
export function isFocusable(element: Element): boolean;
export function focusElement(element: Element | null | undefined): boolean;

// Modalidad de entrada más reciente (para focus-visible)
export type Modality = "keyboard" | "pointer" | "virtual";
export function getModality(): Modality;
export function subscribeModality(listener: (m: Modality) => void): () => void;
```

Semántica:

1. **Pila.** El scope recién activado queda arriba y pausa el scope inferior. Solo el scope superior aplica trap. Al desactivar, se restaura el scope inmediatamente inferior.
2. **Devolver foco.** El elemento se guarda al activar. Al desactivar, si ese elemento sigue en el DOM y puede recibir foco, se enfoca; si no, aplican las reglas de respaldo de la sección 8.
3. **No robar el foco si el usuario ya se movió.** Si al desactivar el foco está en otro elemento fuera del scope (por ejemplo, el usuario hizo clic en otro input), no se devuelve el foco.
4. **Trap.** Tab en el último elemento vuelve al primero, y viceversa. Si no hay elementos enfocables, mantiene el foco en `container` (el contenedor necesita `tabindex="-1"`).
5. **Modality.** Se actualiza desde `keydown` (`keyboard`), `pointerdown` (`pointer`) y foco sin evento previo (`virtual`, por ejemplo lector de pantalla). Comparte el hub de listeners de la sección 3.

## 6. Kernel: Scroll lock, Id, Announcer

### Scroll lock

```ts
export function createScrollLock(): () => void; // devuelve la función de desbloqueo
```

- Conteo de referencias global de página: solo cambia estilos en el primer bloqueo y solo restaura en el último desbloqueo. Dos diálogos anidados no hacen que la página vuelva a desplazarse cuando se cierra el diálogo hijo.
- Guarda y restaura con exactitud los valores previos de `overflow` y `padding-right` de `document.documentElement`; compensa el ancho de la barra de desplazamiento para que la página no salte.
- Llamar dos veces a la función de desbloqueo no debe hacer negativo el contador.

### Id

```ts
export function createId(prefix?: string): string; // "zealakit-<prefix>-<n>"
```

- Contador global de página compartido por todos los paquetes, por lo que los ids nunca colisionan incluso mezclando frameworks.
- No garantiza coincidencia entre servidor y cliente. Los adaptadores usan el mecanismo propio del framework cuando necesitan SSR (por ejemplo `useId` de React) y solo usan `createId` en cliente o vanilla.

### Announcer

```ts
export type Politeness = "polite" | "assertive";
export function announce(message: string, options?: { politeness?: Politeness; clearAfterMs?: number }): void;
export function clearAnnouncements(politeness?: Politeness): void;
```

- Un par de live regions globales de página (`polite` y `assertive`), creadas perezosamente en la primera llamada a `announce`, ocultas mediante CSS visually-hidden y adjuntas a `document.body`.
- Un mensaje idéntico al anterior debe volver a leerse: se borra el contenido y se vuelve a escribir en el siguiente frame.
- `announce` no debe tomar el foco. No debe usarse para contenido interactivo (eso corresponde al componente, por ejemplo un toast con botón).

## 7. Utilidades

Las utilidades no mantienen estado global de página y pueden cambiar más rápido que el kernel. Cada subpath solo se añade cuando lo necesitan 2 o más paquetes.

| Subpath | API prevista | Paquetes que lo necesitan | Hito |
| --- | --- | --- | --- |
| `/pointer` | `isPrimaryPointer(e)`, `isPointerInside(e, sources)`, `createLongPress(el, opts)`, `onContextMenu(el, handler)` — normaliza clic derecho y pulsación larga en táctil | overlay, datagrid, quill | 1.0 |
| `/keyboard` | `createRovingFocus(opts)` (flechas, Home/End, wrap, orientation, RTL), `createActiveDescendant(opts)` (mueve `aria-activedescendant` sin robar foco del DOM, `ensureRendered` async + `scrollIntoView: "nearest"`), `createTypeahead(opts)` (tecleo rápido para buscar, reinicio tras espera), `createCompositionGuard(el, { onEnd })` (estado de composición de un input: `composing`, `data`, `justEnded(event)`, `destroy()`), `parseShortcut` / `matchShortcut` (atajos multiplataforma `Mod`, fallback `code`, bloqueo de AltGr/Dead/IME), `createSeparatorKeys` / `handleSeparatorKey` (Window Splitter según APG). Tanto `createRovingFocus` como `createTypeahead` tienen **index mode** para colecciones virtualizadas: `{ count, getItemAt, ensureRendered? }` para roving y `{ count, getTextAt, onMatch(item \| null, index) }` para typeahead; solo se puede pasar uno de los dos modos (unión, `exactOptionalPropertyTypes` rechaza mezclar) | omniselect, overlay menu, disclosure, chrono, treeview (virtualizado), quill (menú de menciones) | 1.0 |
| `/position` | `computePosition(reference, floating, { placement, offset, flip, shift })`, `autoUpdate(...)` — reemplaza `@floating-ui/dom`. `autoUpdate` sigue el `contextElement` de la referencia virtual para scroll/resize y escucha además `scroll` del visual viewport (A.1, D11) | overlay, omniselect, chrono-picker, quill toolbar | 1.0 (obligatorio para que overlay elimine @floating-ui/dom) |
| `/presence` | `createPresence(el, { onExitComplete, timeout? })` → `{ exit(), cancel(), destroy() }` y `waitForExit(el, { timeout?, subtree? })`; espera a que terminen animation/transition antes de retirar del DOM, con timeout de seguridad, más los tipos de temporización de animación (E37). **Ya implementado en beta.1** según X14 (usuario OK 2026-11-24) | overlay, notice, disclosure, omniselect, treeview, resizable, dashboard-grid | 1.0 |
| `/drag` | `createDragSession`, `createAutoScroll`, `autoScrollSpeed`, `autoScrollStep`, `clampPoint`, `snapToStep`, `snapToGrid`, `getDropZone`, más reexportaciones de `claimGesture` / `acquireInteractionLock` | chrono, datagrid, quill, treeview, resizable, dashboard-grid | 1.0 |
| `/clipboard` | `readDataTransfer`, `parseUriList`, `isSafeUrlScheme` (extracción cruda de `DataTransfer` sin parsear HTML en el DOM + validación de esquema URL) | datagrid, quill, pattern-input | 1.0 |
| `/store` | `createStore(initial)` con `get`, `set`, `subscribe` | los `*-core` | Después de 1.0, solo si los paquetes acuerdan la misma semántica |

No pertenece al engine: grid navigation de datagrid, drag engine de chrono, lexer de pattern-input ni ninguna función genérica no relacionada con la interacción del navegador.

## 8. Reglas de comportamiento límite

Las siguientes situaciones son donde los paquetes suelen divergir. Cada fila es una propuesta; una vez cerrada, pasa a ser un caso de prueba obligatorio (sección 9).

| # | Situación | Regla propuesta |
| --- | --- | --- |
| E1 | La capa superior tiene `escapeKey: false` | Esc se absorbe, ninguna capa se cierra, no se propaga a capas inferiores (decidido) |
| E2 | Esc durante escritura IME (vietnamita, japonés) | Ignorar si `isComposing` o `keyCode === 229` |
| E3 | Un input dentro de la capa gestiona Esc por su cuenta (p. ej. limpiar buscador) | El input llama a `preventDefault`; el engine ignora el evento ya prevenido |
| E4 | Clic en el trigger de la propia capa abierta | No cuenta como clic exterior si el trigger está en `inside`; el componente alterna su estado. Evita el bug de cerrar y reabrir de inmediato |
| E5 | Clic exterior pero con botón derecho o botón central | Solo el botón principal (`button === 0`) o táctil cuenta como clic exterior. El clic derecho fuera de la capa abrirá un menú nuevo; el nuevo menú registra su capa y el antiguo se cierra vía `parent-dismissed` o por el componente |
| E6 | Pulsación iniciada dentro de la capa, arrastrar y soltar fuera (selección de texto) | No cerrar: solo se evalúa la posición de `pointerdown` |
| E7 | Clic en la barra de desplazamiento de la página | No cerrar si el punto de pulsación está fuera de `clientWidth`/`clientHeight` de `documentElement` |
| E8 | Clic en un iframe de otro origen | No se recibe `pointerdown`. Solo una capa con `focusOutside: true` se cerrará (vía blur) |
| E9 | El elemento al que devolver el foco ya fue eliminado del DOM | Probar en orden: `container` del scope inmediatamente inferior, `container` de la capa padre, `document.body`. No lanzar error |
| E10 | Capa desmontada sin llamar a `release()` | Al procesar eventos, el engine retira automáticamente la capa cuyo `element` ya no es `isConnected` y advierte en dev |
| E11 | Dos capas registradas en el mismo frame | El orden sigue la llamada a `createLayer`, no el orden del DOM |
| E12 | Capa hija portada a `body` | Sigue considerándose dentro del padre gracias a `parent`. Hacer clic en el hijo no cierra al padre |
| E13 | La celda en edición de datagrid es una «capa» aunque no sea flotante | Permitido: todo estado del que se pueda salir con Esc registra una capa. Es condición para que funcione el escenario Esc de 3 niveles |
| E14 | Dos copias del engine de distinta versión pero ambas `v1` | Comparten estado; advertencia en dev (sección 3) |
| E15 | La capa superior tiene `escapeKey: "ignore"` (overlay paralelo) | La capa se omite al evaluar Esc; Esc baja a la siguiente capa que acepte Esc. Distinto de E1: no absorbe |
| E16 | La capa superior tiene `outsidePress: false` | Se omite al recorrer el clic exterior, sin actuar como punto de parada; la capa inferior sigue recibiendo `outside-press` si la pulsación está fuera de su región |
| E18 | Dos puntos superan el umbral de movimiento en un mismo `pointermove` | Gana el listener que se ejecuta primero (§13.3); el otro recibe `null` y no debe iniciar el arrastre (decidido) |
| E19 | El elemento del propietario del gesto se desconecta en mitad del arrastre sin `release()` | Se limpia según §13.6; el siguiente reclamo tiene éxito, dev advierte una vez (decidido) |
| E20 | F6 cuando el foco está dentro de un iframe de otro origen | La página padre no recibe la tecla, así que no ocurre nada; sin workaround (decidido) |
| E21 | El elemento de una región se desconecta sin `release()` | Se limpia en el siguiente F6, `getOwningRegion` o `update()`, dev advierte una vez (estilo E10, decidido); una región que nunca se ha montado no se limpia (espera portal o render perezoso) |
| E17 | Overlay paralelo abierto mientras hay una capa modal | Debe estar dentro del árbol del modal (o excluido de la lista de inert); de lo contrario sigue interactivo mientras el fondo está bloqueado. Un modal abierto sobre un overlay paralelo también lo bloquea |
| E22 | Región de foco dentro de un shadow root y orden F6 entre shadow hosts | La propiedad y el orden F6 siguen el **árbol compuesto**. Un destino dentro de un shadow root pertenece a la región más interna cuyo elemento contiene la cadena de hosts del destino. Dos regiones en distintos shadow trees se ordenan por el host más externo en el que comparten un árbol, y luego por posición dentro de ese host (decidido) |
| E23 | `setPointerCapture` antes de reclamar el gesto | Capturar solo **después** de que `claimGesture` tenga éxito. Una sesión que captura antes rompe §13.3 porque todo `pointermove` posterior se redirige a ella, por lo que el elemento interior nunca ve el umbral (decidido) |
| E24 | Dónde detectar el umbral de movimiento | Escuchar en el **propio elemento del gesto** (fase bubble) o en el destino de captura, nunca en `window`/`document`. `window` solo se usa para `blur` como señal de cancelación (decidido) |
| E25 | Prioridad del asa (handle) en gestos anidados | Un elemento con `data-zealakit-gesture-handle="<owner>"` pertenece al componente `<owner>`. Una sesión ignora un `pointerdown` cuyo `composedPath()` encuentra el asa de otro propietario **antes** que su propia raíz. Así la barra de título del dashboard o el separador del panel ganan frente al contenido interior (decidido) |
| E26 | Arrastre nativo del navegador interfiere en la sesión de puntero | El asa de arrastre pone `draggable="false"` en sí misma y en las imágenes interiores. Un `dragstart` nativo durante la sesión cancela la sesión con razón `"native-drag"` (decidido) |
| E27 | Llega un nuevo movimiento mientras `ensureRendered` del anterior aún no ha terminado | Gana el nuevo: el foco pendiente del anterior se cancela y solo el índice más reciente recibe foco tras renderizar (decidido) |
| E28 | El `count` de la colección baja por debajo del índice activo | El índice activo se ajusta al último elemento habilitado; si `count === 0` no queda índice activo (`-1`) (decidido) |
| E32 | `waitForExit` cuando el elemento no tiene ninguna animación | Se resuelve de inmediato en la misma tarea, sin esperar al timeout (decidido) |
| E33 | `waitForExit` cuando la animación es infinita (`iteration-count: infinite`) | La animación infinita se ignora (no tiene `endTime` finito); solo el timeout de seguridad resuelve (decidido) |
| E34 | `cancel()` en `createPresence` mientras la salida está pendiente | `onExitComplete` no se llama; el siguiente `exit()` empieza desde cero (decidido) |
| E35 | Elemento eliminado del DOM mientras espera la salida | El timeout de seguridad resuelve; `onExitComplete` se ejecuta exactamente una vez. No leer layout tras desconectarse el elemento (decidido) |
| E36 | `prefers-reduced-motion: reduce` | Presence no cambia su comportamiento: el paquete decide la animación (normalmente omitirla), presence solo espera lo que esté corriendo. Si termina al instante, resuelve al instante (E32) (decidido) |
| E37 | Tipos de temporización de animación compartidos por componentes | `/presence` exporta `AnimationTimingFunction`, `AnimationEasing`, `AnimationTiming` y `ResolvedAnimationTiming` solo como tipos (sin código en runtime). Cada componente define sus valores por defecto y los extiende con sus propios campos |
| E30 | Tecla que llega justo después de `compositionend` (Safari envía `compositionend` antes del `keydown` del Enter de confirmación) | `justEnded(event)` devuelve `true` durante el resto de la **tarea actual** y se limpia automáticamente en la siguiente tarea. El consumidor ignora esa tecla cuando `composing` o `justEnded` son verdaderos (decidido) |
| E31 | Varios lugares necesitan definir «escritura IME activa» | Una única definición en `isImeComposing(event)` (`isComposing \|\| keyCode === 229`), usada por Escape (E2), typeahead y `createCompositionGuard`; en ningún sitio se reescribe la comparación (decidido) |
| E29 | Typeahead en index mode | Busca desde `activeIndex + 1`, da exactamente una vuelta y no escanea más de `count` elementos por tecla; `onMatch` recibe `item === null` porque el elemento puede no estar renderizado aún. Cuando el elemento activo aún no está renderizado, roving mantiene `tabindex="0"` en el contenedor para que Tab pueda volver (decidido) |
| E38 | Helpers puros de arrastre (`clampPoint`, `snapToStep`, `snapToGrid`, `getDropZone`) | Funcionan en Node/SSR sin DOM y manejan coordenadas negativas y RTL de forma determinista |
| E39 | Particionado de `getDropZone` | Divide en `"before"` / `"after"` (50/50 cuando `inside: false`) o `"before"` / `"inside"` / `"after"` (zona central `insideRatio`, por defecto `0.5`, cuando `inside: true`), invirtiendo `"before"` / `"after"` en el eje horizontal en RTL |
| E40 | Comportamiento por frame sin estado de `createAutoScroll` | Nunca inicia su propio bucle `requestAnimationFrame` (`NP9`); desplaza el ancestro desplazable más cercano o el contenedor explícito según la distancia al borde y se detiene con `stop()` |
| E41 | Deltas de arrastre corregidos por escala y supresión de clic | Divide los deltas de puntero por la escala CSS transform en `element` y suprime el `click` final tras completar un arrastre |
| E42 | Disparadores de cancelación de arrastre | `pointercancel`, `lostpointercapture`, `window` `blur`, Escape en la capa temporal, `dragstart` nativo (E26) o la desconexión del elemento cancelan la sesión, liberan claim/lock/layer y llaman a `onCancel(reason)` una vez |
| E43 | `createActiveDescendant` mantiene el foco DOM en el contenedor | Mover el índice activo actualiza `container.setAttribute("aria-activedescendant", id)` y lo elimina al limpiar (`index === -1`) mientras `document.activeElement` permanece en `container` |
| E44 | Desplazamiento a la vista en `createActiveDescendant` | Desplaza `getItemAt(index)` a la vista con `block: "nearest"` / `inline: "nearest"` sin robar foco DOM, y respeta `scrollIntoView: false` |
| E45 | Guarda de composición IME en `createActiveDescendant` | Las teclas durante composición IME activa (`isImeComposing(event)`) se ignoran sin cambiar `aria-activedescendant` |
| E46 | `matchShortcut` multi-distribución | Compara letras sin distinguir mayúsculas/minúsculas, recurre a `event.code` para dígitos/puntuación en distribuciones no latinas, mapea `Mod` a `metaKey` en macOS o `ctrlKey` en otro caso, ignora `AltGr` de Windows/Linux, teclas muertas y `isImeComposing(event)` |
| E47 | `createSeparatorKeys` APG Window Splitter | Maneja `ArrowUp`/`ArrowDown` (`horizontal`) o `ArrowLeft`/`ArrowRight` con intercambio RTL (`vertical`), `Shift+Arrow` (`largeStep`), `Home`/`End`, alternancia opcional con `Enter`, actualiza `aria-valuenow`/`aria-valuemin`/`aria-valuemax`, ignora IME y previene el comportamiento por defecto solo cuando se maneja |
| E48 | Gestor inerte con conteo de referencias `createModalBackground` | Marca los hermanos de nivel superior no exentos de `document.body` con `inert` y `aria-hidden="true"`, exime las live regions (`[data-zealakit-announcer]`, `[aria-live]`, `role="status"\|"alert"\|"log"`), etiquetas no visuales (`SCRIPT`, `STYLE`, `LINK`, `META`, `TEMPLATE`) y elementos `exempt` opcionales; los modales anidados apilan límites y restauran limpiamente los atributos previos (release idempotente) |
| E49 | Extracción cruda de carga útil `readDataTransfer` | Devuelve `{ files, text, html, uriList, custom, truncated }` desde `DataTransfer` (deduplicando `files` frente a `items` `getAsFile()`), limita text/html a `maxTextLength` (por defecto 10 MB) y nunca parsea HTML en el DOM (`NS8`) |
| E50 | Validación de URL `isSafeUrlScheme` | Elimina espacios/caracteres de control ASCII, decodifica entidades HTML y percent-encoding una vez, permite `http`/`https`/`mailto`/`tel`/relativas/`#hash`, permite `data:image/(png\|jpeg\|gif\|webp)` solo cuando `allowDataImage: true` y rechaza `javascript:`/`vbscript:`/`data:text/html` (`NS9`) |

## 9. Pruebas obligatorias

Las pruebas son la documentación viva de esta especificación: cada regla de las secciones 4, 5, 6 y cada fila cerrada de la sección 8 tiene al menos una prueba con el mismo código.

| Nivel | Herramienta | Alcance |
| --- | --- | --- |
| Unit | `node:test` + happy-dom (como overlay-core) | Layer stack, focus scope, scroll lock, id, announcer, global-state; filas E1–E14 |
| Navegador real | Playwright: Chromium, Firefox, WebKit | Focus, Tab trap, IME (E2), barra de desplazamiento (E7), iframe (E8) — lo que happy-dom no simula fielmente |
| Protocolo | Unit | Dos copias del engine cargadas por separado (dos instancias de módulo) comparten una misma pila; `v1` y `v2` no se ven entre sí |
| SSR | Node sin DOM | Importar todas las entradas no lanza errores ni escribe nada en `globalThis` |
| Package | Script de CI | `dependencies` vacío; `exports` no expone `src/internal/` (solo `./internal` → `src/internal-api/` según D36); presupuestos de tamaño por entrada; sin exportaciones sin uso (knip) |
| Tree-shake | Bundle de prueba con esbuild | Importar solo `createId` no incluye layer ni focus en el bundle |

Escenarios de integración (ejecutados en el repo del engine con componentes simulados, sin depender de paquetes reales):

1. Tres capas anidadas (editor → celda en edición → dropdown): 3 pulsaciones de Esc cierran en el orden correcto y el foco vuelve a su sitio tras cada una.
2. Hacer clic en la capa intermedia solo cierra la capa superior; hacer clic en una zona vacía cierra las tres.
3. Diálogo modal anidado dentro de diálogo modal: scroll lock se mantiene hasta que cierra el diálogo más externo; Tab no escapa al diálogo externo mientras el interno está abierto.

## 10. Requisitos de calidad

Cada requisito tiene una verificación concreta para que CI bloquee automáticamente. Los números marcados como «propuesta» se fijarán tras medir la primera compilación limpia.

### 10.1. Security

| Código | Requisito | Método de verificación |
| --- | --- | --- |
| S1 | No usar `innerHTML`, `outerHTML`, `insertAdjacentHTML`. Announcer solo escribe mediante `textContent` (protección XSS cuando la app pasa contenido de usuario al anuncio) | Lint bloquea estas APIs |
| S2 | Sin `eval`, `new Function`, sin insertar etiquetas `<style>`. Los estilos solo se aplican vía CSSOM (`el.style.overflow = ...`), no vía `setAttribute('style')`. Así el engine funciona bajo CSP estricto (sin `unsafe-inline`) y Trusted Types | Pruebas e2e bajo cabecera CSP estricta |
| S3 | El estado en `globalThis` usa `Map` u `Object.create(null)`. Al leer estado escrito por otra copia del engine debe validarse la estructura antes de usarlo. No guardar datos sensibles allí, ya que cualquier script en la página puede leer `Symbol.for` | Pruebas unitarias con estado escrito con estructura incorrecta |
| S4 | Cadena de suministro: zero dependency, sin script `postinstall`, publicación desde GitHub Actions con `--provenance`, 2FA activado para la org npm | CI verifica `package.json`; configuración de la org |

### 10.2. Performance

| Código | Requisito | Método de verificación |
| --- | --- | --- |
| P1 | Si no hay ninguna capa registrada, el engine no ejecuta nada: ni listeners ni temporizadores | Prueba que comprueba el conteo de listeners en 0 tras `release` de todas las capas |
| P2 | Cada tipo de evento tiene un solo listener para toda la página. Los listeners que no necesitan `preventDefault` llevan `passive` | Prueba unitaria del hub de listeners |
| P3 | La ruta caliente (`keydown`, `pointerdown`) no lee layout dentro de bucles. Máximo una lectura (comprobación de barra de desplazamiento, E7), y todas las lecturas antes de escribir | Revisión de código; panel Performance en un datagrid grande |
| P4 | Sin fugas de memoria: tras registrar y liberar 10.000 capas la pila queda vacía y no quedan referencias a elementos | Prueba unitaria y heap snapshot en e2e |
| P5 | Importación sin efectos secundarios; tree-shake efectivo por cada subpath | Bundle de prueba con esbuild (sección 9) |
| P6 | Medir y monitorizar el tamaño de cada punto de entrada para detectar crecimientos anómalos. No bloquear releases por tamaño; priorizar menos errores sobre el tamaño | `size-limit` o `size-budgets.json` en CI |
| P7 | El benchmark de datagrid no se ralentiza tras migrar al engine | Benchmark existente en el repo de datagrid |

### 10.3. Quality

| Código | Requisito | Método de verificación |
| --- | --- | --- |
| Q1 | TypeScript `strict` más `exactOptionalPropertyTypes`. Sin `any` en la API pública. Usar `type` de forma uniforme, no `interface` | `tsc`, lint |
| Q2 | API pública bloqueada: cualquier cambio de firma aparece en el PR | API Extractor genera el informe de API; CI falla si el archivo cambia sin changeset |
| Q3 | `exports` y `.d.ts` correctos para ESM, TypeScript y bundlers | `publint` y `@arethetypeswrong/cli` en CI |
| Q4 | Cada regla de la especificación tiene una prueba con el mismo código. Cobertura del kernel ≥ 90% de líneas (propuesta) | `node --test --experimental-test-coverage` |
| Q5 | Funciona correctamente en Chromium, Firefox y WebKit. Alcance de soporte de navegadores documentado (p. ej. Baseline «widely available») | Matriz Playwright |
| Q6 | Las advertencias de dev se eliminan por completo en la compilación de producción | Bundle de prueba en modo producción verificando que no quedan cadenas de advertencia |
| Q7 | Sin exportaciones sobrantes | knip en CI |
| Q8 | Cada exportación tiene TSDoc; referencia de API generada automáticamente | Lint TSDoc |
| Q9 | Cada release lleva changeset, siguiendo semver | changesets |

## 11. Criterios de release

**1.0.0-beta.1: kernel de prueba.** La API aún puede cambiar.

- [ ] El código del kernel coincide con las secciones 3–6 (el código copiado de overlay-core ha sido revisado y corregido según la especificación).
- [ ] Compilación limpia, typecheck limpio, sin archivos sobrantes (tipos de positioning, animation).
- [ ] Pasan las pruebas unitarias de layer stack, focus scope, scroll lock, id y global-state.
- [ ] `package.json` sin `private`, con README breve y LICENSE.
- [ ] Publicado en npm bajo el tag `next`.

**1.0.0: bloqueo de protocolo.** A partir de este hito cualquier cambio en la API del kernel es breaking.

- [ ] Todas las filas de la sección 8 cerradas y con pruebas.
- [ ] Incluye announcer, `/pointer`, `/keyboard`, `/position`; overlay ya eliminó `@floating-ui/dom`.
- [ ] Pruebas en navegador real pasan en Chromium, Firefox y WebKit.
- [ ] Pasan los tres escenarios de integración de la sección 9.
- [ ] Al menos un paquete real (overlay) migró a la versión `next` del engine sin tener que cambiar la API del kernel.
- [ ] Tamaño de cada punto de entrada medido y registrado en el README.
- [ ] Referencia de API generada desde TSDoc.

## 12. Decisiones de diseño

| Tema | Decisión | Estado |
| --- | --- | --- |
| `/position` y zero-dependency | Garantizar zero-dependency en todo el sistema. `/position` forma parte de 1.0; overlay debe eliminar `@floating-ui/dom` antes de que el engine suba a 1.0 | Cerrado |
| Prefijo id | `zealakit-` (nombre explícito para reducir colisiones con otras librerías) | Cerrado |
| E1: la capa superior desactiva Esc | Absorber el evento, no propagarlo hacia abajo. Razón: la capa hija suele desactivar Esc porque tiene trabajo pendiente (formulario sin guardar, arrastre); si Esc cayera y cerrara al padre, la capa hija desaparecería también, justo lo que quería evitar | Cerrado |
| Tamaño | Lo más pequeño posible, pero priorizando calidad y menos errores. Medir y monitorizar, sin bloquear releases por tamaño | Cerrado |
| Nombres de funciones | Unificar prefijo `create*` para funciones que crean recursos liberables: `createLayer`, `createFocusScope`, `createScrollLock`, `createId`. Las funciones de acción o consulta mantienen verbo: `announce`, `getTopLayer`, `subscribeLayers` | Cerrado |
| Background inert para modal | Mantenerlo en overlay, con conteo de referencias interno, ya que actualmente solo overlay crea modales (regla de 2 o más paquetes). Mover al engine cuando un segundo paquete necesite modales; será un cambio aditivo en minor sin romper la API. Inert solo aplica a capas modales | Cerrado |

## 13. Coordinador interno: gesture (D26, D36)

`@zealakit/ui-engine/internal` mantiene el estado `gestures` para que en toda la página solo haya un gesto activo (arrastre, redimensionamiento de columna, movimiento de bloque). Los paquetes lo usan mediante el subpath interno, sin leer `globalThis`.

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

Reglas:

1. **`§13.1` Un propietario por página.** El estado reside en `globalThis` bajo la clave de protocolo `v1`, por lo que todas
   las copias del engine en la página comparten un único propietario.
2. **`§13.2` `claimGesture(options)` devuelve un claim cuando no hay propietario; en caso contrario `null`.** Quien reclama
   primero gana; no hay expropiación (preemption).
3. **`§13.3` Reclamar en el evento que superó el umbral de movimiento, desde un listener bubble.** Así el elemento
   interactivo más interno (asa de redimensionamiento dentro de un bloque del editor) reclama primero, y el gesto exterior
   recibe `null`.
4. **`§13.4` `claim.release()` es idempotente.** Liberar un claim antiguo (el propietario ya cambió) no hace nada.
5. **`§13.5` `cancelActiveGesture(reason)` llama a `cancel` del propietario exactamente una vez y luego borra al propietario.** Si
   `cancel` lanza un error, se reporta mediante `reportLayerError` y el propietario se borra igualmente.
6. **`§13.6` Un claim cuyo `element` estuvo conectado y luego se desconectó solo se limpia en el siguiente
   `claimGesture`, `getActiveGesture` o `cancelActiveGesture`** (estilo E10, dev advierte
   una vez). Un claim que nunca se ha montado sigue siendo propietario: solo termina mediante `release()` o
   `cancelActiveGesture`, porque el elemento puede montarse después (portal, render perezoso).

El coordinador **no añade listeners ni temporizadores** (P1). Los eventos de puntero, Escape (mediante una capa temporal) y `pointercancel` pertenecen a la sesión de arrastre en el paquete.

### `§13.7` Bloqueo de interacción global de página (interaction lock)

Mientras se ejecuta un gesto, el cursor y la selección de texto son efectos **globales de página**. Si cada paquete guarda y restaura `body.style` por su cuenta, dos gestos anidados (o dos copias del engine) sobrescribirán los valores del otro y dejarán la página bloqueada. Por ello es estado interno del engine, con conteo de referencias como scroll lock (D26, X24).

```ts
type InteractionLockOptions = {
  cursor?: string | null;      // p. ej. "grabbing", "col-resize"
  userSelect?: string | null;  // por defecto "none"
  gestureId?: string | null;   // claim al que pertenece este lock
};
type InteractionLock = {
  readonly id: string;
  update(options: { cursor?: string | null; userSelect?: string | null }): void;
  release(): void;             // idempotent
};
export function acquireInteractionLock(options?: InteractionLockOptions): InteractionLock;
```

Reglas:

1. El primer `acquireInteractionLock` guarda los valores actuales de `document.documentElement` (cursor) y
   `body` (`user-select`, `-webkit-user-select`); las llamadas siguientes solo incrementan el contador. Cada lock guarda su
   petición en `owners`; el último `update`/`acquire` gana al escribir estilos.
2. Los estilos solo se escriben mediante CSSOM `style.setProperty(name, value, "important")`. Sin
   `setAttribute("style")` ni `cssText` (S2).
3. El último `release()` restaura **exactamente** los valores guardados, incluidos valores vacíos y prioridad
   original. `release()` es idempotente; llamadas sobrantes no hacen negativo el contador.
4. Un lock puede declarar `gestureId`. Cuando se ejecuta `cancelActiveGesture`, o §13.6 limpia al propietario, los locks de
   ese gesto se liberan también.
5. Sin listeners, sin temporizadores (P1). SSR: no tocar `document` cuando aún no existe.
6. Validador (S3) para el estado leído de `globalThis`; el estado con estructura errónea se reemplaza con advertencia en dev.

## 14. Coordinador interno: regiones de foco F6 (D26, D36)

El estado `regions` mantiene el árbol de regiones de foco y qué región posee actualmente el teclado. Los paquetes lo usan mediante `@zealakit/ui-engine/internal`.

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

Reglas:

1. **`§14.1` `createRegion({ element, parent?, label? })` registra una región y devuelve
   `{ id, update(), release() }`.** `release()` es idempotente y reasigna el enlace `parent` de las
   regiones hijas a la región padre de la región eliminada (misma idea que D4). `update()` vuelve a resolver `element` (llama al getter
   una vez): si la región estuvo conectada y ahora falta el elemento, la región se elimina con una advertencia en dev
   (E21); una región que nunca se montó se conserva; `update()` es no-op tras `release()` y tras haber sido
   eliminada.
2. **`§14.2` `getOwningRegion(target)` devuelve la región registrada más interna cuyo elemento
   contiene a `target`.** Una región hija portada sigue encontrándose por su propio elemento, por lo que `parent`
   no participa en la determinación del propietario. `null` cuando no hay ninguna.
3. **`§14.3` F6 mueve el foco a la siguiente región y Shift+F6 a la anterior, en orden del documento de los
   elementos de región** (espacialmente, distinto del orden de capas E11), con salto cíclico (wrap). Las regiones anidadas están en un mismo
   ciclo plano. Excepción: una región que declara `parent` (cuando el padre está registrado y en el mismo documento)
   se visita justo después de su padre, en orden del documento entre las hijas de ese mismo padre, en lugar de
   su propia posición en el documento; así una región portada a `body` permanece junto a la región que la
   abrió. Cuando la región padre llama a `release()`, el enlace `parent` de las hijas sube (§14.1), y si no
   queda padre, las hijas vuelven al orden del documento.
4. **`§14.4` El destino de foco en una región es el último elemento enfocado si sigue siendo enfocable, si no
   el primer elemento tabulable, si no el propio elemento de la región** (requiere `tabindex="-1"`).
5. **`§14.5` Cuando hay una capa modal abierta, F6 solo cicla dentro de las regiones contenidas en el elemento del modal
   superior.**
6. **`§14.6` F6 se ignora cuando `defaultPrevented`, durante escritura IME (`isImeComposing`) y cuando aún no hay
   ninguna región.** Al gestionarse, llama a `preventDefault` (para que el navegador no mueva el foco a su
   propia interfaz). Este es el único lugar donde el engine previene el comportamiento por defecto, anotado junto a D2.
7. **`§14.7` El coordinador usa el hub existente: una suscripción `keydown` y una `focusin` (para
   `lastFocused`), adjuntas desde la primera región y retiradas en la última** (P1, P2). No cambia el protocolo de
   `listeners`.
8. **`§14.8` Las regiones en distintos documentos (iframe) son independientes: cada `Document` tiene su propio ciclo.**
   El hub solo escucha en el documento donde se ejecuta la copia del engine, por lo que un iframe cicla sus propias regiones mediante la copia del engine
   en el iframe y la página padre nunca ve esa tecla (coincide con E20). Las regiones con elemento perteneciente a otro
   documento se omiten al ciclar.

## 15. `/floating`: panel anclado a un elemento (00-E3, FQ1–FQ7)

Subpath público `@zealakit/ui-engine/floating`. `createFloating` coloca un panel junto a un ancla (anchor), lo mueve a un destino de portal mientras está abierto, lo cierra mediante una capa no modal y finaliza el cierre tras su animación de salida. Su implementación vive en `src/internal/` y `src/floating/` (el subpath importa solo sus propios archivos, `types/` e `internal/`).

| Código | Regla |
| --- | --- |
| F1 | Nada escucha mientras está cerrado. `destroy()` no deja ningún listener, capa ni observador |
| F2 | `open()` mueve el panel al destino del portal (`"auto"`: la capa modal abierta más interna que contenga al ancla, si no `document.body`; `null`: en su sitio; un elemento: tal cual), inicia `autoUpdate` y crea una capa no modal. Un `open()` repetido no hace nada |
| F3 | Escape cierra solo este panel, reportando `escape-key`. `escapeKey: "ignore"` deja pasar Escape a la capa inferior |
| F4 | Una pulsación exterior cierra este panel con `outside-press`. Una pulsación dentro del ancla, el panel o `inside` no lo cierra |
| F5 | `close()` espera la animación de salida y luego devuelve el panel a su sitio. Se resuelve tras la restauración. Un segundo `close()` mientras está cerrando devuelve la misma salida pendiente, también cuando se llama desde dentro de `onOpenChange(false)`; la espera de la animación comienza después de que retorne ese callback |
| F6 | `open()` durante una salida cancela la restauración pendiente; el panel permanece en el portal |
| F7 | `parent` vincula un panel flotante hijo a un `FloatingHandle` o `LayerHandle` padre. Cerrar o liberar al padre cierra a los hijos abiertos con `"parent-dismissed"`, y las pulsaciones dentro de un hijo cuentan como dentro del padre (E12) |
| F8 | `restoreFocus` devuelve el foco tras un cierre por Escape o pulsación exterior, o cuando el foco estaba dentro del panel |
| F9 | `destroy()` mientras está abierto libera todo, restaura el panel y no llama a `onOpenChange` |
| F10 | `onOpenChange` se llama una vez por cada cambio de estado abierto; un panel cerrado reporta su razón una sola vez |
| F11 | `resolvePortalTarget(anchor)` devuelve el destino que usa `"auto"`: el contenido de la capa modal abierta más interna que contenga al ancla, si no `document.body`; `null` sin documento. Un framework renderiza en él y pasa `portal: null` |

**`/position`, `strategy: "absolute"`.** `offsetParent` nombra a un `body`, `td`, `th` o `table` estático, que no contienen ningún hijo absoluto. Estos se omiten; un elemento de documento no posicionado representa el bloque contenedor inicial (rectángulo del viewport más desplazamiento de página). El desplazamiento de página nunca se suma encima de un rectángulo de `body` o `html`, que ya lo incluye.
