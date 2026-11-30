import { expect, test } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { fileURLToPath } from "node:url";

const fixtureUrl = pathToFileURL(
  fileURLToPath(new URL("./fixtures/position-parity.html", import.meta.url)),
).href;

const PLACEMENTS = [
  "top",
  "top-start",
  "top-end",
  "bottom",
  "bottom-start",
  "bottom-end",
  "left",
  "left-start",
  "left-end",
  "right",
  "right-start",
  "right-end",
] as const;

const pagePositions = [
  { x: 420, y: 300 },
  { x: 6, y: 250 },
  { x: 900, y: 250 },
  { x: 450, y: 620 },
];
const boxPositions = [
  { x: 150, y: 150 },
  { x: 5, y: 5 },
  { x: 400, y: 400 },
  { x: 250, y: 500 },
];
const sizes = [
  { width: 80, height: 40 },
  { width: 320, height: 240 },
];
const offsets = [0, 12];
const profiles = [
  { flip: true, shift: true },
  { flip: false, shift: false },
];
const strategies = ["absolute", "fixed"] as const;
const rtlValues = [false, true];
const scrollValues = [0, 350];

type Case = {
  container: boolean;
  placement: string;
  x: number;
  y: number;
  width: number;
  height: number;
  offset: number;
  flip: boolean;
  shift: boolean;
  strategy: "absolute" | "fixed";
  rtl: boolean;
  scrollY: number;
};

const cases: Case[] = [];

for (const placement of PLACEMENTS) {
  for (const position of pagePositions) {
    for (const size of sizes) {
      for (const offset of offsets) {
        for (const profile of profiles) {
          for (const strategy of strategies) {
            for (const rtl of rtlValues) {
              for (const scrollY of scrollValues) {
                cases.push({
                  container: false,
                  placement,
                  ...position,
                  ...size,
                  offset,
                  ...profile,
                  strategy,
                  rtl,
                  scrollY,
                });
              }
            }
          }
        }
      }
    }
  }
}

for (const placement of PLACEMENTS) {
  for (const position of boxPositions) {
    for (const size of sizes) {
      for (const profile of profiles) {
        cases.push({
          container: true,
          placement,
          ...position,
          ...size,
          offset: 0,
          ...profile,
          strategy: "absolute",
          rtl: false,
          scrollY: 120,
        });
      }
    }
  }
}

test("matches @floating-ui/dom across the generated matrix", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(fixtureUrl);
  await page.waitForFunction(() => Boolean((window as unknown as { parity?: unknown }).parity));

  const mismatches = await page.evaluate(async (allCases) => {
    const stage = document.querySelector("#stage");
    const scroller = document.querySelector("#scroller");
    const boxInner = document.querySelector("#box-inner");
    if (!stage || !scroller || !boxInner) {
      throw new Error("fixture is missing containers");
    }

    const parity = (
      window as unknown as {
        parity: {
          compare(
            reference: Element,
            floating: HTMLElement,
            options: Record<string, unknown>,
          ): Promise<{
            engine: { x: number; y: number; placement: string };
            oracle: { x: number; y: number; placement: string };
          }>;
        };
      }
    ).parity;

    function makePair(parent: Element, page: boolean) {
      const reference = document.createElement("div");
      reference.style.cssText = "position:absolute;width:60px;height:30px;background:#ccc";
      const floating = document.createElement("div");
      floating.style.cssText = "position:absolute;background:#9cf";
      parent.append(reference, floating);

      return {
        reference,
        floating,
        place(testCase: {
          x: number;
          y: number;
          width: number;
          height: number;
          rtl: boolean;
          scrollY: number;
          strategy: "absolute" | "fixed";
        }) {
          floating.style.position = testCase.strategy === "fixed" ? "fixed" : "absolute";
          if (page) {
            window.scrollTo(0, testCase.scrollY);
          } else {
            scroller.scrollTop = testCase.scrollY;
          }
          reference.style.left = `${testCase.x}px`;
          reference.style.top = `${testCase.y}px`;
          floating.style.width = `${testCase.width}px`;
          floating.style.height = `${testCase.height}px`;
          floating.dir = testCase.rtl ? "rtl" : "ltr";
        },
      };
    }

    const pagePair = makePair(stage, true);
    const boxPair = makePair(boxInner, false);
    const failures: string[] = [];

    for (const testCase of allCases) {
      const pair = testCase.container ? boxPair : pagePair;
      pair.place(testCase);

      const options: Record<string, unknown> = {
        placement: testCase.placement,
        strategy: testCase.strategy,
        offset: testCase.offset === 0 ? 0 : { mainAxis: testCase.offset },
        flip: testCase.flip,
        shift: testCase.shift,
        padding: 0,
      };

      const { engine, oracle } = await parity.compare(pair.reference, pair.floating, options);
      const dx = Math.abs(engine.x - oracle.x);
      const dy = Math.abs(engine.y - oracle.y);
      const placementMatches = engine.placement === oracle.placement;

      if (!placementMatches || dx > 0.5 || dy > 0.5) {
        failures.push(
          JSON.stringify({
            ...testCase,
            engine: { x: engine.x, y: engine.y, placement: engine.placement },
            oracle: { x: oracle.x, y: oracle.y, placement: oracle.placement },
            dx,
            dy,
          }),
        );
        if (failures.length >= 20) {
          break;
        }
      }
    }

    return failures;
  }, cases);

  expect(mismatches, mismatches.join("\n")).toEqual([]);
});

