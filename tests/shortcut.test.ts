import assert from "node:assert/strict";
import { test } from "node:test";
import { matchShortcut, parseShortcut } from "../dist/keyboard/index.js";

test("[E46] parseShortcut normalizes Mod, modifiers, and key tokens", () => {
  assert.deepEqual(parseShortcut("Mod-Shift-z"), {
    mod: true,
    ctrl: false,
    meta: false,
    alt: false,
    shift: true,
    key: "z",
  });
  assert.deepEqual(parseShortcut("Alt+F10"), {
    mod: false,
    ctrl: false,
    meta: false,
    alt: true,
    shift: false,
    key: "f10",
  });
  assert.deepEqual(parseShortcut("F8"), {
    mod: false,
    ctrl: false,
    meta: false,
    alt: false,
    shift: false,
    key: "f8",
  });
});

test("[E46] matchShortcut resolves Mod per platform, uses code fallback, and blocks AltGr/Dead/IME", () => {
  const macCmdB = new KeyboardEvent("keydown", { key: "b", metaKey: true });
  assert.equal(matchShortcut(macCmdB, "Mod-b", { platform: "mac" }), true);
  assert.equal(matchShortcut(macCmdB, "Mod-b", { platform: "other" }), false);

  const winCtrlB = new KeyboardEvent("keydown", { key: "b", ctrlKey: true });
  assert.equal(matchShortcut(winCtrlB, "Mod-b", { platform: "other" }), true);
  assert.equal(matchShortcut(winCtrlB, "Mod-b", { platform: "mac" }), false);

  // Non-Latin layout fallback via event.code for Digit1
  const nonLatin = new KeyboardEvent("keydown", {
    key: "ă",
    code: "Digit1",
    ctrlKey: true,
    altKey: true,
  });
  assert.equal(matchShortcut(nonLatin, "Mod-Alt-1", { platform: "other" }), true);

  // Windows/Linux AltGr (ctrlKey && altKey) must NOT match plain character bindings
  const altGrAt = new KeyboardEvent("keydown", {
    key: "@",
    code: "Digit2",
    ctrlKey: true,
    altKey: true,
  });
  assert.equal(matchShortcut(altGrAt, "@", { platform: "other" }), false);

  // Dead key
  const dead = new KeyboardEvent("keydown", { key: "Dead", ctrlKey: true });
  assert.equal(matchShortcut(dead, "Mod-a", { platform: "other" }), false);

  // IME composing
  const ime = new KeyboardEvent("keydown", {
    key: "b",
    ctrlKey: true,
    isComposing: true,
  });
  assert.equal(matchShortcut(ime, "Mod-b", { platform: "other" }), false);
});
