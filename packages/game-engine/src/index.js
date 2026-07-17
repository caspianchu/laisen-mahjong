import { createWall, evaluateHand, handValue, INITIAL_SCORE, MAX_TURNS, RULES_VERSION, tileLabel } from "./rules.js";
import { runIsolatedDecision } from "./isolated-decision.js";

export { createWall, evaluateHand, FAN_TABLE, handValue, INITIAL_SCORE, isWinningHand, RULES_VERSION, RULES_SUMMARY, tileLabel } from "./rules.js";

export function mockAgentDecision({ hand, player, random }) {
  if (random() > player.strength) {
    return random() < 0.08
      ? { type: "pass" }
      : { type: "discard", tile: hand[Math.floor(random() * hand.length)] };
  }
  const counts = new Map();
  for (const tile of hand) counts.set(tile, (counts.get(tile) || 0) + 1);
  const tile = [...hand].sort((a, b) => {
    const isolatedA = counts.get(a) === 1 ? 1 : 0;
    const isolatedB = counts.get(b) === 1 ? 1 : 0;
    if (isolatedA !== isolatedB) return isolatedB - isolatedA;
    const honorA = a >= 27 ? 1 : 0;
    const honorB = b >= 27 ? 1 : 0;
    return honorB - honorA || b - a;
  })[0];
  return { type: "discard", tile };
}

export function seededRandom(seed) {
  let state = (Number(seed) || 1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(items, random) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [items[index], items[target]] = [items[target], items[index]];
  }
  return items;
}

const DEFAULT_PLAYERS = [
  { id: "qwen", name: "青云", model: "Qwen Mock", strength: 0.78 },
  { id: "deepseek", name: "深思", model: "DeepSeek Mock", strength: 0.88 },
  { id: "kimi", name: "月影", model: "Kimi Mock", strength: 0.7 },
  { id: "ernie", name: "文心", model: "ERNIE Mock", strength: 0.62 }
];

export class MahjongMatch {
  constructor({ seed = 20260716, players = DEFAULT_PLAYERS } = {}) {
    if (players.length !== 4) throw new Error("A match requires exactly four players");
    this.seed = Number(seed);
    this.random = seededRandom(seed);
    this.wall = shuffle(createWall(), this.random);
    this.players = players.map((player, seat) => ({ ...player, seat, score: INITIAL_SCORE, hand: [], flowers:[], melds:[], discard: [] }));
    this.turn = 0;
    this.currentSeat = 0;
    this.status = "playing";
    this.events = [];
    this.rankings = [];
    for (let round = 0; round < 13; round += 1) {
      for (const player of this.players) this.dealTile(player);
    }
    for (const player of this.players) player.hand.sort((a, b) => a - b);
    this.log("match_started", { seed: this.seed, rulesVersion: RULES_VERSION });
  }
  dealTile(player){let tile=this.wall.pop();while(tile>=34){player.flowers.push(tile);this.log("flower_revealed",{seat:player.seat,tile,tileLabel:tileLabel(tile)});tile=this.wall.pop();}player.hand.push(tile);}

  log(type, detail) {
    this.events.push({ sequence: this.events.length + 1, turn: this.turn, type, ...detail });
  }

