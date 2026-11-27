import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createModalBackground } from "../dist/index.js";

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
  document.body.innerHTML = "";
});

test("[E48] marks non-exempt body siblings inert + aria-hidden and restores exact prior values idempotently", () => {
  const bg = document.createElement("main");
  bg.setAttribute("aria-hidden", "false");
  const modal = document.createElement("div");
  const announcer = document.createElement("div");
  announcer.setAttribute("data-zealakit-announcer", "");
  const live = document.createElement("div");
  live.setAttribute("aria-live", "polite");
  const status = document.createElement("div");
  status.setAttribute("role", "status");
  const script = document.createElement("script");
  document.body.append(bg, modal, announcer, live, status, script);

  const release = createModalBackground(modal);
  cleanups.push(release);

  assert.equal(bg.hasAttribute("inert"), true);
  assert.equal(bg.getAttribute("aria-hidden"), "true");
  assert.equal(modal.hasAttribute("inert"), false);
  assert.equal(announcer.hasAttribute("inert"), false);
  assert.equal(live.hasAttribute("inert"), false);
  assert.equal(status.hasAttribute("inert"), false);
  assert.equal(script.hasAttribute("inert"), false);

  release();
  release(); // idempotent
  assert.equal(bg.hasAttribute("inert"), false);
  assert.equal(bg.getAttribute("aria-hidden"), "false");
});

test("[E17] nested modals stack boundaries and support exempt elements", () => {
  const bg = document.createElement("main");
  const exemptEl = document.createElement("aside");
  const modalA = document.createElement("div");
  const modalB = document.createElement("div");
  document.body.append(bg, exemptEl, modalA, modalB);

  const releaseA = createModalBackground(modalA, { exempt: [exemptEl] });
  cleanups.push(releaseA);

  assert.equal(bg.hasAttribute("inert"), true);
  assert.equal(exemptEl.hasAttribute("inert"), false);
  assert.equal(modalA.hasAttribute("inert"), false);

  const releaseB = createModalBackground(modalB);
  cleanups.push(releaseB);

  assert.equal(bg.hasAttribute("inert"), true);
  assert.equal(exemptEl.hasAttribute("inert"), true);
  assert.equal(modalA.hasAttribute("inert"), true);
  assert.equal(modalB.hasAttribute("inert"), false);

  releaseB();
  assert.equal(bg.hasAttribute("inert"), true);
  assert.equal(exemptEl.hasAttribute("inert"), false);
  assert.equal(modalA.hasAttribute("inert"), false);
  assert.equal(modalB.hasAttribute("inert"), true);

  releaseA();
  assert.equal(document.querySelectorAll("[inert]").length, 0);
});
