const RETRY_MS = 2000;

/**
 * Connects to the `pnpm dev` reload server and reloads the extension when it
 * announces a finished rebuild, reconnecting after the server restarts. Only
 * dev builds call this; production builds compile the call away, so the
 * bundler drops this module.
 */
export function startDevReload(port: number): void {
  /**
   * Opens one WebSocket connection and schedules a retry when it closes.
   */
  const connect = (): void => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    ws.addEventListener("message", (e) => {
      if (e.data === "reload") chrome.runtime.reload();
    });
    ws.addEventListener("close", () => setTimeout(connect, RETRY_MS));
  };

  connect();
}