  applyAction(seat, action) {
    if (this.status !== "playing") return this.reject(seat, "match_finished", action);
    if (seat !== this.currentSeat) return this.reject(seat, "not_your_turn", action);
    const player = this.players[seat];
    if (!action || !["discard","chi","pong","kong","win","pass"].includes(action.type)) return this.reject(seat, "unsupported_action", action);
    if(action.type==="pass"){this.log("pass",{seat,playerId:player.id});return {ok:true};}
    if(action.type==="win"){const result=evaluateHand(player.hand,{melds:player.melds,flowers:player.flowers,selfDraw:true});if(!result.valid||result.points<8)return this.reject(seat,"invalid_win",action);player.score+=result.points*1000;this.log("win",{seat,playerId:player.id,points:result.points,fans:result.fans});this.finish({winnerSeat:seat});return {ok:true,points:result.points};}
    if(action.type==="pong"||action.type==="kong"){const needed=action.type==="pong"?3:4;const tile=action.tile;if(player.hand.filter(value=>value===tile).length<needed)return this.reject(seat,"insufficient_tiles",action);for(let i=0;i<needed;i++)player.hand.splice(player.hand.indexOf(tile),1);player.melds.push({type:action.type,tiles:Array(needed).fill(tile)});this.log(action.type,{seat,playerId:player.id,tile,tileLabel:tileLabel(tile)});if(action.type==="kong")this.dealTile(player);return {ok:true};}
    if(action.type==="chi"){const tiles=action.tiles;if(!Array.isArray(tiles)||tiles.length!==3||tiles.some(tile=>tile>=27)||tiles[1]!==tiles[0]+1||tiles[2]!==tiles[1]+1)return this.reject(seat,"invalid_chi",action);const copy=[...player.hand];for(const tile of tiles){const index=copy.indexOf(tile);if(index<0)return this.reject(seat,"insufficient_tiles",action);copy.splice(index,1);}player.hand=copy;player.melds.push({type:"chi",tiles:[...tiles]});this.log("chi",{seat,playerId:player.id,tiles:tiles.map(tileLabel)});return {ok:true};}
    const index = player.hand.indexOf(action.tile);
    if (index < 0) return this.reject(seat, "tile_not_in_hand", action);
    player.hand.splice(index, 1);
    player.discard.push(action.tile);
    this.log("discard", { seat, playerId: player.id, tile: action.tile, tileLabel: tileLabel(action.tile), source: action.source || "agent" });
    this.turn += 1;
    this.currentSeat = (this.currentSeat + 1) % 4;
    if (this.wall.length < 4 || this.turn >= MAX_TURNS) this.finish();
    return { ok: true };
  }

  reject(seat, reason, action) {
    this.log("action_rejected", { seat, reason, action: action || null });
    return { ok: false, reason };
  }

  step(decider) {
    if (this.status !== "playing") return false;
    const player = this.players[this.currentSeat];
    this.dealTile(player);
    player.hand.sort((a, b) => a - b);
    this.log("draw", { seat: player.seat, playerId: player.id });

    let decision;
    try {
      decision = decider?.({ hand: [...player.hand], player: { ...player, hand: undefined }, turn: this.turn, random: this.random });
    } catch (error) {
      this.log("agent_error", { seat: player.seat, reason: error.message });
    }
    const valid = decision && decision.type === "discard" && player.hand.includes(decision.tile);
    if (!valid) {
      const reason = decision ? "invalid_output" : "timeout";
      const tile = this.fallbackTile(player.hand);
      this.log("fallback", { seat: player.seat, playerId: player.id, reason, tile, tileLabel: tileLabel(tile) });
      decision = { type: "discard", tile, source: "fallback" };
    }
    this.applyAction(player.seat, decision);
    return true;
  }

  async stepIsolated(decider = mockAgentDecision, { timeoutMs = 100 } = {}) {
    if (this.status !== "playing") return false;
    const player = this.players[this.currentSeat];
    this.dealTile(player);
    player.hand.sort((a, b) => a - b);
    this.log("draw", { seat: player.seat, playerId: player.id });

    // Random values are consumed in the authority process before isolation so
    // a worker timeout cannot change the deterministic seed sequence.
    const randomValues = Array.from({ length: 16 }, () => this.random());
    const result = await runIsolatedDecision(decider, {
      hand: [...player.hand],
      player: { id: player.id, seat: player.seat, strength: player.strength },
      turn: this.turn
    }, { timeoutMs, randomValues });
    let decision = result.decision;
    const valid = result.ok && decision && decision.type === "discard" && player.hand.includes(decision.tile);
    if (!valid) {
      const reason = result.reason || (result.ok ? "invalid_output" : "agent_error");
      if (result.error) this.log("agent_error", { seat: player.seat, reason: result.error });
      const tile = this.fallbackTile(player.hand);
      this.log("fallback", { seat: player.seat, playerId: player.id, reason, tile, tileLabel: tileLabel(tile) });
      decision = { type: "discard", tile, source: "fallback" };
    }
    this.applyAction(player.seat, decision);
    return true;
  }

