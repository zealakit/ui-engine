#!/usr/bin/env node
// Verifies the README system described in .agents/skills/readme-system/SKILL.md.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const base = "https://github.com/zealakit/ui-engine/blob/main";
const files = ["README.md", "README_VI.md", "README_CN.md"];
const { name } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

const errors = [];
const fail = (message) => errors.push(message);

const strip = (text) => text.replace(/```[\s\S]*?```/g, (block) => block.replace(/[^\n]/g, ""));

const headings = (text) =>
  [...text.matchAll(/^(#{1,6}) (.+)$/gm)].map((match) => `${match[1]} ${match[2]}`);

const codeBlocks = (text) => [...text.matchAll(/```(\w*)\n([\s\S]*?)```/g)].map((m) => m[0]);

const tableShapes = (text) =>
  strip(text)
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .map((line) => (line.match(/(?<!\\)\|/g) ?? []).length);

const texts = {};
for (const file of files) {
  const path = join(root, file);
  if (!existsSync(path)) {
    fail(`${file} is missing`);
    continue;
  }
  texts[file] = readFileSync(path, "utf8");
}

const english = texts["README.md"];

if (english) {
  if (!english.startsWith(`# ${name}\n`)) {
    fail(`README.md: H1 must be "# ${name}"`);
  }

  for (const file of files) {
    const text = texts[file];
    if (!text) continue;
    const prose = strip(text);

    if (!text.startsWith(`# ${name}\n`)) {
      fail(`${file}: H1 must be "# ${name}"`);
    }
    if (/\]\((?!https?:\/\/|#|mailto:)/.test(prose)) {
      fail(`${file}: relative link found`);
    }
    if (/!\[[^\]]*\]\((?!https?:\/\/)/.test(prose)) {
      fail(`${file}: image must use an absolute URL`);
    }
    if (
      /\]\(https:\/\/github\.com\/zealakit\/ui-engine\/blob\/main[^)]*\.(png|jpe?g|gif|svg)(?!\?raw=true)/.test(
        prose,
      )
    ) {
      fail(`${file}: image URL must end with ?raw=true`);
    }
    if (!prose.includes("> **Note**")) fail(`${file}: missing > **Note**`);
    if (/\bTODO\b/.test(prose)) fail(`${file}: contains TODO`);
    for (const language of files) {
      if (!text.includes(`](${base}/${language})`)) {
        fail(`${file}: language switcher misses ${language}`);
      }
    }

    if (file === "README.md") continue;
    const same = (label, left, right) => {
      if (JSON.stringify(left) !== JSON.stringify(right)) {
        fail(`${file}: ${label} differ from README.md`);
      }
    };
    same("headings", headings(strip(english)), headings(prose));
    same("code blocks", codeBlocks(english), codeBlocks(text));
    same("table shapes", tableShapes(english), tableShapes(prose));
  }
}

if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`README check passed (${files.length} files).`);
