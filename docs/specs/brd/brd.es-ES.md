# BRD — Refactorización del ecosistema Zealakit Headless y @zealakit/ui-engine

Nov 23, 2026 · @nqhed

## 1. Información del documento y resumen

| Elemento | Contenido |
| --- | --- |
| Proyecto | Refactorización del ecosistema Zealakit Headless en torno a `@zealakit/ui-engine` |
| Versión | 2.0 (reemplaza el BRD 1.1 del 23/11/2026) |
| Alcance | overlay, omniselect, chrono, datagrid, disclosure, notice, pattern-input, quill (aún no inicializado) |
| Base | Inspección directa de los repositorios en `starup-projects` el 23/11/2026 |

Decisión central: construir `@zealakit/ui-engine` como capa 0, extrayéndolo del código de `overlay-core` en lugar de escribirlo desde cero. El código copiado aún no ha sido verificado, por lo que durante la implementación debe corregirse para que coincida con la especificación técnica (documento aparte), y no al revés. Todos los `*-core` importan el engine; ningún core importa otro core. El engine se publica primero, y los repositorios se actualizan después por oleadas con control de versiones.

Diferencias principales respecto al BRD 1.1:

- Separar dos problemas: dependencias horizontales (se resuelven de inmediato, sin engine) y coordinación del estado global de la página (requiere obligatoriamente el engine).
- Dividir el engine en dos capas: un kernel con estado (stateful) muy pequeño y estable; utilidades sin estado (stateless) mediante subpath.
- El singleton se garantiza mediante `peerDependencies` más un registro versionado en `globalThis`, no solo dependiendo de `peerDependencies`.
- El kernel debe estar listo antes de escribir `quill` y la capa puente `datagrid` ↔ `quill`, en lugar de esperar a que todos los paquetes estén completos para extraerlo.

## 2. Contexto y estado actual

Cada paquete headless es un repositorio pnpm workspace independiente, compuesto por `core` y los adaptadores `react`, `vue`, `svelte`, `vanilla`. La inspección del 23/11/2026 arrojó los siguientes resultados.

| Paquete | Versión | Core (líneas TS) | Dependencia horizontal | Notas |
| --- | --- | --- | --- | --- |
| overlay | 1.0.1 | \~4.900 | No | Ya incluye positioning, layer stack, dismissal, focus, scroll-lock, portal, events, animation. `overlay-core` tiene `@floating-ui/dom` en `dependencies`. |
| omniselect | 1.0.0-beta.1 | \~2.500 | **Sí**: todos los adaptadores declaran `overlay-*` en `dependencies` | `omniselect-react` reexporta el tipo `Placement` de overlay en su API pública. |
| chrono | 1.0.0-beta.1 | \~21.000 | Sí, pero de forma correcta | Popover separado en `chrono-picker-*`, overlay declarado en `peerDependencies`. Este es el patrón estándar a replicar. |
| datagrid | 0.0.0 / 1.0.0-beta.1 | \~16.000 | No | `datagrid-react` implementa su propio menú contextual, sin registrarse en la pila de capas compartida. Compilado con rslib, a diferencia del resto de repositorios. |
| notice | 1.0.0-beta.1 | \~3.600 | No | Tiene sus propios announcer, presence, animation y global-state. |
| disclosure | 1.1.0 | \~1.000 (vanilla) | No | No tiene paquete core; la lógica reside en el adaptador vanilla. |
| pattern-input | 1.0.0-beta.1 | \~5.600 | No | Lógica de entrada específica, poca duplicación con otros paquetes. |
| quill | — | — | — | Aún no existe repositorio en `starup-projects`. |

Código duplicado confirmado:

- `global-state.ts` es idéntico en overlay, omniselect, notice y chrono; solo cambia el espacio de nombres de la clave `Symbol.for("@zealakit/<pkg>-core/v1/...")`.
- Announcer: 2 copias (notice, chrono).
- Animation / presence: 4 copias (overlay, notice, disclosure, omniselect).
- Contador de id: una copia por paquete.