  async stepWithProvider(provider, { timeoutMs = 8000 } = {}) {
    if (this.status !== "playing") return false;
    const player = this.players[this.currentSeat];
    this.dealTile(player);
    player.hand.sort((a, b) => a - b);
    this.log("draw", { seat: player.seat, playerId: player.id });
    const context = {
      protocolVersion: 1,
      rulesVersion: RULES_VERSION,
      seat: player.seat,
      turn: this.turn,
      hand: [...player.hand],
      legalActions: [{ type: "discard", tiles: [...new Set(player.hand)] }]
    };
    const controller = new AbortController();
    let rejectTimeout;
    const timeout = new Promise((_resolve, reject) => { rejectTimeout = reject; });
    const timer = setTimeout(() => {
      controller.abort();
      const error = new Error("provider request timed out");
      error.code = "timeout";
      rejectTimeout(error);
    }, timeoutMs);
    const startedAt = Date.now();
    let decision;
    let failure;
    try {
      decision = await Promise.race([provider.decide(context, { signal: controller.signal }), timeout]);
    } catch (error) {
      failure = { reason: error.code || (controller.signal.aborted ? "timeout" : "provider_error"), message: error.message };
    } finally {
      clearTimeout(timer);
    }
    const valid = !failure && decision?.type === "discard" && player.hand.includes(decision.tile);
    if (!valid) {
      const reason = failure?.reason || "invalid_output";
      const tile = this.fallbackTile(player.hand);
      this.log("provider_result", { seat: player.seat, playerId: player.id, provider: provider.id, outcome: "fallback", reason, latencyMs: Date.now() - startedAt });
      this.log("fallback", { seat: player.seat, playerId: player.id, reason, tile, tileLabel: tileLabel(tile), provider: provider.id });
      decision = { type: "discard", tile, source: `fallback:${provider.id}` };
    } else {
      this.log("provider_result", { seat: player.seat, playerId: player.id, provider: provider.id, outcome: "accepted", latencyMs: Date.now() - startedAt, summary: decision.summary || "" });
      decision = { ...decision, source: provider.id };
    }
    this.applyAction(player.seat, decision);
    return true;
  }

  mockDecision({ hand, player, random }) {
    return mockAgentDecision({ hand, player, random });
  }

  fallbackTile(hand) {
    const counts = new Map();
    for (const tile of hand) counts.set(tile, (counts.get(tile) || 0) + 1);
    return [...hand].sort((a, b) => {
      const isolatedA = counts.get(a) === 1 ? 1 : 0;
      const isolatedB = counts.get(b) === 1 ? 1 : 0;
      if (isolatedA !== isolatedB) return isolatedB - isolatedA;
      const honorA = a >= 27 ? 1 : 0;
      const honorB = b >= 27 ? 1 : 0;
      return honorB - honorA || b - a;
    })[0];
  }

  finish({winnerSeat=null}={}) {
    this.status = "finished";
    const values = this.players.map((player) => evaluateHand(player.hand,{melds:player.melds,flowers:player.flowers,selfDraw:player.seat===winnerSeat}).points*1000);
    const average = Math.round(values.reduce((sum, value) => sum + value, 0) / 4);
    this.players.forEach((player, index) => { player.score += values[index] - average; });
    this.rankings = [...this.players]
      .sort((a, b) => b.score - a.score || a.seat - b.seat)
      .map((player, index) => ({ rank: index + 1, seat: player.seat, id: player.id, name: player.name, model: player.model, score: player.score }));
    this.log("match_finished", { rankings: this.rankings });
  }

  run(decider = (context) => this.mockDecision(context)) {
    while (this.step(decider));
    return this.snapshot();
  }

  snapshot() {
    return {
      seed: this.seed,
      rulesVersion: RULES_VERSION,
      status: this.status,
      turn: this.turn,
      currentSeat: this.currentSeat,
      wallRemaining: this.wall.length,
      players: this.players.map((player) => ({ ...player, hand: player.hand.map((tile) => ({ id: tile, label: tileLabel(tile) })), discard: player.discard.map((tile) => tileLabel(tile)) })),
      rankings: this.rankings,
      events: this.events.slice(-24)
    };
  }
}
