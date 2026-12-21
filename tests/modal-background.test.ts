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

test("[TEST-UE-02] dynamic sibling appended while createModalBackground is active remains interactive", () => {
  const bg = document.createElement("main");
  const modal = document.createElement("div");
  document.body.append(bg, modal);

  const release = createModalBackground(modal);
  cleanups.push(release);

  assert.equal(bg.hasAttribute("inert"), true);

  // Appended after activation (e.g. a subsequent portal): snapshot-on-push does not hide it.
  const dynamicSibling = document.createElement("div");
  document.body.append(dynamicSibling);
  assert.equal(dynamicSibling.hasAttribute("inert"), false);
  assert.equal(dynamicSibling.hasAttribute("aria-hidden"), false);

  release();
  assert.equal(bg.hasAttribute("inert"), false);
  assert.equal(dynamicSibling.hasAttribute("inert"), false);
});

test("[TEST-UE-05] cross-realm elements are marked inert and restored without instanceof HTMLElement", () => {
  const makeForeignElement = (tagName: string) => {
    const attrs = new Map<string, string>();
    return {
      nodeType: 1,
      tagName,
      style: {},
      isConnected: true,
      parentElement: null as unknown,
      ownerDocument: null as unknown,
      hasAttribute: (name: string) => attrs.has(name),
      getAttribute: (name: string) => attrs.get(name) ?? null,
      setAttribute: (name: string, value: string) => {
        attrs.set(name, value);
      },
      removeAttribute: (name: string) => {
        attrs.delete(name);
      },
    };
  };

  const foreignBg = makeForeignElement("SECTION");
  const foreignModal = makeForeignElement("DIV");
  const foreignBody = {
    ...makeForeignElement("BODY"),
    children: [foreignBg, foreignModal],
  };
  const foreignDoc = { body: foreignBody };
  foreignBg.parentElement = foreignBody;
  foreignModal.parentElement = foreignBody;
  foreignBg.ownerDocument = foreignDoc;
  foreignModal.ownerDocument = foreignDoc;

  assert.equal(foreignBg instanceof HTMLElement, false);

  const release = createModalBackground(foreignModal as unknown as HTMLElement);
  cleanups.push(release);

  assert.equal(foreignBg.hasAttribute("inert"), true);
  assert.equal(foreignBg.getAttribute("aria-hidden"), "true");
  assert.equal(foreignModal.hasAttribute("inert"), false);

  release();
  assert.equal(foreignBg.hasAttribute("inert"), false);
  assert.equal(foreignBg.hasAttribute("aria-hidden"), false);
});

test("[E48] empty or null roots do not mark document.body children inert or aria-hidden", () => {
  const bg = document.createElement("main");
  document.body.append(bg);

  const releaseNull = createModalBackground(() => null);
  const releaseEmpty = createModalBackground([]);
  cleanups.push(releaseNull, releaseEmpty);

  assert.equal(bg.hasAttribute("inert"), false);
  assert.equal(bg.hasAttribute("aria-hidden"), false);

  releaseNull();
  releaseEmpty();
  assert.equal(bg.hasAttribute("inert"), false);
  assert.equal(bg.hasAttribute("aria-hidden"), false);
});
