import { resolve } from "node:path";
import { build } from "vite";
import { WebSocketServer } from "ws";

const root = resolve(import.meta.dirname, "..");
const port = Number(process.env.KONKORD_RELOAD_PORT ?? 35730);
const PING_MS = 20_000;
const DEBOUNCE_MS = 150;

const wss = new WebSocketServer({ host: "127.0.0.1", port });
wss.on("error", (err) => {
  console.error(`[konkord] reload server failed on port ${port}: ${err.message}`);
  process.exit(1);
});
wss.on("connection", () => console.log("[konkord] extension connected"));

/**
 * Sends a text message to every connected extension instance.
 */
function broadcast(message) {
  for (const client of wss.clients) {
    if (client.readyState === client.OPEN) client.send(message);
  }
}

setInterval(() => broadcast("ping"), PING_MS);

let timer;

/**
 * Tells the extension to reload, debounced so the two watch builds that
 * finish close together cause a single reload.
 */
function scheduleReload() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    console.log(`[konkord] rebuilt, reloading ${wss.clients.size} extension(s)`);
    broadcast("reload");
  }, DEBOUNCE_MS);
}

/**
 * Starts one Vite build in watch mode with the reload port compiled in and
 * the output folder kept, so the two builds do not wipe each other's files.
 */
async function watch(configFile) {
  const watcher = await build({
    root,
    configFile: resolve(root, configFile),
    mode: "development",
    logLevel: "warn",
    define: { __KONKORD_RELOAD_PORT__: String(port) },
    build: { watch: {}, emptyOutDir: false, minify: false, sourcemap: "inline" },
  });
  watcher.on("event", (event) => {
    if (event.code === "END") scheduleReload();
    if (event.code === "ERROR") console.error("[konkord] build error:", event.error?.message);
    if (event.result) event.result.close();
  });
  return watcher;
}

/**
 * Stops the watchers and the reload server on Ctrl+C.
 */
async function shutdown(watchers) {
  await Promise.all(watchers.map((w) => w.close()));
  wss.close();
  process.exit(0);
}

const watchers = await Promise.all([watch("vite.config.ts"), watch("vite.content.config.ts")]);
console.log(`[konkord] watching src/ → dist/, reload server on ws://127.0.0.1:${port}`);
process.on("SIGINT", () => void shutdown(watchers));
process.on("SIGTERM", () => void shutdown(watchers));
