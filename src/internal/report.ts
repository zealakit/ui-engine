type ReportErrorHost = {
  reportError?: (error: unknown) => void;
};

/**
 * Report an error thrown by application code so the engine keeps running.
 *
 * `globalThis.reportError` is the browser's own channel; without it the error is
 * rethrown on a later task so it still reaches the console and `error` handlers.
 *
 * @param error The caught value.
 */
export function reportLayerError(error: unknown): void {
  const host = globalThis as unknown as ReportErrorHost;
  if (typeof host.reportError === "function") {
    host.reportError(error);
    return;
  }

  setTimeout(() => {
    throw error;
  });
}
