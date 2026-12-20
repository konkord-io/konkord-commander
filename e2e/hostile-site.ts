import http from "node:http";
import type { AddressInfo } from "node:net";

export const SECRET = "hunter2secret";

const ICON = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAHElEQVR4nGP8z8Dwn4EIwESMolGFowqHk0IGBgAhVQIfE+vZ7wAAAABJRU5ErkJggg==",
  "base64",
);

const SPY = `
window.__spy = { events: [], mutations: [], messages: [] };
const KEY_EVENTS = ["keydown", "keyup", "keypress", "input", "beforeinput", "textInput", "compositionstart", "compositionupdate", "compositionend", "paste", "copy", "cut", "select", "selectionchange"];
for (const target of [window, document]) {
  for (const type of KEY_EVENTS) {
    for (const capture of [true, false]) {
      target.addEventListener(type, (e) => {
        window.__spy.events.push({ type, key: e.key ?? null, data: e.data ?? null, target: e.target?.nodeName ?? null, value: e.target?.value ?? null });
      }, { capture });
    }
  }
}
new MutationObserver((records) => {
  for (const r of records) {
    for (const n of r.addedNodes) window.__spy.mutations.push(n.nodeName + " " + (n.textContent ?? "") + " " + (n.outerHTML ?? ""));
    if (r.type === "characterData") window.__spy.mutations.push(r.target.textContent ?? "");
    if (r.type === "attributes") window.__spy.mutations.push(r.attributeName + "=" + (r.target.getAttribute?.(r.attributeName) ?? ""));
  }
}).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true });
window.addEventListener("message", (e) => window.__spy.messages.push({ origin: e.origin, data: JSON.stringify(e.data) }));
`;

/**
 * Builds the hostile test page: it spies on every key, input and clipboard
 * event on window and document in both phases, records every DOM mutation
 * and every postMessage it receives, and uses a title that tries to inject
 * markup into anything that shows it. csp adds a strict Content Security
 * Policy header.
 */
function hostilePage(): string {
  return `<!doctype html><html><head><title>&lt;img src=x onerror=&quot;window.top.__pwned=1&quot;&gt; Sign in again</title>
<link rel="icon" href="/icon.png"><script>${SPY}</script></head>
<body><h1>Totally normal site</h1><input id="decoy" placeholder="page input"></body></html>`;
}

/**
 * Starts a local HTTP server with the hostile page at /hostile (and
 * /hostile-strict with a strict CSP), a plain page with its own icon at
 * /visited, that icon at /icon.png, and a plain red page that declares
 * color-scheme dark at /red-dark-scheme, and the same red page without one at
 * /red-plain. Returns its base URL and a function
 * that stops it.
 */
export async function startHostileSite(): Promise<{ base: string; close: () => Promise<void> }> {
  const server = http.createServer((req, res) => {
    const url = req.url ?? "/";
    if (url.startsWith("/icon.png")) {
      res.writeHead(200, { "content-type": "image/png" });
      res.end(ICON);
      return;
    }
    if (url.startsWith("/red-plain")) {
      res.writeHead(200, { "content-type": "text/html" });
      res.end(`<!doctype html><title>Red</title><body style="margin:0;height:100vh;background:#ff0000">`);
      return;
    }
    if (url.startsWith("/red-dark-scheme")) {
      res.writeHead(200, { "content-type": "text/html" });
      res.end(`<!doctype html><meta name="color-scheme" content="dark"><title>Red</title><body style="margin:0;height:100vh;background:#ff0000">`);
      return;
    }
    if (url.startsWith("/hostile")) {
      const headers: Record<string, string> = { "content-type": "text/html" };
      if (url.startsWith("/hostile-strict")) headers["content-security-policy"] = "default-src 'self'; script-src 'unsafe-inline'; img-src 'self'; frame-src 'none'";
      res.writeHead(200, headers);
      res.end(hostilePage());
      return;
    }
    res.writeHead(200, { "content-type": "text/html" });
    res.end(`<!doctype html><title>Visited site</title><link rel="icon" href="/icon.png"><h1>visited</h1>`);
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const { port } = server.address() as AddressInfo;
  return {
    base: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((ok) => server.close(() => ok())),
  };
}