Progreso de `ui-engine`: el repositorio `starup-projects/ui-engine` ya fue creado y contiene una copia del kernel de `overlay-core` (layer, focus, events, lifecycle, scroll-lock, utils, types). Quedan 3 archivos de tipos sobrantes (`animation`, `positioner`, `positioning`), aún no tiene pruebas, aún no se ha confirmado una compilación limpia y `package.json` sigue teniendo `private: true`.

## 3. Problemas a resolver

Existen cuatro problemas distintos. Solo P2 requiere realmente del engine.

| Código | Problema | Consecuencia | ¿Requiere engine? |
| --- | --- | --- | --- |
| P1 | Dependencia horizontal: omniselect arrastra overlay mediante `dependencies`, exponiendo el tipo de overlay en la API | Los usuarios que instalan omniselect arrastran overlay; cambiar overlay puede romper omniselect | No. Usar el patrón `chrono-picker` |
| P2 | Estado global de página dividido: cada paquete tiene su propia pila de capas, id y announcer debido a espacios de nombres distintos | Al anidar quill → datagrid → omniselect, Esc y el clic exterior cierran la capa equivocada y el foco se filtra | **Sí** |
| P3 | Código duplicado (global-state, announcer, animation, id) | Corregir un error en un sitio y olvidar tres; el comportamiento diverge entre paquetes | Recomendable |
| P4 | Violación del compromiso Zero-Dependency: `overlay-core` usa `@floating-ui/dom` | Contradice el mensaje del producto | Sí, si el engine provee su propio positioning |

Además, cada paquete es un repositorio independiente, por lo que cuando el engine cambia hay que publicarlo y luego actualizar la versión en 6–7 repositorios. Esto es una barrera operativa, no un error técnico (véase la sección 10).

## 4. Objetivos

Objetivos de negocio:

1. **Instalación bajo demanda:** los usuarios solo instalan `ui-engine` y exactamente los paquetes que necesitan. Ningún paquete arrastra otro paquete de componentes.
2. **Componibilidad:** anidar múltiples componentes (omniselect dentro de una celda de datagrid, datagrid dentro de un documento quill) sin conflictos de atajos de teclado, clic derecho ni foco. Este es el diferenciador competitivo de Zealakit.
3. **Experiencia uniforme:** todos los paquetes responden igual ante el teclado, el ratón, el tacto y los lectores de pantalla.
4. **Mantener el compromiso Zero-Dependency** en el runtime del usuario.

Objetivos técnicos:

1. Un único runtime de coordinación por página, incluso cuando hay múltiples copias del engine instaladas o se mezclan varios frameworks en la misma página.
2. El kernel tiene una API pequeña y con pocos cambios; cada breaking change del kernel es un evento poco frecuente.
3. Una sola implementación para cada comportamiento compartido.
4. Migrar cada repositorio sin romper a los usuarios actuales cuando no haya una versión major ni guía de migración.

## 5. Arquitectura objetivo y reglas de dependencias

Las dependencias solo van de capas superiores a capas inferiores. Los core importan el engine; el engine no contiene ni sabe nada de ningún core.

&#91;embedded content: arquitectura objetivo · 4 capas, dependencias solo hacia abajo\]

Reglas obligatorias, verificadas mediante lint o CI:

1. `ui-engine` no importa ningún paquete `@zealakit/*`.
2. Un `*-core` solo puede importar `ui-engine`, no otro `*-core`.
3. Un adaptador solo puede depender de su propio core, más el engine como peer.
4. Las dependencias cruzadas entre dos componentes solo pueden residir en un paquete compuesto, y únicamente como `peerDependencies`.
5. No reexportar tipos de otro paquete en la API pública. Los tipos compartidos (por ejemplo, `Placement`) se colocan en el engine.

## 6. Alcance de ui-engine

El engine tiene dos capas con distintos niveles de compromiso de estabilidad. El kernel es el protocolo entre paquetes, por lo que casi nunca debe cambiar. Las utilidades pueden evolucionar más rápido.

