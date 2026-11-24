# Manual accessibility checklist (NFR-8)

Automated browser tests cover focus, Escape ordering, and the CSP contract. Two assistive
technology checks stay manual because they need a real screen reader:

## VoiceOver (macOS Safari)

1. Load the scenarios fixture (`pnpm test:e2e` starts the server; open
   `http://127.0.0.1:4173/scenarios.html` while it runs) or a real overlay example.
2. Open the editor table, the grid cell edit, and the select (`window.__scenario.openAll()` in
   the console). Walk through the `[§9.1]` scenario:
   - VoiceOver announces the select list and its options.
   - Escape closes the select, then the cell editor, then the table; the VoiceOver cursor follows
     focus back to the input, the cell, and the editor text.
3. BRD scenario 3 (announcements while a dialog is open):
   - Open a dialog and, while it is open, trigger an announcement (`announce("Saved")`).
   - Confirm VoiceOver reads it. Known limitation from plan 06: some screen readers ignore live
     regions rendered outside an `aria-modal` dialog. Record the result either way.

## NVDA (Windows Firefox)

Repeat the same two scenarios. Check that:

- The dialog is announced as a dialog, Tab stays inside it, and Escape returns focus to its
  trigger.
- The select announces options as the active option changes.
- Announcements are read once, not twice (no `role="status"` duplication; D10).

## IME composition (E2, Safari ordering)

Automated coverage: `e2e/ime.spec.ts` drives a real composition through CDP on Chromium and
dispatches synthetic `isComposing` / `keyCode 229` keydowns on Firefox and WebKit. What those
cannot prove is the input-method ordering, so check it by hand on macOS Safari with a real IME:

1. Vietnamese Telex (`Tiếng Việt` input source) and Japanese (Hiragana). Load
   `http://127.0.0.1:4173/ime.html` while `pnpm test:e2e` runs, open the panel, and focus the
   input.
2. Start a composition and press Escape to cancel it. The layer must stay open and the typeahead
   must not move (E2).
3. Start a composition and press Enter to commit it. The layer must stay open; a later Escape
   dismisses it. This is the Safari ordering case: `compositionend` fires before the committing
   `keydown`, so a guard that only reads `isComposing` would see `false` here.
4. Repeat with the typeahead list: composing keys (`b`, `a`) must not move the active option.

Record the result next to the screen-reader checks.

## Recording

Write the result (browser + screen reader versions, pass/fail, any announcement caveat) into the
release checklist for plan 12. This file is a checklist, not a test; it does not run in CI.
