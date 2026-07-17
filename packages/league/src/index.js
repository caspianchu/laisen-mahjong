import { createHash } from "node:crypto";
import { MahjongMatch } from "../../game-engine/src/index.js";

export const ENTRANTS = [
  ["deepseek","DeepSeek"],["qwen","Qwen"],["kimi","Kimi"],["ernie","ERNIE"],
  ["doubao","豆包"],["glm","GLM"],["minimax","MiniMax"],["hunyuan","混元"]
].map(([id, model], index) => ({ id, name: model, model: `${model} Mock`, strength: .58 + index * .04 }));

export class LeagueArena {
  constructor({ seed = 20260717, entrants = ENTRANTS } = {}) {
    this.seed = Number(seed);
    this.seedCommitment = createHash("sha256").update(String(seed)).digest("hex");
    this.groups = ["A", "B"].map((name, groupIndex) => ({
      name,
      players: entrants.slice(groupIndex * 4, groupIndex * 4 + 4),
      match: new MahjongMatch({ seed: this.seed + groupIndex, players: entrants.slice(groupIndex * 4, groupIndex * 4 + 4) })
    }));
  }
  step() { let active = false; for (const group of this.groups) active = group.match.step() || active; return active; }
  run() { while (this.step()); return this.snapshot(); }
  snapshot() {
    const tables = this.groups.map((group) => ({ group: group.name, progress: Math.min(100, Math.round(group.match.turn / 64 * 100)), state: group.match.snapshot(), rotation: group.players.map((player, seat) => ({ playerId: player.id, seat })) }));
    const qualified = tables.every((table) => table.state.status === "finished") ? tables.flatMap((table) => table.state.rankings.slice(0, 2).map((row) => ({ ...row, group: table.group }))) : [];
    const standings = tables.flatMap((table) => table.state.players.map((player) => ({ id: player.id, name: player.name, model: player.model, group: table.group, score: player.score, fallbackCount: groupFallbacks(table.state.events, player.seat), timeoutCount: groupTimeouts(table.state.events, player.seat) }))).sort((a,b) => b.score-a.score);
    return { seed: this.seed, seedCommitment: this.seedCommitment, entrants: ENTRANTS, tables, standings, qualified, finalReady: qualified.length === 4, logUrl: "/api/league/log" };
  }
}
function groupFallbacks(events, seat) { return events.filter((e) => e.type === "fallback" && e.seat === seat).length; }
function groupTimeouts(events, seat) { return events.filter((e) => e.type === "fallback" && e.seat === seat && e.reason === "timeout").length; }
