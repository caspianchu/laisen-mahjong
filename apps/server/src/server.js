import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { MahjongMatch, mockAgentDecision } from "../../../packages/game-engine/src/index.js";

const webRoot = fileURLToPath(new URL("../../web/", import.meta.url));
const port = Number(process.env.PORT || 3000);
let match = new MahjongMatch({ seed: Number(process.env.MATCH_SEED || 20260716) });
let timer;

function startLoop() {
  clearInterval(timer);
  timer = setInterval(async () => {
    clearInterval(timer);
    const advanced = await match.stepIsolated(mockAgentDecision, { timeoutMs: 120 });
    if (advanced) startLoop();
  }, 420);
}

function json(response, status, body) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  response.end(JSON.stringify(body));
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  if (url.pathname === "/api/state" && request.method === "GET") return json(response, 200, match.snapshot());
  if (url.pathname === "/api/matches" && request.method === "POST") {
    match = new MahjongMatch({ seed: Number(url.searchParams.get("seed") || Date.now()) });
    startLoop();
    return json(response, 201, match.snapshot());
  }
  if (url.pathname === "/api/actions" && request.method === "POST") {
    let raw = "";
    for await (const chunk of request) raw += chunk;
    try {
      const action = JSON.parse(raw || "{}");
      const result = match.applyAction(action.seat, action.action);
      return json(response, result.ok ? 200 : 422, { ...result, state: match.snapshot() });
    } catch {
      return json(response, 400, { ok: false, reason: "invalid_json" });
    }
  }

  const requested = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
  const safePath = normalize(requested).replace(/^(\.\.(\/|\\|$))+/, "");
  try {
    const content = await readFile(join(webRoot, safePath));
    const mime = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml" }[extname(safePath)] || "application/octet-stream";
    response.writeHead(200, { "content-type": `${mime}; charset=utf-8` });
    response.end(content);
  } catch {
    response.writeHead(404).end("Not found");
  }
});

server.listen(port, () => {
  startLoop();
  console.log(`Mahjong Arena running at http://localhost:${port}`);
});
