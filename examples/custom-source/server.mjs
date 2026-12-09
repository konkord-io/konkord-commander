import { createServer } from "node:http";

const PORT = Number(process.env.PORT ?? 8787);
const TOKEN = process.env.TOKEN ?? "dev-token";

const services = [
  { id: "api", name: "api", team: "Platform", status: "healthy", version: "4.2.1" },
  { id: "billing", name: "billing", team: "Payments", status: "degraded", version: "2.9.0" },
  { id: "search", name: "search", team: "Discovery", status: "healthy", version: "1.14.3" },
  { id: "notifier", name: "notifier", team: "Platform", status: "down", version: "0.8.7" },
];

const runbooks = [
  { id: "rb-deploy", title: "Deploy a service", url: "https://docs.acme.test/runbooks/deploy" },
  { id: "rb-oncall", title: "On-call handbook", url: "https://docs.acme.test/runbooks/on-call" },
  { id: "rb-rollback", title: "Roll back a release", url: "https://docs.acme.test/runbooks/rollback" },
];

/**
 * Sends a JSON answer with the given HTTP status.
 */
function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

/**
 * Checks the Bearer token Konkord Commander sends with every request.
 */
function authorized(req) {
  return req.headers.authorization === `Bearer ${TOKEN}`;
}

/**
 * Tells whether every typed word appears in the text, ignoring case: a
 * simple search, Konkord Commander shows the results in the order given.
 */
function matches(query, text) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return words.every((w) => text.toLowerCase().includes(w));
}

/**
 * Describes the source: its name, where to search, and its general
 * actions, shown in the palette's Actions group.
 */
function discovery() {
  return {
    konkord: 1,
    name: "Acme Ops",
    placeholder: "Search Acme services and runbooks",
    search: "/konkord/search",
    actions: [
      { id: "status", label: "Open status page", description: "status.acme.test", type: "open", url: "https://status.acme.test/" },
      { id: "incident", label: "Declare incident", description: "Pages the on-call engineer", type: "call", url: "/konkord/actions", confirm: "Declare an incident and page on-call?", danger: true },
    ],
  };
}

/**
 * Builds one service result with its ⌘K actions: open its dashboard, copy
 * its id, and restart it (after a confirmation).
 */
function serviceItem(s) {
  return {
    id: `service:${s.id}`,
    title: s.name,
    subtitle: `${s.team} · v${s.version}`,
    detail: s.status,
    group: "Services",
    url: `https://grafana.acme.test/d/${s.id}`,
    actions: [
      { id: "logs", label: "Open logs", type: "open", url: `https://logs.acme.test/?service=${s.id}` },
      { id: "copy-id", label: "Copy service id", type: "copy", text: s.id },
      { id: "restart", label: "Restart", type: "call", url: "/konkord/actions", confirm: `Restart ${s.name}?`, danger: true },
    ],
  };
}

/**
 * Builds one runbook result; ↵ opens it.
 */
function runbookItem(r) {
  return {
    id: `runbook:${r.id}`,
    title: r.title,
    subtitle: r.url.replace("https://", ""),
    group: "Runbooks",
    url: r.url,
    actions: [{ id: "copy-link", label: "Copy link", type: "copy", text: r.url }],
  };
}

/**
 * Answers a search: unhealthy services before anything is typed, otherwise
 * the matching services and runbooks, each under its own group.
 */
function search(query, limit) {
  const found = query
    ? [
        ...services.filter((s) => matches(query, `${s.name} ${s.team} ${s.status}`)).map(serviceItem),
        ...runbooks.filter((r) => matches(query, r.title)).map(runbookItem),
      ]
    : services.filter((s) => s.status !== "healthy").map((s) => ({ ...serviceItem(s), group: "Needs attention" }));
  return { items: found.slice(0, limit), message: query ? `Nothing in Acme Ops matches “${query}”.` : "All services are healthy." };
}

/**
 * Runs a call action Konkord Commander posts: { action, item }.
 */
async function runAction(req) {
  let body = "";
  for await (const chunk of req) body += chunk;
  const { action, item } = JSON.parse(body || "{}");
  if (action === "restart") return { message: `Restarting ${String(item).replace("service:", "")}…` };
  if (action === "incident") return { message: "Incident declared. On-call has been paged." };
  return null;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
  if (!authorized(req)) return send(res, 401, { error: "Missing or wrong token" });
  if (req.method === "GET" && url.pathname === "/konkord") return send(res, 200, discovery());
  if (req.method === "GET" && url.pathname === "/konkord/search") {
    const limit = Math.min(Number(url.searchParams.get("limit")) || 50, 50);
    return send(res, 200, search(url.searchParams.get("q") ?? "", limit));
  }
  if (req.method === "POST" && url.pathname === "/konkord/actions") {
    const answer = await runAction(req).catch(() => null);
    return answer ? send(res, 200, answer) : send(res, 400, { error: "Unknown action" });
  }
  send(res, 404, { error: "Not found" });
});

server.listen(PORT, () => {
  console.log(`Acme Ops source on http://localhost:${PORT}/konkord (token: ${TOKEN})`);
});
