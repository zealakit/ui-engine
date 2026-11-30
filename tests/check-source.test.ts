import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const samples: Record<string, string> = {
  "document-write.ts": "export function bad(): void {\n  document.write('x');\n}\n",
  "srcdoc.ts": "export function bad(frame: HTMLIFrameElement): void {\n  frame.srcdoc = 'x';\n}\n",
  "css-text.ts":
    "export function bad(element: HTMLElement): void {\n  element.style.cssText = 'x';\n}\n",
  "fragment.ts":
    "export function bad(range: Range): DocumentFragment {\n  return range.createContextualFragment('<b></b>');\n}\n",
  "parser.ts":
    "export function bad(): Document {\n  return new DOMParser().parseFromString('<p></p>', 'text/html');\n}\n",
};

test("[S1] check-source rejects document.write, srcdoc, fragments, DOMParser and cssText", () => {
  const dir = mkdtempSync(join(tmpdir(), "check-source-"));
  try {
    for (const [name, source] of Object.entries(samples)) {
      writeFileSync(join(dir, name), source);
    }

    let output = "";
    try {
      execFileSync(process.execPath, ["scripts/check-source.mjs"], {
        encoding: "utf8",
        env: { ...process.env, CHECK_SOURCE_SRC: dir },
      });
    } catch (error) {
      const failure = error as { stdout?: string; stderr?: string };
      output = `${failure.stdout ?? ""}${failure.stderr ?? ""}`;
    }

    assert.match(output, /document\.write is banned/);
    assert.match(output, /srcdoc is an HTML sink/);
    assert.match(output, /cssText is banned/);
    assert.match(output, /createContextualFragment is an HTML sink/);
    assert.match(output, /DOMParser parses markup strings/);
    assert.match(output, /violation\(s\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