| Módulo | Capa | Punto de entrada | Fuente de extracción | Consumidores principales |
| --- | --- | --- | --- | --- |
| global-state (registro versionado) | Kernel | `@zealakit/ui-engine` | overlay, omniselect, notice, chrono | Todos |
| Layer stack & dismissal (Esc, clic exterior, orden de capas) | Kernel | `@zealakit/ui-engine` | `overlay-core/layer` | overlay, omniselect, datagrid, chrono-picker, quill |
| Focus scope (contención, restauración, distinción teclado/ratón) | Kernel | `@zealakit/ui-engine` | `overlay-core/focus` | overlay, omniselect, datagrid, disclosure |
| Scroll lock | Kernel | `@zealakit/ui-engine` | `overlay-core/scroll-lock` | overlay, diálogos |
| Id | Kernel | `@zealakit/ui-engine` | todos los paquetes | Todos |
| Announcer (live region) | Kernel | `@zealakit/ui-engine` | notice, chrono | notice, omniselect, chrono, pattern-input |
| Positioning (propio, reemplaza `@floating-ui/dom`) | Utility | `/position` | `overlay-core/positioning` | overlay, omniselect, chrono-picker, barra de herramientas de quill |
| Presence & animation | Utility | `/presence` | overlay, notice, disclosure, omniselect | notice, overlay, disclosure |
| Keyboard: roving focus, typeahead, list nav | Utility | `/keyboard` | omniselect, overlay menu | omniselect, disclosure, chrono |
| Pointer: outside press, primary pointer, long press | Utility | `/pointer` | `overlay-core/events` | datagrid, quill, overlay, ripple |
| Store ligero (subscribe/notify) | Utility | `/store` | omniselect, chrono | los `*-core` |

Alcance 1.0: el kernel (global-state, layer stack, focus scope, scroll lock, id, announcer) junto con `/pointer`, `/keyboard` y `/position`. `/presence` y `/store` quedan para después de la 1.0, según necesidad; por tanto, la migración de la animación de notice, disclosure y omniselect a `/presence` solo se realiza cuando `/presence` esté disponible.

Fuera de alcance:

- CSS, colores, tipografía: pertenecen a la futura capa de interfaz, aún no construida y sin nombre oficial.
- Lógica de negocio propia de cada paquete: grid navigation de datagrid, drag engine de chrono, lexer de pattern-input. Solo se extraen cuando 2 o más paquetes comparten la misma semántica.
- Código acoplado al framework (hook, composable, rune): permanece en el adaptador.
- Controladores de overlay (tooltip, context menu, popover): permanecen en `overlay-core`.

Protocolo singleton: todo estado global de página reside bajo la clave `Symbol.for("@zealakit/ui-engine/v<N>/<name>")`. Dos copias del engine con el mismo `v<N>` comparten el estado. Cuando cambia la estructura del estado se incrementa `N`; solo puede incrementarse junto con una versión major del engine.

## 7. Cambios por paquete

| Paquete | Cambio | Nivel de versión | ¿Breaking para el usuario? |
| --- | --- | --- | --- |
| ui-engine (nuevo) | Completar el kernel, escribir pruebas, quitar `private`, publicar `1.0.0-beta.1` y luego `1.0.0` | 1.0.0-beta.1 → 1.0.0 | No (paquete nuevo) |
| overlay | `overlay-core` importa el kernel desde el engine, mantiene todas las exportaciones antiguas mediante reexportación; declara el engine en peer; luego reemplaza `@floating-ui/dom` por `/position` | 1.x minor, luego 2.0 al eliminar exportaciones antiguas | Solo al pasar a 2.0 |
| omniselect | Separar popover en `omniselect-popover-*` (patrón chrono-picker), mover overlay a peer; eliminar reexportación de `Placement`; core usa el engine para id, announcer, presence, typeahead | 1.0.0 (en beta) o 2.0 | **Sí**, requiere guía de migración |
| chrono | `chrono-core` usa el engine para id, announcer, global-state; picker mantiene el patrón actual | minor | No |
| datagrid | El menú contextual y el editor de celdas se registran en el layer stack y focus scope del engine; unificar la toolchain de compilación con el resto de repositorios (actualmente usa rslib) | previo a 1.0 | No (aún inestable) |
| notice | Usar announcer, presence, id y global-state del engine; region focus y hotkey usan focus scope | minor | No |
| disclosure | La animación usa `/presence`; considerar separar `disclosure-core` para uniformidad estructural | minor | No |
| pattern-input | Usar solo id y announcer del engine | minor | No |
| quill (nuevo) | Construido desde cero sobre el engine; la barra de herramientas flotante usa `/position`, el menú usa layer stack | — | — |
| Editor bridge datagrid ↔ quill | Paquete compuesto, peer: `datagrid-*` + `quill-*` + engine; aísla eventos y sincroniza undo/redo | — | — |

