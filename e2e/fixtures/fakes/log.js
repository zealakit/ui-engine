window.__log = window.__log ?? [];

export function record(name) {
  window.__log.push(name);
}

export function resetLog() {
  window.__log.length = 0;
}
