import { expect, test } from "@playwright/test";

declare global {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- augmenting Window needs an interface
  interface Window {
    __drag: {
      state(): {
        log: string[];
        clickCount: number;
        lastDelta: { x: number; y: number };
        dialogClosed: boolean;
        scrollTop: number;
        scrollLeft: number;
      };
      reset(): void;
      destroyAll(): void;
    };
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto("/drag.html");
  await page.waitForFunction(() => window.__drag !== undefined);
});

test("[E41] pointer drag suppresses trailing click and scales transform deltas", async ({
  page,
}) => {
  const box = await page.locator("#drag-box").boundingBox();
  expect(box).not.toBeNull();

  await page.mouse.move(box!.x + box!.width - 10, box!.y + box!.height - 10);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width + 40, box!.y + box!.height + 20, { steps: 4 });
  await page.mouse.up();

  const state = await page.evaluate(() => window.__drag.state());
  expect(state.log).toEqual(["outer:start", "outer:end"]);
  expect(state.clickCount).toBe(0);

  const scaled = await page.locator("#scaled-box").boundingBox();
  expect(scaled).not.toBeNull();
  await page.mouse.move(scaled!.x + 20, scaled!.y + 20);
  await page.mouse.down();
  await page.mouse.move(scaled!.x + 40, scaled!.y + 20, { steps: 3 });
  await page.mouse.up();

  const afterScaled = await page.evaluate(() => window.__drag.state());
  expect(afterScaled.lastDelta.x).toBeGreaterThan(35);
});

test("[E25] [§4] nested handle wins and Escape cancels drag without closing layer below", async ({
  page,
}) => {
  const inner = await page.locator("#inner-handle").boundingBox();
  expect(inner).not.toBeNull();

  await page.mouse.move(inner!.x + 10, inner!.y + 10);
  await page.mouse.down();
  await page.mouse.move(inner!.x + 30, inner!.y + 10, { steps: 3 });
  await page.mouse.up();

  let state = await page.evaluate(() => window.__drag.state());
  expect(state.log).toEqual(["inner:start", "inner:end"]);

  await page.evaluate(() => window.__drag.reset());
  const box = await page.locator("#drag-box").boundingBox();
  await page.mouse.move(box!.x + box!.width - 10, box!.y + box!.height - 10);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width + 20, box!.y + box!.height + 10, { steps: 3 });
  await page.keyboard.press("Escape");
  await page.mouse.up();

  state = await page.evaluate(() => window.__drag.state());
  expect(state.log).toEqual(["outer:start", "outer:cancel:escape"]);
  expect(state.dialogClosed).toBe(false);
});

test("[NP10] 2s drag under 6x CPU throttle produces no long animation frame over 50ms", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "CPU throttling and LoAF are Chromium-only");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  await page.evaluate(() => {
    (window as unknown as { __longFrames: number[] }).__longFrames = [];
    if (PerformanceObserver.supportedEntryTypes?.includes("long-animation-frame")) {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration > 50) {
            (window as unknown as { __longFrames: number[] }).__longFrames.push(entry.duration);
          }
        }
      }).observe({ type: "long-animation-frame", buffered: false });
    }
  });

  const box = await page.locator("#drag-box").boundingBox();
  await page.mouse.move(box!.x + box!.width - 10, box!.y + box!.height - 10);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) {
    await page.mouse.move(box!.x + box!.width + i * 4, box!.y + box!.height + i * 2);
    await page.waitForTimeout(30);
  }
  await page.mouse.up();

  const longFrames = await page.evaluate(
    () => (window as unknown as { __longFrames: number[] }).__longFrames,
  );
  expect(longFrames).toEqual([]);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
});