## 8. Escenarios de uso principales

**Escenario 1: instalación bajo demanda.** El usuario instala `@zealakit/ui-engine`, `@zealakit/datagrid-react` y `@zealakit/omniselect-react`. No aparece ningún paquete overlay en `node_modules`. Si necesita el desplegable flotante para omniselect, instala además `omniselect-popover-react` y `overlay-react`.

**Escenario 2: anidamiento en 3 niveles quill → datagrid → omniselect.** El usuario inserta una tabla en el documento mediante el bridge, hace clic derecho para abrir el menú de columna y luego abre omniselect en una celda. Todos se registran en el mismo layer stack y focus scope.

1. 1.º Esc: cierra la lista de omniselect y devuelve el foco a la celda en edición.
2. 2.º Esc: sale del modo de edición de celda y devuelve el foco a la celda en la cuadrícula.
3. 3.º Esc: devuelve el cursor al texto de quill justo después de la tabla.
4. Clic fuera de omniselect pero dentro de la tabla: solo cierra la capa superior, sin salir del modo de edición de celda.
5. Clic derecho dentro de la tabla abre el menú de datagrid, no el menú de quill.

**Escenario 3: notificaciones del sistema.** Cuando aparece un nuevo toast, `/presence` coordina las transiciones de entrada/salida y announcer emite el contenido a través de la live region compartida. No se pierde la posición actual de escritura del usuario.

**Escenario 4: mezcla de frameworks o instalación duplicada.** La página tiene `overlay-react` y `omniselect-vue` (por ejemplo, en un micro-frontend), o npm instaló dos versiones del engine debido a rangos incompatibles. Ambos siguen compartiendo un único layer stack mediante el registro `globalThis`, siempre que compartan el protocolo `v<N>`.

## 9. Requisitos no funcionales

| Código | Requisito | Método de verificación |
| --- | --- | --- |
| NFR-1 | Zero-dependency: `ui-engine` no tiene `dependencies` | CI verifica el `package.json` del engine y de todos los `*-core` |
| NFR-2 | Tree-shake: `sideEffects: false`, cada grupo de utilidades es un subpath export | Bundle de prueba importando solo `/position`, verificando que no arrastra focus ni announcer |
| NFR-3 | Medir y monitorizar el tamaño del kernel y de cada subpath para detectar crecimientos anómalos; no bloquear releases por tamaño, priorizando menos errores | `size-budgets.json` según el patrón del repo chrono, ejecutado en CI |
| NFR-4 | Framework-agnostic: no importa React, Vue ni Svelte; funciona en webview de Tauri/Electron | Lint bloquea importaciones; ejemplo vanilla ejecutándose en webview |
| NFR-5 | SSR-safe: no accede a `window`/`document` al importar | Prueba de importación en Node sin DOM |
| NFR-6 | Rendimiento: los listeners globales (`keydown`, `pointerdown`) se adjuntan una vez por página, no por capa | El benchmark existente de datagrid no se ralentiza tras migrar al engine |
| NFR-7 | Pruebas independientes: cada regla del kernel tiene pruebas unitarias con happy-dom; los escenarios anidados tienen e2e en navegador real | Pruebas migradas de `overlay-core/tests`; e2e con Playwright (datagrid ya tiene configuración) |
| NFR-8 | Accesibilidad: cumple los patrones WAI-ARIA APG para dialog, menu, listbox, grid | Verificación manual con VoiceOver y NVDA para los escenarios 2 y 3 |

