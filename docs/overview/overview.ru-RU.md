# @zealakit/ui-engine

[English](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.en-US.md) | [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.vi-VN.md) | [中文](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.zh-CN.md) | [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ru-RU.md) | [Español](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.es-ES.md) | [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ja-JP.md) | [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.lo-LA.md) | [Français](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.fr-FR.md) | [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.de-DE.md)

![Zealakit UI Engine cover](https://github.com/zealakit/ui-engine/blob/main/assets/images/ui-engine-cover.jpg?raw=true)

Независимое от фреймворка ядро, общее для пакетов Zealakit UI: единый общестраничный runtime, который координирует закрытие слоёв (layer dismissal), focus scope, блокировку прокрутки (scroll lock) и генерацию id для каждой копии движка на странице. Ноль runtime-зависимостей, без привязки к фреймворку, без стилей.

Статус: **`1.0.0-beta.3` — бета-предрелиз; API могут меняться до `1.0.0`.** Техническая спецификация и принятые архитектурные решения находятся в [`docs/specs/`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/).

> **Note**
> `@zealakit/ui-engine` — это независимое от фреймворка ядро и набор утилит для создания оверлеев, меню и других многослойных интерфейсов. Это не библиотека компонентов: оно не содержит компонентов, CSS или адаптеров фреймворков. Устанавливайте его один раз на страницу; пакеты Zealakit используют его как peer dependency.

## API reference

Начните с [Руководства по интеграции](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.ru-RU.md) и [Agent Skill](https://github.com/zealakit/ui-engine/blob/main/skills/ui-engine.md). Каждый публичный экспорт снабжён TSDoc и отслеживается в API-отчётах в [`etc/ui-engine.api.md`](https://github.com/zealakit/ui-engine/blob/main/etc/ui-engine.api.md) (по одному отчёту на каждый subpath). Общестраничный контракт между копиями движка описан в [`docs/specs/protocol-v1/protocol-v1.ru-RU.md`](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.ru-RU.md).

Публичные точки входа: `@zealakit/ui-engine`, `/pointer`, `/keyboard`, `/position`, `/floating`, `/presence`, `/drag` и `/clipboard`. Точка входа `@zealakit/ui-engine/internal` предназначена только для пакетов Zealakit: она не даёт гарантий SemVer и здесь не документируется. Она меняется только в **minor**-релизе движка, но никогда в patch, а импортирующий её пакет объявляет peer dependency как `~<minor>` (в период беты: точно `1.0.0-beta.3`).

## Install

В приложении установите движок один раз рядом с используемыми пакетами Zealakit:

```bash
npm install @zealakit/ui-engine @zealakit/overlay-react
```

В пакете, который использует движок, объявляйте его как peer **и** dev dependency, и никогда как обычную dependency:

```json
{
  "peerDependencies": { "@zealakit/ui-engine": "^1.0.0-beta.3", "react": "^18.0.0 || ^19.0.0" },
  "devDependencies": { "@zealakit/ui-engine": "^1.0.0-beta.3" }
}
```

Единственная установленная копия принадлежит приложению. Ни один пакет не должен добавлять движок в `dependencies` или включать его в собственный `dist`. Держите установленной не более одной копии; см. следующий раздел.

## One engine per page

Общестраничное состояние хранится в `globalThis` под версионированными ключами `Symbol.for`, а не в переменных модуля. Поэтому две копии движка (дублирующиеся установки, два микрофронтенда) разделяют общий стек слоёв, стек фокусов, счётчик блокировок прокрутки и счётчик id.

`v1` в каждом ключе — это версия **протокола**. Копии с общим протоколом разделяют состояние; структура состояния может расширяться только опциональными полями. Повышение версии протокола происходит только в major-релизе движка, после чего старая и новая версии перестают видеть друг друга. Если две версии движка делят `v1`, движок один раз предупреждает в режиме разработки, чтобы смешанную установку было легко заметить.

## Trust model

Общестраничное состояние под `Symbol.for("@zealakit/ui-engine/v1/...")` доступно для записи любому скрипту того же origin. Валидаторы защищают движок от отсутствующих или повреждённых структур — включая состояние, записанное другой копией или устаревшей версией — но не от вредоносного кода. Поэтому протокол предполагает, что код того же origin является доверенным; не запускайте недоверенные скрипты на том же origin.

## API overview

Всё перечисленное ниже экспортируется из корня пакета, с TSDoc и примерами в объявлениях типов.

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

Каждая всплывающая поверхность — popover, меню, диалог, редактируемая ячейка таблицы — регистрирует один слой в едином общестраничном стеке. Только стек решает, что закрывают Escape и нажатия снаружи, поэтому компоненты никогда не вешают собственные слушатели на `document`.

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

`onDismiss` — единственный сигнал: движок никогда не закрывает слой за вас (§4 правило 5). Escape закрывает не более одного слоя за нажатие; нажатие снаружи может закрыть несколько, останавливаясь на слое под указателем или на модальном слое.

Опции закрытия и рецепт для параллельного (немодального) оверлея:

| Option | Default | Parallel overlay |
| --- | --- | --- |
| `modal` | `false` (dialogs pass `true`) | `false` |
| Background inert | задача оверлея, следует за `modal` | не применимо |
| `trap` в связанном focus scope | `false`; диалоги включают его | `false` |
| `dismiss.outsidePress` | `true` | `false` |
| `dismiss.escapeKey` | `true` | `"ignore"` (или `true` для закрытия по Escape) |
| `dismiss.focusOutside` | `false` | `false` |

Три правила не дают параллельным оверлеям ломать другие слои: `escapeKey: false` поглощает Escape (E1), а `"ignore"` передаёт его ниже (E15); `outsidePress: false` пропускается, не являясь точкой остановки (E16); модальный слой, открытый поверх параллельного оверлея, блокирует его (E17).

### Layer stack recipes

Три паттерна покрывают большинство сценариев: панель инструментов, привязанная к редактору, перетаскивание как временный слой и панель в нативном top layer браузера. Пакеты Zealakit используют внутренний gesture claim, чтобы одновременно выполнялось только одно перетаскивание.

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

Focus scope переводит фокус внутрь при активации, при необходимости удерживает Tab (focus trap) и возвращает фокус при деактивации.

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

Возврат фокуса пропускается, если пользователь уже перешёл за пределы scope (§5 правило 3). `getModality()` сообщает последний тип ввода (`"keyboard"`, `"pointer"`, `"virtual"`) для стилизации focus-ring; `subscribeModality` отслеживает изменения.

`createRegion({ element, parent, label })` и `getOwningRegion(target)` регистрируют F6 landmark-регионы из корневой точки входа (`D30`).

### Scroll lock

```ts
const unlock = createScrollLock();
unlock(); // idempotent; the page unlocks when the last lock is released
```

Подсчёт ссылок по всей странице и между копиями движка: первая блокировка скрывает overflow на `documentElement` и компенсирует полосу прокрутки, последняя разблокировка восстанавливает точные прежние inline `overflow` и `padding-right` (включая `!important`).

`createModalBackground(roots, { exempt })` аналогично ведёт подсчёт ссылок на документ (`E48`), помечая неисключённых соседей `body` как `inert` и `aria-hidden="true"`, сохраняя live regions и восстанавливая прежние атрибуты при очистке.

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

Одна пара визуально скрытых live regions создаётся лениво для всей страницы и разделяется каждой копией движка. Сообщения записываются только через `textContent` (разметка никогда не интерпретируется), идентичное сообщение очищается и записывается снова на следующем кадре для повторного озвучивания, а регион очищается сам через 7 секунд по умолчанию (D10). `announce` никогда не перемещает фокус; используйте реальные компоненты для интерактивного контента. Известное ограничение: некоторые скринридеры игнорируют live regions, отрендеренные вне диалога `aria-modal` (проверяется вручную в плане тестирования браузеров).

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

`/pointer` не хранит состояния: он добавляет слушатели на элемент и возвращает функцию очистки. Long press по умолчанию срабатывает через 500 мс и при смещении не более 10 px, только для touch и pen. `onContextMenu` нормализует правый клик мыши, клавишу ContextMenu / Shift+F10 (центр элемента) и долгое нажатие на touch-устройствах (iOS Safari), а также предотвращает браузерное меню.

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

`createRovingFocus` оставляет доступным по Tab ровно один элемент, перемещает фокус стрелками (с учётом ориентации и RTL), поддерживает зацикливание, Home/End и пропускает отключённые элементы. `createTypeahead` — это буфер поиска при наборе на 500 мс без собственных слушателей (передавайте ему каждый `keydown`), начинает поиск после активного элемента с переходом по кругу, циклически переключает повторяющиеся символы и сравнивает без учёта регистра и диакритики, включая вьетнамскую `đ` (`"dau"` находит `"Đậu"`). Пробел продолжает запрос, но никогда не начинает его.

Оба хелпера также поддерживают **index mode** для виртуализированных коллекций, где отрендерено только окно элементов: передайте `count` + `getItemAt` (и опционально `ensureRendered`) в `createRovingFocus`, или `count` + `getTextAt` в `createTypeahead`. Перемещение и typeahead работают по логическим индексам, рендерят элемент перед фокусировкой и никогда не сканируют более `count` элементов за одно нажатие клавиши. Два режима оформлены как размеченное объединение (discriminated union), поэтому смешивание `items` с `count` не скомпилируется.

`createCompositionGuard(element, { onStart, onUpdate, onEnd })` отслеживает IME-композицию одного поля ввода: `composing`, отмеченные `data` и `justEnded(event)`, которое остаётся `true` до конца текущей задачи после `compositionend`, чтобы подтверждающий Enter в Safari не воспринимался как команда. `isImeComposing` реэкспортируется для единого определения во всех обработчиках (`isComposing || keyCode === 229`).

`createActiveDescendant(options)` управляет навигацией `aria-activedescendant`, сохраняя DOM-фокус на `container` (`E43`), поддерживает асинхронный `ensureRendered` с отменой устаревших перемещений (`E27`), ближайшую прокрутку в область видимости (`E44`) и игнорирует IME-композицию (`E45`).

`parseShortcut` / `matchShortcut` (`E46`) обеспечивают кроссплатформенное (`Mod`) и независимое от раскладки (`event.code`) сопоставление горячих клавиш с фильтрацией AltGr, мёртвых клавиш и IME-композиции. `createSeparatorKeys` / `handleSeparatorKey` (`E47`) реализуют клавиатурную навигацию WAI-ARIA Window Splitter с поддержкой RTL и обновлением `aria-value*`.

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

`computePosition` работает синхронно (D19) и возвращает `x`, `y`, итоговый `placement`, `strategy`, измеренные `rects` и применённый `shift`. Варианты размещения — 12 значений floating-ui с учётом RTL; опции: `offset` (`number | { mainAxis, crossAxis, alignmentAxis }`), `flip`, `shift`, `padding`, `boundary` и `strategy`. Массива middleware здесь нет:

| `@floating-ui/dom` | `@zealakit/ui-engine/position` |
| --- | --- |
| `computePosition(ref, el, { middleware: [offset(8), flip(), shift()] })` | `computePosition(ref, el, { offset: 8, flip: true, shift: true })` |
| `autoUpdate(ref, el, update)` | `autoUpdate(ref, el, update)` |
| `middlewareData.arrow` / custom arrow middleware | вычисляется из `result.rects` и `result.shift` (D11) |

`autoUpdate` владеет слушателями и наблюдателями конкретного экземпляра (D20), объединяет обновления в один вызов на кадр и удаляет всё при очистке. Собственный parity-набор движка сравнивает его с `@floating-ui/dom` в Chromium, Firefox и WebKit.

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

`createFloating` объединяет позиционирование, `autoUpdate`, выбор цели портала (`resolvePortalTarget`), закрытие слоёв и опциональный focus trap в единый handle (`open()`, `close()`, `setOptions()`, `destroy()`). Используйте `portal: "auto"`, чтобы popover-окна, открытые внутри модального диалога, оставались вне `inert`-предков.

### Presence (`/presence`)

```ts
import { createPresence, waitForExit } from "@zealakit/ui-engine/presence";

const presence = createPresence(panel, { onExitComplete: () => panel.remove() });
panel.dataset.state = "closed";
presence.exit();
```

`waitForExit(el, { timeout?, subtree? })` завершается, когда конечные CSS/WAAPI-анимации элемента заканчиваются: мгновенно, если ничего не анимируется (E32), и только после защитного `timeout`, если анимации бесконечны (E33). `createPresence` оборачивает его методами `exit()`, `cancel()` (без вызова завершения после отмены, E34) и `destroy()`. Таймаут по умолчанию — 1000 мс; пакет notice передаёт 10000 мс для длинных тостов. `prefers-reduced-motion` остаётся на усмотрение пакета: presence ждёт реально запущенную анимацию и завершается сразу, если пакет её отключил (E36). `/presence` также экспортирует типы таймингов (`AnimationTimingFunction`, `AnimationEasing`, `AnimationTiming`, `ResolvedAnimationTiming`): только типы, при этом каждый компонент сохраняет собственные значения по умолчанию (E37).

### Drag (`/drag`)

```ts
import { createDragSession, getDropZone } from "@zealakit/ui-engine/drag";

const session = createDragSession(handle, {
  handleOwner: "my-widget",
  cursor: "grabbing",
  onMove: ({ delta }) => moveBy(delta.x, delta.y),
});
```

`createDragSession` захватывает общестраничный жест при достижении порога до взятия pointer capture (E23), уважает сторонних владельцев `data-zealakit-gesture-handle` (E25), отменяется по нативному `dragstart` (E26) или Escape через временный слой, захватывает interaction lock, объединяет перемещения и опциональные обновления `createAutoScroll` в один цикл `requestAnimationFrame` (NP9) и подавляет последующий `click`. Также экспортирует `clampPoint`, `snapToStep`, `snapToGrid` и `getDropZone`.

### Clipboard (`/clipboard`)

```ts
import { isSafeUrlScheme, readDataTransfer } from "@zealakit/ui-engine/clipboard";

const payload = readDataTransfer(event.clipboardData);
const safe = isSafeUrlScheme(payload.uriList[0] ?? "");
```

`readDataTransfer` извлекает сырые `files`, `text`, `html`, `uriList` (`parseUriList`) и пользовательские MIME-значения без парсинга HTML в DOM (`E49`, `NS8`), а `isSafeUrlScheme` блокирует обфусцированные URL `javascript:`, `vbscript:` и не-изображения `data:` (`E50`, `NS9`).

## Server rendering

Импорт пакета не имеет побочных эффектов: до вызова API не затрагиваются `window`, `document`, слушатели или таймеры. Состояние страницы создаётся лениво и в состоянии покоя не удерживает ссылок на DOM.

`createId` использует общий счётчик на странице и **не** гарантирует совпадения значений на сервере и клиенте. При SSR используйте механизм фреймворка (например, `useId` в React) для разметки, а `createId` оставьте для клиентского или ванильного кода.

## Browser support

Baseline «widely available». Матрица релиза запускает реальные браузерные тесты в Chromium, Firefox и WebKit, а также модульные тесты в Node с `happy-dom`; см. `docs/specs/` и CI-воркфлоу.

## Security

- Никаких `innerHTML`, `outerHTML` или `insertAdjacentHTML`; контент записывается через DOM-узлы и `textContent`.
- Никаких `eval`, `new Function`, внедряемых элементов `<style>` и `setAttribute("style")`. Стили записываются через CSSOM (`element.style.setProperty`), поэтому строгий CSP не требует `unsafe-inline`, а Trusted Types не нарушаются.
- В `globalThis` не хранится ничего конфиденциального: любой скрипт на странице может читать ключи `Symbol.for`.

## Size

Минифицированные байты для каждой точки входа, измеренные через `pnpm size` (включая gzip/brotli). Размер отчитывается, но не блокирует релиз.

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
