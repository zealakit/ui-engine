---
name: readme-system
description: >-
  Use when creating, editing, translating, or reviewing the README of `@zealakit/ui-engine`
  (English source plus Vietnamese and Chinese translations). Provides the single-package README
  layout, translation parity rules (headings, code blocks, table shapes), link and voice rules,
  and a pre-flight checklist. Ported from the Zealakit Overlay readme-system skill.
---

# README system (single package, 3 languages)

`@zealakit/ui-engine` is one published package, so there is one README per language and no hub.
The README must read well on GitHub and npm. English is the source; the translations mirror it.
The full API lives in the generated reference (`docs/api/`) and the specs; the README is an
overview with runnable examples.

Read `scripts/check-readmes.mjs` before changing structure. It is the source of truth; update it
when this file changes.

## 0. Profile

| Key | Value | Used by |
| --- | --- | --- |
| Project name | `@zealakit/ui-engine` | H1 (exact package name) |
| Org / repo | `zealakit/ui-engine` | Absolute links |
| Absolute base | `https://github.com/zealakit/ui-engine/blob/main` | Every cross-link |
| Cover image | none (omit the cover line) | README |
| License line | `MIT` (as in the current README) | Last section |
| Languages | `en-US`, `vi-VN`, `zh-CN`, `ru-RU`, `es-ES`, `ja-JP`, `lo-LA`, `fr-FR`, `de-DE` | Switcher, parity |
| Units | `README.md` (root short overview), `docs/overview/overview.<locale>.md`, `docs/guide/guide.<locale>.md` | Checker |
| Layout | custom (section 3) | Section order |
| Internal agent files | `.agents/**` | Never linked from the README |
| Checker | `pnpm readme:check` (part of `pnpm check`): structure, links, switcher, heading/code-block/table-shape parity, table values, status-line version | Pre-flight |

Language switcher labels: `English`, `Tiếng Việt`, `中文`.

Canonical `> **Note**` (same meaning in every language; prose translated, names untouched):

> **Note**
> `@zealakit/ui-engine` is a framework-agnostic kernel and set of utilities for building overlays, menus, and other layered UI. It is not a component library: it ships no components, no CSS, and no framework adapters. Install it once per page; Zealakit packages use it as a peer dependency.

## 1. File structure

- `README.md` lives at root as a regular file (short overview linking to `docs/overview/`, `docs/guide/guide.*.md`, and `docs/specs/`).
- Full overviews live in `docs/overview/overview.<locale>.md`, integration guides in `docs/guide/guide.<locale>.md`, and technical specs in `docs/specs/<spec>/<spec>.<locale>.md` across all 9 locales (`en-US`, `vi-VN`, `zh-CN`, `ru-RU`, `es-ES`, `ja-JP`, `lo-LA`, `fr-FR`, `de-DE`).
- Headings stay in English in every translation so anchors match. Prose, table cells, and code
  comments follow the target language.
- Translations match the source exactly for heading text and order, code block contents, and
  table shape (column count and order). Only prose differs.
- Do not translate: package names, exports, option names, CSS/ARIA attributes, spec codes
  (`E1`, `P4`, `§3.2`), file paths, command names.
- Generated API docs under `docs/api/` and `CHANGELOG.md` stay English only.

## 2. Mandatory order

1. `# @zealakit/ui-engine`
2. Language switcher linking all 9 locales (`en-US`, `vi-VN`, `zh-CN`, `ru-RU`, `es-ES`, `ja-JP`, `lo-LA`, `fr-FR`, `de-DE`).
3. One tagline paragraph (what it is, who it is for) and one sentence on what it does not do.
4. Status line: version, "not yet on npm" while the package is `private`.
5. Canonical `> **Note**`.
6. `## API reference`
7. `## Install`
8. `## One engine per page`
9. `## Trust model`
10. `## API overview` with one `###` per area: Layer stack, Focus scope, Scroll lock, Ids,
    Announcements, Pointer utilities, Keyboard utilities, Positioning.
11. `## Server rendering`
12. `## Browser support`
13. `## Security`
14. `## Size`
15. `## License`

If the English README adds, removes, or reorders a section, change this list, the translations,
and the checker in the same commit.

## 3. Tables, code, links

- Options tables use `| Option | Type | Default | Description |`; types in backticks, unions
  escaped as `\|`, no default is `—`, required is `**required**`. One table per function.
- Defaults must match the code. Verify against `src/`, never from memory.
- Use the correct fence (`ts`, `bash`, `json`, `html`). Examples are minimal and runnable and use
  the real package name and subpaths (`@zealakit/ui-engine/position`).
- Code blocks are identical across translations. Comments inside code stay English.
- Every cross-link and image is an absolute URL (`<base>/...`) because the README renders on npm.
  Add `?raw=true` to image URLs. Never link local paths, `docs/` relative paths, `.agents/`, or
  branches. Anchors inside the same file (`#section`) are allowed.
- No badges, no screenshots gallery, no changelog, no roadmap, no `TODO`.

## 4. Voice

Second person, present tense, declarative, short sentences, no marketing, no emoji. Paragraphs are
at most three sentences, then code or a table. State the reason right after the behavior.

Vietnamese: natural technical Vietnamese, keep English terms that developers use unchanged (focus
trap, layer, scroll lock, live region, tree-shaking, peer dependency, tarball).
Chinese: Simplified Chinese (zh-CN), same rule for technical terms, half-width punctuation inside
code and half-width spaces around Latin words.

## 5. Translation workflow

1. Finish and review the English README first. Run `pnpm check`.
2. Translate section by section, keeping the heading lines byte-identical.
3. Copy code blocks verbatim; do not retranslate comments.
4. Keep table rows in the same order and the same number of columns.
5. Run `pnpm readme:check`, then proofread: every number, default, version, and link equals the
   English README.
6. A change to the English README is not done until both translations are updated.

## 6. Pre-flight checklist

- [ ] H1 is `# @zealakit/ui-engine` in all three files.
- [ ] Switcher lists all three languages with absolute links.
- [ ] Every heading, table shape, and code block matches the English README.
- [ ] No relative links, no `TODO`, no `.agents/` links.
- [ ] Defaults, sizes, browser list, and status line match the code, `package.json`, and
      `pnpm size` output.
- [ ] Every fixed table cell (numbers, defaults, inline code) and the inline code in the status
      line (the version) equal the English README — `pnpm readme:check` enforces both.
- [ ] `pnpm readme:check` and `pnpm check` pass.
