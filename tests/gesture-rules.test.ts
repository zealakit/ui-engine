import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { claimGesture } from "../dist/internal/gestures.js";
import { stateKey } from "../dist/internal/global-state.js";
import { resetGlobalState } from "./support/reset.ts";
import {
  GESTURE_HANDLE_ATTRIBUTE,
  createReferenceSession,
  hasForeignHandle,
  markHandle,
} from "./fixtures/reference-drag-session.ts";

const store = globalThis as unknown as Record<symbol, unknown>;

beforeEach(() => {
  resetGlobalState();
  delete store[stateKey("gestures")];
  document.body.replaceChildren();
});

function pointer(
  type: string,
  target: HTMLElement,
  point: { x: number; y: number },
  extra: Record<string, unknown> = {},
): void {
  target.dispatchEvent(
    new window.PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      composed: true,
      button: 0,
      pointerId: 1,
      clientX: point.x,
      clientY: point.y,
      ...extra,
    }),
  );
}

function makeElement(): HTMLElement {
  const element = document.createElement("div");
  document.body.append(element);
  return element;
}

test("[E23] a session claims first and captures after", () => {
  const element = makeElement();
  const session = createReferenceSession({ element, owner: "test" });

  pointer("pointerdown", element, { x: 0, y: 0 });
  pointer("pointermove", element, { x: 2, y: 0 });
  assert.deepEqual([...session.events], [], "under the threshold nothing happens");

  pointer("pointermove", element, { x: 10, y: 0 });
  assert.deepEqual([...session.events], ["claim", "capture"]);
  assert.match(session.claimId ?? "", /^zealakit-gesture-\d+$/);
  assert.equal(session.captured, true);

  session.destroy();
});

test("[E23] no claim means no pointer capture", () => {
  const element = makeElement();
  const other = makeElement();
  const blocker = claimGesture({ element: other, kind: "other" });
  assert.ok(blocker);

  const session = createReferenceSession({ element, owner: "test" });
  pointer("pointerdown", element, { x: 0, y: 0 });
  pointer("pointermove", element, { x: 40, y: 0 });

  assert.equal(session.claimId, null, "the page already had an owner");
  assert.equal(session.captured, false, "a blocked session never captures");
  assert.deepEqual([...session.events], []);

  blocker.release();
  session.destroy();
});

test("[E24] threshold listeners stay on the gesture element", (t) => {
  const element = makeElement();
  const windowAdded: string[] = [];
  const documentAdded: string[] = [];
  const originalWindowAdd = window.addEventListener.bind(window);
  const originalDocumentAdd = document.addEventListener.bind(document);

  window.addEventListener = ((type: string, ...rest: unknown[]) => {
    windowAdded.push(type);
    return (originalWindowAdd as unknown as (...args: unknown[]) => void)(type, ...rest);
  }) as typeof window.addEventListener;
  document.addEventListener = ((type: string, ...rest: unknown[]) => {
    documentAdded.push(type);
    return (originalDocumentAdd as unknown as (...args: unknown[]) => void)(type, ...rest);
  }) as typeof document.addEventListener;

  t.after(() => {
    window.addEventListener = originalWindowAdd as typeof window.addEventListener;
    document.addEventListener = originalDocumentAdd as typeof document.addEventListener;
    document.body.replaceChildren();
  });

  const session = createReferenceSession({ element, owner: "test" });
  pointer("pointerdown", element, { x: 0, y: 0 });
  pointer("pointermove", element, { x: 20, y: 0 });

  assert.equal(session.claimId !== null, true, "the element-scoped session ran");
  for (const type of [...windowAdded, ...documentAdded]) {
    assert.notEqual(type, "pointermove", "no window/document pointermove listener (E24)");
    assert.notEqual(type, "pointerdown", "no window/document pointerdown listener (E24)");
  }

  session.destroy();
});

test("[E25] a handle of another owner wins over the containing session", () => {
  const outer = makeElement();
  const inner = document.createElement("div");
  inner.setAttribute(GESTURE_HANDLE_ATTRIBUTE, "dashboard-grid");
  outer.append(inner);

  const session = createReferenceSession({ element: outer, owner: "chrono" });
  pointer("pointerdown", inner, { x: 0, y: 0 });
  pointer("pointermove", outer, { x: 30, y: 0 });

  assert.equal(session.claimId, null, "the outer session ignores a foreign handle");
  assert.deepEqual([...session.events], []);

  session.destroy();
});

test("[E25] a handle of the same owner does not block", () => {
  const outer = makeElement();
  const inner = document.createElement("div");
  inner.setAttribute(GESTURE_HANDLE_ATTRIBUTE, "chrono");
  outer.append(inner);

  const session = createReferenceSession({ element: outer, owner: "chrono" });
  pointer("pointerdown", inner, { x: 0, y: 0 });
  pointer("pointermove", outer, { x: 30, y: 0 });

  assert.notEqual(session.claimId, null);
  session.destroy();
});

test("[E25] hasForeignHandle ignores handles outside the path and the root", () => {
  const root = document.createElement("div");
  const foreign = document.createElement("span");
  foreign.setAttribute(GESTURE_HANDLE_ATTRIBUTE, "treeview");
  root.append(foreign);

  assert.equal(hasForeignHandle([foreign, root, document.body], root, "chrono"), true);
  assert.equal(hasForeignHandle([foreign, root, document.body], root, "treeview"), false);
  assert.equal(hasForeignHandle([root, document.body], root, "chrono"), false);
});

test("[E26] a handle and its images are not natively draggable", () => {
  const handle = document.createElement("div");
  const image = document.createElement("img");
  handle.append(image);

  markHandle(handle);
  assert.equal(handle.getAttribute("draggable"), "false");
  assert.equal(image.getAttribute("draggable"), "false");

  const session = createReferenceSession({ element: handle, owner: "test" });
  assert.equal(handle.getAttribute("draggable"), "false", "the session marks it too");
  session.destroy();
});

test("[E26] a native dragstart cancels the session with reason native-drag", () => {
  const element = makeElement();
  const reasons: string[] = [];
  const session = createReferenceSession({
    element,
    owner: "test",
    onEnd: (reason) => reasons.push(reason),
  });

  pointer("pointerdown", element, { x: 0, y: 0 });
  pointer("pointermove", element, { x: 20, y: 0 });
  assert.notEqual(session.claimId, null);

  element.dispatchEvent(new window.Event("dragstart", { bubbles: true, cancelable: true }));

  assert.equal(session.claimId, null, "the claim is released");
  assert.deepEqual(reasons, ["native-drag"]);
  assert.deepEqual([...session.events], ["claim", "capture", "cancel"]);

  session.destroy();
});
