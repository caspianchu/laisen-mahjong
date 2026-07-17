import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { MahjongMatch, mockAgentDecision, RULES_SUMMARY, RULES_VERSION } from "../../../packages/game-engine/src/index.js";
import { HistoryStore, historyRecord } from "./history-store.js";
import { ViewerTracker } from "./viewer-tracker.js";
import { assertUniformFairness, fairnessSnapshot, providersFromEnv } from "../../../packages/model-adapters/src/index.js";
import { LeagueArena } from "../../../packages/league/src/index.js";

const webRoot = fileURLToPath(new URL("../../web/", import.meta.url));
const port = Number(process.env.PORT || 3000);
const historyPath = process.env.HISTORY_PATH || fileURLToPath(new URL("../../../.data/matches.json", import.meta.url));
const history = await new HistoryStore(historyPath).load();
const viewers = new ViewerTracker();
const providers = providersFromEnv();
const league = new LeagueArena({ seed: Number(process.env.LEAGUE_SEED || 20260717) });
const fairness = league.snapshot().entrants.map(entrant => fairnessSnapshot(entrant.id));
assertUniformFairness(fairness);
let match = new MahjongMatch({ seed: Number(process.env.MATCH_SEED || 20260716) });
let metadata = createMetadata();
let timer;

function createMetadata() {
  const createdAt = new Date().toISOString();
  return { id: `match-${createdAt.replace(/\D/g, "").slice(0, 17)}-${Math.random().toString(36).slice(2, 7)}`, roundNumber: 1, createdAt, fairness: typeof fairness === "undefined" ? null : fairness };
}

async function persistMatch() {
  await history.upsert(historyRecord(match, metadata));
}

function startLoop() {
  clearInterval(timer);
  timer = setInterval(async () => {
    clearInterval(timer);
    league.step();
    const provider = providers[match.currentSeat];
    let advanced;
    if (provider.kind === "mock") {
      advanced = await match.stepIsolated(mockAgentDecision, { timeoutMs: 120 });
    } else {
      advanced = await match.stepWithProvider(provider, { timeoutMs: Number(process.env.MODEL_TIMEOUT_MS || 8000) });
    }
    await persistMatch();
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
  if (url.pathname === "/api/rules" && request.method === "GET") return json(response, 200, { version: RULES_VERSION, rules: RULES_SUMMARY });
  if (url.pathname === "/api/fairness" && request.method === "GET") return json(response, 200, { uniform: true, snapshots: fairness });
  if (url.pathname === "/api/league" && request.method === "GET") return json(response, 200, league.snapshot());
  if (url.pathname === "/api/league/log" && request.method === "GET") return json(response, 200, { seed: league.seed, commitment: league.seedCommitment, tables: league.groups.map(group => ({ group: group.name, events: group.match.events })) });
  if (url.pathname === "/api/providers" && request.method === "GET") return json(response, 200, { providers: providers.map(({ id, kind }) => ({ id, kind })) });
  if (url.pathname === "/api/viewers" && request.method === "GET") return json(response, 200, viewers.count());
  if (url.pathname === "/api/viewers/heartbeat" && request.method === "POST") {
    let raw = "";
    for await (const chunk of request) raw += chunk;
    try {
      const result = viewers.heartbeat(JSON.parse(raw || "{}").sessionId);
      return json(response, result.ok ? 200 : 400, result);
    } catch {
      return json(response, 400, { ok: false, reason: "invalid_json" });
    }
  }
  if (url.pathname === "/api/history" && request.method === "GET") return json(response, 200, { matches: history.list() });
  if (url.pathname.startsWith("/api/history/") && request.method === "GET") {
    const id = decodeURIComponent(url.pathname.slice("/api/history/".length));
    const record = history.get(id);
    return record ? json(response, 200, record) : json(response, 404, { error: "match_not_found" });
  }
  if (url.pathname === "/api/matches" && request.method === "POST") {
    await persistMatch();
    match = new MahjongMatch({ seed: Number(url.searchParams.get("seed") || Date.now()) });
    metadata = createMetadata();
    await persistMatch();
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
  persistMatch().catch((error) => console.error("Failed to persist initial match", error));
  startLoop();
  console.log(`Mahjong Arena running at http://localhost:${port}`);
});
