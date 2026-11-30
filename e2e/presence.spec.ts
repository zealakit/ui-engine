import { expect, test, type Page } from "@playwright/test";

type ExitOptions = { animate?: boolean; timeout?: number; removeAfter?: number };

declare global {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- augmenting Window needs an interface
  interface Window {
    __presence: {
      timeExit(id: string, options?: ExitOptions): Promise<number>;
      cancelled(id: string): Promise<{ afterCancel: number; afterRestart: number }>;
      cycles(count: number): Promise<number>;
    };
  }
}

const timeExit = (page: Page, id: string, options: ExitOptions = {}) =>
  page.evaluate(([target, init]) => window.__presence.timeExit(target, init), [
    id,
    options,
  ] as const);

test.beforeEach(async ({ page }) => {
  await page.goto("/presence.html");
  await page.waitForFunction(() => window.__presence !== undefined);
});

test("[E32] with no animation the wait ends without the safety timeout", async ({ page }) => {
  expect(await timeExit(page, "plain", { animate: false, timeout: 5000 })).toBeLessThan(200);
});

test("[E32] a finite CSS animation is waited for", async ({ page }) => {
  const elapsed = await timeExit(page, "finite", { timeout: 5000 });
  expect(elapsed).toBeGreaterThan(200);
  expect(elapsed).toBeLessThan(2000);
});

test("[E33] an infinite animation ends only at the safety timeout", async ({ page }) => {
  const elapsed = await timeExit(page, "infinite", { timeout: 400 });
  expect(elapsed).toBeGreaterThan(350);
  expect(elapsed).toBeLessThan(2000);
});

test("[E34] a cancelled exit reports nothing, and the next one starts again", async ({ page }) => {
  const result = await page.evaluate(() => window.__presence.cancelled("finite"));
  expect(result).toEqual({ afterCancel: 0, afterRestart: 1 });
});

test("[E35] removing the element mid-wait still resolves", async ({ page }) => {
  const elapsed = await timeExit(page, "finite", { timeout: 1000, removeAfter: 50 });
  expect(elapsed).toBeLessThan(2000);
});

test("[E36] under reduced motion only what actually runs is waited for", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await timeExit(page, "finite", { timeout: 5000 })).toBeLessThan(200);
});

test("[S2] presence runs under the strict CSP with no violation", async ({ page }) => {
  await timeExit(page, "finite");
  expect(
    await page.evaluate(() => (window as unknown as { __violations: unknown[] }).__violations),
  ).toEqual([]);
});

test("[P4] 1,000 exit cycles retain no elements", async ({ page, browserName }) => {
  test.skip(
    browserName !== "chromium",
    "[P4] heap measurement needs Chromium CDP; other browsers expose no heap API",
  );
  test.setTimeout(180_000);

  expect(await page.evaluate(() => window.__presence.cycles(1000))).toBe(1000);

  const client = await page.context().newCDPSession(page);
  await client.send("Runtime.enable");
  await client.send("HeapProfiler.enable");
  await client.send("HeapProfiler.collectGarbage");

  const prototype = await client.send("Runtime.evaluate", {
    expression: "HTMLDivElement.prototype",
  });
  const objects = await client.send("Runtime.queryObjects", {
    prototypeObjectId: prototype.result.objectId,
  });
  const retained = await client.send("Runtime.callFunctionOn", {
    objectId: objects.objects.objectId,
    functionDeclaration:
      "function () { return this.filter((element) => element.classList.contains('presence-node')).length; }",
    returnByValue: true,
  });

  expect(retained.result.value).toBe(0);
});
