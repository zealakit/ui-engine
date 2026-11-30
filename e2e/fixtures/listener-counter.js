window.__docListeners = { keydown: 0, pointerdown: 0 };
const original = EventTarget.prototype.addEventListener;
EventTarget.prototype.addEventListener = function addEventListener(type, listener, options) {
  if (this === document && (type === "keydown" || type === "pointerdown")) {
    window.__docListeners[type] += 1;
  }
  return original.call(this, type, listener, options);
};