test("autoUpdate converges with @floating-ui/dom after scrolling", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(fixtureUrl);
  await page.waitForFunction(() => Boolean((window as unknown as { parity?: unknown }).parity));

  const rows = await page.evaluate(async () => {
    const scroller = document.querySelector("#scroller");
    const inner = document.querySelector("#box-inner");
    if (!scroller || !inner) {
      throw new Error("fixture is missing the scroller");
    }

    const reference = document.createElement("div");
    reference.style.cssText =
      "position:absolute;left:120px;top:140px;width:60px;height:30px;background:#ccc";
    const floating = document.createElement("div");
    floating.style.cssText = "position:absolute;width:100px;height:50px;background:#9cf";
    inner.append(reference, floating);

    const parity = (
      window as unknown as {
        parity: {
          watch(
            reference: Element,
            floating: HTMLElement,
            options: Record<string, unknown>,
            onEngine: (result: { x: number; y: number; placement: string }) => void,
            onOracle: (result: { x: number; y: number; placement: string }) => void,
          ): () => void;
        };
      }
    ).parity;

    const results: Array<{
      placement: string;
      engine: { x: number; y: number; placement: string } | null;
      oracle: { x: number; y: number; placement: string } | null;
    }> = [];

    for (const placement of ["bottom-start", "top", "right"]) {
      let engine: { x: number; y: number; placement: string } | null = null;
      let oracle: { x: number; y: number; placement: string } | null = null;

      const stop = parity.watch(
        reference,
        floating,
        { placement, strategy: "absolute", offset: 4, flip: true, shift: true, padding: 0 },
        (result) => {
          engine = result;
        },
        (result) => {
          oracle = result;
        },
      );

      scroller.scrollTop = 0;
      await new Promise((resolve) => requestAnimationFrame(resolve));
      scroller.scrollTop = 60;
      await new Promise((resolve) => setTimeout(resolve, 150));

      results.push({ placement, engine, oracle });
      stop();
    }

    return results;
  });

  for (const row of rows) {
    expect(row.engine, `${row.placement}: engine result`).not.toBeNull();
    expect(row.oracle, `${row.placement}: oracle result`).not.toBeNull();
    expect(row.engine?.placement, `${row.placement}: placement`).toEqual(row.oracle?.placement);
    expect(Math.abs((row.engine?.x ?? 0) - (row.oracle?.x ?? 0))).toBeLessThanOrEqual(0.5);
    expect(Math.abs((row.engine?.y ?? 0) - (row.oracle?.y ?? 0))).toBeLessThanOrEqual(0.5);
  }
});
