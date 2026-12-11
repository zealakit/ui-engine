# Protocolo v1 (contrato publicado)

`@zealakit/ui-engine` mantiene cada objeto global de página en `globalThis` bajo `Symbol.for("@zealakit/ui-engine/v1/<name>")`. Dos copias del engine (instalaciones duplicadas, micro-frontends) comparten por tanto una única pila de capas, una pila de ámbitos de foco, un bloqueo de desplazamiento, una secuencia de ids, un announcer y un hub de listeners por documento.

`PROTOCOL = 1` forma parte de la clave. Un engine `v2` puede existir junto a `v1` sin verlo. Este archivo es el contrato exacto de `v1`; `tests/protocol.test.ts` (`[§3.2]`) comprueba la forma de cada estado frente a él.

## Reglas

1. **Solo aditivo.** Después de `1.0.0` un campo solo puede añadirse como *opcional*. Cambiar un tipo,
   cambiar el significado o eliminar un campo requiere `PROTOCOL = 2` y una release major del engine.
2. **Validación al leer.** Metadatos faltantes/incorrectos o una forma rechazada se reemplazan, nunca se confía en ellos.
   Los metadatos son una propiedad no enumerable `Symbol.for("@zealakit/ui-engine/state-meta")` que contiene
   `{ protocol, version }`.
3. **Mientras no esté publicado (D23)** las formas aún pueden cambiar, pero cada cambio actualiza este archivo y la
   prueba de forma en el mismo commit.
4. **Sin nodos DOM antes de que exista `document`.** Los estados `layers` y `focus-scopes` existen en el servidor; los elementos de región solo aparecen cuando `document` está disponible (`announcer`). `createId` usa un contador local cuando `document` es `undefined` para que las solicitudes SSR nunca muten `globalThis`, inicializa `ids` desde ese contador si `document` aparece después en el mismo runtime y valida que `next` sea un entero seguro `< Number.MAX_SAFE_INTEGER`.
5. Las colecciones indexadas por objetos de página son `Set`, `Map` o `WeakMap`; los documentos son claves `WeakMap` para que
   los documentos desconectados no queden retenidos (`listeners`, `modal-background`).
6. **Seguridad ante objetos no extensibles.** `writeMeta` lanza un `TypeError` si una fábrica de estado devuelve un objeto no extensible para evitar reinicios silenciosos del singleton. El seguimiento de advertencias por discrepancia de versión protege frente a objetos externos no extensibles y descriptores `state-warned` no configurables, recurriendo a un `WeakMap` compartido en `globalThis` bajo `Symbol.for("@zealakit/ui-engine/state-warned-fallback")` (o uno local al módulo si `globalThis` no es extensible).

## Modelo de confianza

El estado global de página bajo `Symbol.for("@zealakit/ui-engine/v1/...")` es escribible por cualquier script del mismo origen (same-origin). Los validadores protegen al engine frente a formas faltantes o malformadas — incluido estado escrito por otra copia o una versión obsoleta — pero no frente a código hostil. Por tanto, el protocolo asume que el código del mismo origen es de confianza; no ejecute scripts no confiables en el mismo origen.

## `layers`

| Campo | Tipo | Requerido | Significado |
| --- | --- | --- | --- |
| `stack` | `LayerRecord[]` | sí | Orden de registro; el último es el superior. |
| `subscribers` | `Set<(layers) => void>` | sí | Listeners de `subscribeLayers`. |
| `listeners` | `{ keydown, pointerdown }` | sí | Funciones de limpieza para los listeners de cierre compartidos (ambos pueden ser `null`). |

Campos de `LayerRecord`: `id: string`, `handle: LayerHandle`, `options: NormalizedLayerOptions`, `released: boolean`.

## `focus-scopes`

| Campo | Tipo | Requerido | Significado |
| --- | --- | --- | --- |
| `stack` | `FocusScopeRecord[]` | sí | Ámbitos activos, el último es el superior. |
| `modality` | `"keyboard" \| "pointer" \| "virtual"` | sí | Modalidad de entrada actual (D7/D17). |
| `modalitySubscribers` | `Set<(modality) => void>` | sí | Listeners de `subscribeModality`. |
| `trackingRetainers` | `number` | sí | Conteo de referencias que mantiene vivos los listeners de modalidad. |
| `tracking` | `{ keydown, pointerdown, focusin, resetTimer }` | sí | Limpiezas/temporizador de listeners de seguimiento (cada uno puede ser `null`). |
| `hadInputInTask` | `boolean` | sí | D17: si ocurrió entrada en esta tarea. |
| `listeners` | `{ keydown, focusin, focusout }` | sí | Listeners compartidos de foco/cierre (cada uno puede ser `null`). |

## `scroll-lock`

| Campo | Tipo | Requerido | Significado |
| --- | --- | --- | --- |
| `count` | `number` | sí | Conteo de referencias; `0` significa desbloqueado. |
| `saved` | `SavedScrollLockStyles \| null` | sí | Estilos en línea capturados en el primer bloqueo; `null` cuando está desbloqueado. |

`SavedScrollLockStyles` = `{ overflow: SavedProperty; paddingRight: SavedProperty }` donde `SavedProperty` = `{ value: string; priority: string }`.

## `ids`

| Campo | Tipo | Requerido | Significado |
| --- | --- | --- | --- |
| `next` | `number` | sí | Siguiente entero ≥ 1; los ids son `zealakit-<prefix>-<n>`. |

## `announcer`

| Campo | Tipo | Requerido | Significado |
| --- | --- | --- | --- |
| `regions` | `{ polite: HTMLElement \| null; assertive: HTMLElement \| null }` | sí | Regiones vivas creadas de forma perezosa. |
| `pending` | `{ polite: slot; assertive: slot }` | sí | Ids de frame/limpieza pendientes por nivel de cortesía. |

