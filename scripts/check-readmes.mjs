#!/usr/bin/env node
// Verifies the README & localized docs system described in .agents/skills/readme-system/SKILL.md.
import { existsSync, lstatSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const base = "https://github.com/zealakit/ui-engine/blob/main";
const locales = ["en-US", "vi-VN", "zh-CN", "ru-RU", "es-ES", "ja-JP", "lo-LA", "fr-FR", "de-DE"];
const overviewFiles = locales.map((locale) => `docs/overview/overview.${locale}.md`);
const guideFiles = locales.map((locale) => `docs/guide/guide.${locale}.md`);
const { name, version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

const errors = [];
const fail = (message) => errors.push(message);

const strip = (text) => text.replace(/```[\s\S]*?```/g, (block) => block.replace(/[^\n]/g, ""));

const headings = (text) =>
  [...text.matchAll(/^(#{1,6}) (.+)$/gm)].map((match) => `${match[1]} ${match[2]}`);

const codeBlocks = (text) => [...text.matchAll(/```[^\r\n]*\r?\n([\s\S]*?)```/g)].map((m) => m[0]);

const tableShapes = (text) =>
  strip(text)
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .map((line) => (line.match(/(?<!\\)\|/g) ?? []).length);

const STATUS_LINE = /^(Status:|Trạng thái:|状态：|Статус:|Estado:|ステータス:|ສະຖານະ:|Statut\s*:)/;
/** A cell is "fixed" when it holds only inline code, numbers, punctuation and spaces. */
const FIXED_CELL = /^[\s\p{N}\p{P}]*$/u;
const codeSpans = (text) => [...text.matchAll(/`([^`]*)`/g)].map((match) => match[1]);

/** Rows and cells outside code fences, each cell reduced to what must match across languages. */
const tableCells = (text) =>
  strip(text)
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .map((line) => {
      const cells = line
        .split(/(?<!\\)\|/)
        .slice(1, -1)
        .map((cell) => cell.trim());
      return cells.map((cell) => {
        const spans = codeSpans(cell);
        const rest = cell.replace(/`[^`]*`/g, "");
        return FIXED_CELL.test(rest) ? { fixed: cell } : { spans };
      });
    });

/** Inline code in the status paragraph, so the version cannot drift between languages. */
const statusCodeSpans = (text) => {
  const lines = strip(text).split("\n");
  const start = lines.findIndex((line) => STATUS_LINE.test(line));
  if (start === -1) {
    return null;
  }
  const paragraph = [];
  for (let index = start; index < lines.length; index += 1) {
    const line = lines[index];
    if (line === undefined || (index > start && line.trim() === "")) break;
    paragraph.push(line);
  }
  return codeSpans(paragraph.join("\n"));
};

function checkCommon(file, text, { requireNote = false } = {}) {
  const prose = strip(text);
  if (!text.startsWith(`# ${name}`)) {
    fail(`${file}: H1 must start with "# ${name}"`);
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
  if (requireNote && !prose.includes("> **Note**")) {
    fail(`${file}: missing > **Note**`);
  }
  if (/\bTODO\b/.test(prose)) {
    fail(`${file}: contains TODO`);
  }
}

function checkTranslatedGroup(groupName, files, sourceFile, { checkStatus = false } = {}) {
  const texts = {};
  for (const file of files) {
    const path = join(root, file);
    if (!existsSync(path)) {
      fail(`${file} is missing`);
      continue;
    }
    texts[file] = readFileSync(path, "utf8");
  }

  const source = texts[sourceFile];
  if (!source) return;

  for (const file of files) {
    const text = texts[file];
    if (!text) continue;
    const prose = strip(text);
    checkCommon(file, text, { requireNote: checkStatus });

    for (const target of files) {
      if (!text.includes(`](${base}/${target})`)) {
        fail(`${file}: language switcher misses ${target}`);
      }
    }

    if (file === sourceFile) continue;

    const same = (label, left, right) => {
      if (JSON.stringify(left) !== JSON.stringify(right)) {
        fail(`${file}: ${label} differ from ${sourceFile}`);
      }
    };
    same("headings", headings(strip(source)), headings(prose));
    same("code blocks", codeBlocks(source), codeBlocks(text));
    same("table shapes", tableShapes(source), tableShapes(prose));

    const sourceRows = tableCells(source);
    const rows = tableCells(text);
    for (const [index, sourceRow] of sourceRows.entries()) {
      const row = rows[index];
      if (!row) continue;
      for (const [cellIndex, sourceCell] of sourceRow.entries()) {
        const cell = row[cellIndex];
        if (!cell) continue;
        if (JSON.stringify(sourceCell) !== JSON.stringify(cell)) {
          fail(`${file}: table row ${index + 1} cell ${cellIndex + 1} differs from ${sourceFile}`);
        }
      }
    }

    if (checkStatus) {
      const sourceStatus = statusCodeSpans(source);
      const status = statusCodeSpans(text);
      if (sourceStatus === null) {
        fail(`${sourceFile}: missing status line`);
      } else if (status === null) {
        fail(`${file}: missing status line`);
      } else if (JSON.stringify(sourceStatus) !== JSON.stringify(status)) {
        fail(`${file}: status line inline code differs from ${sourceFile}`);
      }
    }
  }
}

function checkSingleLineSwitcher(file, text, targets) {
  const line = text
    .split("\n")
    .find((candidate) => targets.every((target) => candidate.includes(`](${base}/${target})`)));
  if (!line) {
    fail(`${file}: language links must be on a single line`);
    return;
  }
  const expectedSeparatorCount = targets.length - 1;
  const actualSeparatorCount = (line.match(/ · /g) ?? []).length;
  if (actualSeparatorCount < expectedSeparatorCount) {
    fail(`${file}: language links on switcher line must be separated by " · "`);
  }
}

function lstatSafe(filePath) {
  try {
    return lstatSync(filePath);
  } catch {
    return null;
  }
}

// 1. Root README.md regular file (no docs/README.md)
if (lstatSafe(join(root, "docs/README.md")) !== null) {
  fail("docs/README.md must not exist (keep README.md at root only)");
}
const rootReadme = join(root, "README.md");
const rootStat = lstatSafe(rootReadme);
if (rootStat === null) {
  fail("README.md is missing");
} else if (rootStat.isSymbolicLink() || !rootStat.isFile()) {
  fail("README.md must be a regular file at root (not a symlink)");
} else {
  const readmeText = readFileSync(rootReadme, "utf8");
  checkCommon("README.md", readmeText, { requireNote: true });
  const rootStatus = statusCodeSpans(readmeText);
  if (rootStatus === null || !rootStatus.some((span) => span.includes(version))) {
    fail(`README.md: status line must mention package version "${version}"`);
  }
  for (const file of [...overviewFiles, "docs/guide/guide.en-US.md", "docs/specs/README.md"]) {
    if (!readmeText.includes(`](${base}/${file})`)) {
      fail(`README.md: missing link to ${file}`);
    }
  }
  checkSingleLineSwitcher("README.md", readmeText, overviewFiles);
}

// 2. Overview & Guide 9-locale parity
checkTranslatedGroup("overview", overviewFiles, "docs/overview/overview.en-US.md", {
  checkStatus: true,
});
checkTranslatedGroup("guide", guideFiles, "docs/guide/guide.en-US.md", { checkStatus: false });

// 3. Specs 9-locale presence & index parity
const specNames = ["brd", "decisions", "protocol-v1", "ui-engine-spec"];
const specReadmePath = join(root, "docs/specs/README.md");
if (!existsSync(specReadmePath)) {
  fail("docs/specs/README.md is missing");
} else {
  const specReadme = readFileSync(specReadmePath, "utf8");
  for (const spec of specNames) {
    for (const locale of locales) {
      const rel = `docs/specs/${spec}/${spec}.${locale}.md`;
      const abs = join(root, rel);
      if (!existsSync(abs) || readFileSync(abs, "utf8").trim().length === 0) {
        fail(`${rel}: missing or empty`);
      }
      if (!specReadme.includes(`(${spec}/${spec}.${locale}.md)`)) {
        fail(`docs/specs/README.md: missing link to ${spec}/${spec}.${locale}.md`);
      }
    }
  }
}

if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(
  `README & docs check passed (${overviewFiles.length} overviews, ${guideFiles.length} guides, ${specNames.length * locales.length} specs, root README.md).`,
);
