import { expect, test } from "@playwright/test";

test("[P4] 10,000 layers and scopes leave no retained elements", async ({ page, browserName }) => {
  test.skip(
    browserName !== "chromium",
    "[P4] heap measurement needs Chromium CDP; other browsers expose no heap API",
  );
  test.setTimeout(180_000);

  await page.goto("/memory.html");
  await page.evaluate(() => window.__memory.run(10_000));

  expect(await page.evaluate(() => window.__memory.layers())).toBe(0);
  expect(await page.evaluate(() => window.__memory.scopes())).toBe(0);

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
      "function () { return this.filter((element) => element.className === 'mem-node').length; }",
    returnByValue: true,
  });

  expect(retained.result.value).toBe(0);
});
