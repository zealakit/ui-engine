import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

type State = {
  table: boolean;
  edit: boolean;
  select: boolean;
  editorMenu: boolean;
  gridMenu: boolean;
  locked: boolean;
};

async function openAll(page: Page): Promise<void> {
  await page.goto("/scenarios.html");
  await page.evaluate(() => {
    window.__scenario.resetLog();
    window.__scenario.openAll();
  });
  await expect.poll(() => page.evaluate(() => window.__scenario.state().select)).toBe(true);
}

function state(page: Page): Promise<State> {
  return page.evaluate(() => window.__scenario.state());
}

test("[§9.1] three Esc presses close select, cell edit, then the table", async ({ page }) => {
  await openAll(page);

  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => window.__scenario.state().select)).toBe(false);
  expect(await page.evaluate(() => window.__scenario.state().edit)).toBe(true);
  expect(await page.evaluate(() => window.__scenario.activeId())).toBe("cell-input");

  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => window.__scenario.state().edit)).toBe(false);
  expect(await page.evaluate(() => window.__scenario.state().table)).toBe(true);
  expect(await page.evaluate(() => window.__scenario.activeId())).toBe("cell");

  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => window.__scenario.state().table)).toBe(false);
  expect(await page.evaluate(() => window.__scenario.caretInEditor())).toBe(true);

  expect(await page.evaluate(() => window.__scenario.log())).toEqual([
    "select:escape-key",
    "edit:escape-key",
    "table:escape-key",
  ]);
});

test("[§9.2] a click in the middle layer closes only the top layer", async ({ page }) => {
  await openAll(page);

  const box = await page.locator("#cell").boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + box!.width - 4, box!.y + box!.height - 4);

  await expect.poll(() => page.evaluate(() => window.__scenario.state().select)).toBe(false);
  const remaining = await state(page);
  expect(remaining.edit).toBe(true);
  expect(remaining.table).toBe(true);
});

test("[§9.2] a click on empty page closes all three, top first", async ({ page }) => {
  await openAll(page);

  await page.locator("#empty").click();

  await expect.poll(async () => (await state(page)).table).toBe(false);
  const after = await state(page);
  expect(after.select).toBe(false);
  expect(after.edit).toBe(false);
  expect(after.table).toBe(false);

  expect(await page.evaluate(() => window.__scenario.log())).toEqual([
    "select:outside-press",
    "edit:outside-press",
    "table:outside-press",
  ]);
});

test("[BRD 8.2.5] a right-click in the grid opens only the grid menu", async ({ page }) => {
  await page.goto("/scenarios.html");
  await page.evaluate(() => {
    window.__gridMenuCalls = 0;
    window.__editorMenuCalls = 0;
  });

  const result = await page.evaluate(() => {
    const event = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: 10,
      clientY: 10,
    });
    document.getElementById("cell")?.dispatchEvent(event);
    return {
      prevented: event.defaultPrevented,
      gridCalls: window.__gridMenuCalls,
      editorCalls: window.__editorMenuCalls,
      state: window.__scenario.state(),
    };
  });

  expect(result.prevented).toBe(true);
  expect(result.gridCalls).toBe(1);
  expect(result.editorCalls).toBe(0);
  expect(result.state.gridMenu).toBe(true);
  expect(result.state.editorMenu).toBe(false);
});

test("[E5] right-click elsewhere closes the old menu and opens the editor menu", async ({
  page,
}) => {
  await page.goto("/scenarios.html");
  await page.evaluate(() => {
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    document.getElementById("cell")?.dispatchEvent(event);
  });
  expect(await page.evaluate(() => window.__scenario.state().gridMenu)).toBe(true);

  await page.locator("#editor-text").click({ button: "right" });

  await expect.poll(() => page.evaluate(() => window.__scenario.state().editorMenu)).toBe(true);
  expect(await page.evaluate(() => window.__scenario.state().gridMenu)).toBe(false);
});

test("[§9.3] nested modal dialogs keep scroll locked and trap focus", async ({ page }) => {
  await page.goto("/scenarios.html");

  await page.evaluate(() => window.__dialog.openA());
  expect(await page.evaluate(() => window.__scenario.state().locked)).toBe(true);

  await page.evaluate(() => window.__dialog.openB());
  expect(await page.evaluate(() => window.__scenario.state().locked)).toBe(true);

  for (let index = 0; index < 4; index += 1) {
    await page.keyboard.press("Tab");
    const insideB = await page.evaluate(
      () => document.getElementById("dialog-b")?.contains(document.activeElement) ?? false,
    );
    expect(insideB, `Tab ${index + 1} stays in dialog B`).toBe(true);
    const id = await page.evaluate(() => document.activeElement?.id ?? "");
    expect(id).not.toBe("a-btn");
    expect(id).not.toBe("open-dialog-a");
  }

  await page.evaluate(() => window.__dialog.closeB());
  expect(await page.evaluate(() => window.__scenario.state().locked)).toBe(true);

  await page.evaluate(() => window.__dialog.closeA());
  expect(await page.evaluate(() => window.__scenario.state().locked)).toBe(false);
});