## 10. Versionado, compatibilidad y migración

Principio: publicar el engine primero, modificar los repositorios después. Los repositorios aún no actualizados siguen funcionando con su versión publicada anterior, de modo que los usuarios actuales no se ven afectados hasta que actualicen activamente la versión.

1. **Declaración del engine:** cada adaptador y paquete compuesto declara `@zealakit/ui-engine` en `peerDependencies` (rango `^1`) y `devDependencies`. El engine no debe incluirse en el bundle del adaptador.
2. **Transición no breaking (minor):** el paquete pasa a usar el engine pero conserva todas las exportaciones públicas antiguas mediante reexportación. Las exportaciones antiguas se marcan con `@deprecated` y solo se eliminan en la siguiente major.
3. **Breaking (major):** eliminar una dependencia horizontal (omniselect → overlay), eliminar tipos expuestos o eliminar exportaciones antiguas. Cada major incluye una guía de migración en README y CHANGELOG.
4. **Un nuevo peer también es breaking:** el usuario debe instalar el engine por su cuenta. Si se introduce un peer en una minor, debe mostrarse una advertencia clara en runtime cuando falte el engine, acompañada de instrucciones de instalación.
5. **Engine 1.0.0-beta:** etapa con API aún abierta a cambios. Solo overlay lo prueba primero. Cuando el kernel haya pasado por overlay, omniselect y datagrid, se cierra `1.0.0`.
6. **Protocolo `v<N>`:** independiente del semver del paquete. Solo se incrementa cuando cambia la estructura del estado compartido, y siempre va acompañado de una major del engine.
7. **Publicación:** usar changesets para registrar cambios y sincronizar versiones, ya que cada paquete es un repositorio independiente.

Durante el desarrollo, los repositorios consumidores pueden apuntar al engine local mediante `link:` o `pnpm link`. Debe restaurarse la versión publicada antes de hacer release.

## 11. Hoja de ruta de implementación

Cambio respecto al BRD 1.1: el kernel se desarrolla primero, y `quill` y el `bridge` al final. La hoja de ruta no tiene fechas fijas; cada fase solo comienza tras superar la puerta de control anterior.

&#91;embedded content: hoja de ruta · 5 fases, 3 puertas de control\]

Pausar el desarrollo de las demás librerías hasta el lanzamiento de `ui-engine` para evitar pérdida de contexto. Tras el lanzamiento, retomar todo el headless UI. La eliminación de la dependencia horizontal (omniselect → overlay) se realiza en la Fase 2, ya que hacerlo antes rompería las aplicaciones.

## 12. Riesgos y mitigaciones

| Riesgo | Impacto | Mitigación |
| --- | --- | --- |
| El engine crece hasta convertirse en un «god package» | Cada breaking change arrastra una major en todo el ecosistema | Separar kernel y utilities; extraer al engine solo cuando 2 o más paquetes compartan la misma semántica; revisar la API del kernel antes de la 1.0 |
| Versiones duplicadas del engine en `node_modules` | Dos pilas de capas, Esc cierra la capa incorrecta | Peer `^1` más registro versionado en `globalThis` (escenario 4) |
| Romper a los usuarios actuales al separar omniselect | Error de módulo faltante, pérdida del tipo `Placement` | Publicar major o aprovechar la etapa beta; guía de migración; mantener reexportación deprecated durante una versión |
| Reescribir positioning en lugar de `@floating-ui/dom` provoca fallos de posicionamiento | El popover se desalinea o se invierte mal en los bordes | Hacerlo después del kernel; ejecutar pruebas comparativas contra floating-ui con los mismos casos antes de sustituirlo |
| Repositorios separados ralentizan el desarrollo simultáneo del engine y los consumidores | Publicaciones y subidas de versión constantes, facilidad de desajuste | Mantener repositorios separados en la org (decisión cerrada, sin monorepo); en desarrollo paralelo usar `pnpm link` |
| Semántica divergente entre copias duplicadas (ej. 4 copias de animation) | Tras unificar, el comportamiento de un paquete cambia silenciosamente | Escribir pruebas de comportamiento para cada copia antes de unificar; unificar paquete por paquete, no todos a la vez |
| Escribir quill y el bridge antes de estabilizar el kernel | Aparece otra implementación propia de layer/focus que habría que fusionar después | Bloqueo: quill solo comienza tras el hito G1 (sección 11) |
| Recursos de una sola persona y múltiples repositorios | Los plazos se alargan, riesgo de quedar a medias | Cada fase aporta valor por sí misma si se detiene; priorizar overlay, omniselect y datagrid |