`slot` = `{ frame: number \| Timeout \| null; clear: Timeout \| null }`.

## `gestures`

Un gesto activo global de página (arrastre, redimensionamiento, movimiento de bloque), reclamado por el listener más interno que supera su umbral de movimiento (§13).

| Campo | Tipo | Requerido | Significado |
| --- | --- | --- | --- |
| `owner` | `GestureRecord \| null` | sí | El reclamante actual, o `null` cuando la página está inactiva. |

`GestureRecord` = `{ id: string; kind: string; element: ElementSource; pointerId: number \| null; cancel: (reason: string) => void; mounted?: boolean }`. `mounted` es aditivo y opcional: se establece una vez que el elemento se ha resuelto a un nodo conectado, de modo que la poda E19 nunca confunde un elemento aún no montado con uno eliminado.

Nota de confianza: como todo estado v1, es escribible por cualquier script del mismo origen. El validador rechaza una forma incorrecta (un propietario que no es registro, falta de `cancel`) y el estado se recrea, pero no puede impedir que código hostil tome el reclamo.

## `regions`

Regiones de foco y el ciclo F6 (§14).

| Campo | Tipo | Requerido | Significado |
| --- | --- | --- | --- |
| `records` | `Map<string, RegionRecord>` | sí | Regiones registradas por id. |
| `lastFocused` | `WeakMap<Element, Element>` | sí | Elemento de región → el último elemento enfocado dentro de ella. |
| `detach` | `(() => void) \| null` | sí | Libera las suscripciones compartidas `keydown`/`focusin`; `null` cuando no está en uso. |

`RegionRecord` = `{ id: string; element: ElementSource; parent: string | null; label: string | null; mounted?: boolean }`. `mounted` es aditivo y opcional: se establece una vez que el elemento se ha resuelto a un nodo conectado, de modo que la poda E21 nunca elimina una región que aún no se ha montado.

`parent` nunca decide la propiedad (eso es contención en `getOwningRegion`); solo ordena el ciclo F6, visitando un hijo registrado justo después de su padre en lugar de hacerlo en su propia posición del documento. Un ciclo solo incluye regiones cuyo elemento pertenece al documento recorrido; los listeners compartidos viven en el documento donde se ejecuta la copia del engine, por lo que un iframe recorre sus propias regiones.

Nota de confianza: igual que `gestures`. Cualquier script del mismo origen puede añadir, eliminar o reetiquetar una región; el validador solo rechaza una forma incorrecta (`records` no es `Map`, un registro malformado) y recrea el estado.

## `interaction-lock`

Bloqueo global de página para cursor y selección de texto mantenido mientras se ejecuta un gesto (§13.7, X24). Con conteo de referencias entre todas las copias del engine en la página, de modo que los arrastres anidados restauran la página exactamente una vez.

| Campo | Tipo | Requerido | Significado |
| --- | --- | --- | --- |
| `count` | `number` | sí | Conteo de referencias; `0` significa que la página está desbloqueada. |
| `cursor` | `string \| null` | sí | El valor de cursor aplicado actualmente, o `null`. |
| `saved` | `SavedInteractionStyles \| null` | sí | Valores de página capturados en la primera adquisición; `null` cuando está desbloqueado. |
| `owners` | `Map<string, InteractionLockRequest>` | sí | Id de bloqueo → la petición que ese bloqueo quiere actualmente. |

`SavedInteractionStyles` = `{ cursor: SavedProperty; userSelect: SavedProperty; webkitUserSelect: SavedProperty }` usando el mismo tipo `SavedProperty` que `scroll-lock`. `InteractionLockRequest` = `{ cursor: string | null; userSelect: string | null; gestureId: string | null }`.

Nota de confianza: igual que `gestures`. El validador rechaza un `owners` que no sea `Map`, un `count` negativo o no finito, y un registro `saved`/petición malformado, y luego recrea el estado.

## `listeners`
El nivel superior es un `WeakMap<Document, DocumentListeners>` (un hub por documento). Cada entrada:

| Campo | Tipo | Requerido | Significado |
| --- | --- | --- | --- |
| `keydown` | `ListenerHub` | sí | Listener en fase bubble para Escape. |
| `pointerdown` | `ListenerHub` | sí | Listener en fase capture para pulsación exterior. |
| `focusin` | `ListenerHub` | opcional (D8) | Listener en fase capture; añadido en el sitio para copias anteriores. |
| `focusout` | `ListenerHub` | opcional (D8) | Listener en fase capture; añadido en el sitio para copias anteriores. |

`ListenerHub` = `{ subscriptions: Set<{ handler, passive }>; listener: ((event) => void) | null; passive: boolean }`. Los listeners se adjuntan cuando llega el primer suscriptor y se eliminan con el último.

## `modal-background`
El nivel superior es un `WeakMap<Document, ModalBackgroundState>` creado de forma perezosa solo cuando existe `document`:

| Campo | Tipo | Requerido | Significado |
| --- | --- | --- | --- |
| `entries` | `Element[][]` | sí | Pila de conjuntos de raíces modales activas; la entrada superior define el límite activo no inerte. |
| `hidden` | `Map<HTMLElement, SavedAttributes>` | sí | Hermanos de nivel superior de `document.body` marcados actualmente con `inert` + `aria-hidden="true"` y sus valores originales `{ inert: string \| null; ariaHidden: string \| null }`. |

Liberar una entrada la extrae de `entries` y vuelve a aplicar la entrada superior anterior, o restaura todos los atributos guardados y elimina la entrada del documento cuando `entries` queda vacío.