## 13. Criterios de aceptación

- [ ] Ningún paquete `*-core` ni adaptador tiene otro paquete de componente en `dependencies`. Las dependencias cruzadas solo residen en paquetes compuestos, como peer.
- [ ] Instalar `datagrid-react` + `omniselect-react` en un proyecto vacío: `node_modules` contiene exactamente un `@zealakit/ui-engine` y ningún paquete overlay.
- [ ] `ui-engine` y todos los `*-core` tienen `dependencies` vacío (incluyendo la eliminación de `@floating-ui/dom`).
- [ ] No quedan archivos `global-state.ts` ni announcers propios en los paquetes; todas las claves de estado global de página están bajo el espacio de nombres `@zealakit/ui-engine/v<N>`.
- [ ] E2e del escenario 2 pasa en Chromium, Firefox y WebKit: 3 pulsaciones de Esc cierran en el orden correcto, el clic exterior solo cierra la capa superior y el clic derecho abre el menú correcto.
- [ ] E2e del escenario 4 pasa: `overlay-react` y `omniselect-vue` en la misma página comparten el mismo layer stack.
- [ ] El tamaño de cada punto de entrada se ha medido y registrado (sin bloquear releases); el benchmark de datagrid no se ha ralentizado.
- [ ] Cada major tiene guía de migración; los usuarios de versiones minor no tienen que modificar su código.

## 14. Decisiones de diseño

| Pregunta | Opciones | Propuesta |
| --- | --- | --- |
| Organización de repositorios | Un repositorio independiente por paquete en la org zealakit (cerrado). Monorepo descartado | Mantener repositorios separados; engine minimalista compartido vía npm. Cerrado |
| Positioning | Mantener `@floating-ui/dom` / Implementarlo en `/position` | Implementarlo en `/position` para mantener Zero-Dependency; parte de 1.0, overlay debe eliminar `@floating-ui/dom` antes de que el engine llegue a 1.0. Cerrado |
| Separación de omniselect | Nueva major / Aprovechar mientras está en `1.0.0-beta` | Hacerlo en la Fase 2, tras el release del engine; si omniselect sigue en beta, integrarlo en 1.0.0 |
| Presupuesto de tamaño del kernel y subpath | Medir y monitorizar; no bloquear releases por tamaño | Medir tras compilación limpia, registrar en README; prioridad a la calidad y menos errores sobre el tamaño. Cerrado |
| ¿disclosure tiene su propio paquete core? | Mantener lógica en vanilla / Separar `disclosure-core` | Separar, para que todos los paquetes tengan la misma estructura |
| Nomenclatura | `ui-engine` (BRD) / `client engine` (diagrama antiguo) | Unificar como `@zealakit/ui-engine` |
| Toolchain de compilación | tsc (mayoría de repos) / rslib (datagrid) | Unificar criterio, decidir al actualizar cada repositorio |
| Background inert para modal | En overlay / En el engine | Mantener en overlay (conteo de referencias interno), aplicado solo a capas modales; mover al engine cuando un segundo paquete necesite modales. Cerrado |
| Overlays paralelos (no modales) | Por defecto como modal / Permitir desactivar cada comportamiento | Por defecto comportamiento seguro; el desarrollador desactiva cada opción en la capa (`modal`, `outsidePress`, `escapeKey`). Detalles en la especificación técnica, sección 4. Cerrado |
| Convenciones de API | `type` o `interface`; nombres de funciones; prefijo id | Usar `type`, no usar `interface`; funciones que crean recursos liberables nombradas `create*`; id con prefijo `zealakit-`. Detalles en la especificación técnica. Cerrado |
