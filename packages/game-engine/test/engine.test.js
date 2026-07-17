import test from "node:test";
import assert from "node:assert/strict";
import { createWall, evaluateHand, FAN_TABLE, handValue, INITIAL_SCORE, MahjongMatch, RULES_SUMMARY, RULES_VERSION } from "../src/index.js";

test("four seats start with equal visible scores", () => {
  const match = new MahjongMatch({ seed: 42 });
  assert.deepEqual(match.players.map((player) => player.score), Array(4).fill(INITIAL_SCORE));
  assert.equal(match.players[match.wallState.dealer].hand.length,14);
  assert.equal(match.players.filter(player=>player.seat!==match.wallState.dealer).every(player=>player.hand.length===13),true);
});

test("illegal actions are rejected and logged", () => {
  const match = new MahjongMatch({ seed: 42 });
  const result = match.applyAction(1, { type: "discard", tile: 0 });
  assert.deepEqual(result, { ok: false, reason: "not_your_turn" });
  assert.equal(match.events.at(-1).type, "action_rejected");
});

test("bad output uses deterministic fallback and never stalls", () => {
  const first = new MahjongMatch({ seed: 9 }).run(() => ({ type: "dance" }));
  const second = new MahjongMatch({ seed: 9 }).run(() => ({ type: "dance" }));
  assert.equal(first.status, "finished");
  assert.deepEqual(first.rankings, second.rankings);
  assert.equal(first.events.some((event) => event.type === "fallback"), true);
});

test("a truly hanging decider is terminated and deterministically delegated", async () => {
  const match = new MahjongMatch({ seed: 77 });
  const startedAt = Date.now();
  const advanced = await match.stepIsolated(() => { while (true) {} }, { timeoutMs: 40 });
  assert.equal(advanced, true);
  assert.ok(Date.now() - startedAt < 500, "isolated timeout should return control promptly");
  assert.equal(match.turn, 1);
  const fallback = match.events.find((event) => event.type === "fallback");
  assert.equal(fallback.reason, "timeout");
  assert.equal(match.events.at(-1).source, "fallback");
});

test("isolated mock decisions remain reproducible", async () => {
  const play = async () => {
    const match = new MahjongMatch({ seed: 123 });
    while (await match.stepIsolated(undefined, { timeoutMs: 200 }));
    return match.rankings;
  };
  assert.deepEqual(await play(), await play());
});

test("remote provider receives only its own information view", async () => {
  const match = new MahjongMatch({ seed: 45 });
  let received;
  const provider = { id: "test-remote", decide: async (context) => { received = context; return { type: "discard", tile: context.hand[0], summary: "test" }; } };
  await match.stepWithProvider(provider, { timeoutMs: 100 });
  assert.equal(received.seat, match.wallState.dealer);
  assert.equal(received.hand.length, 14);
  assert.equal("players" in received, false);
  assert.equal("wall" in received, false);
  assert.equal(match.events.some((event) => event.type === "provider_result" && event.outcome === "accepted"), true);
});

test("provider timeout is observable and falls back without stalling", async () => {
  const match = new MahjongMatch({ seed: 46 });
  const provider = { id: "slow", decide: (_context, { signal }) => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(Object.assign(new Error("late"), { code: "timeout" })))) };
  await match.stepWithProvider(provider, { timeoutMs: 25 });
  assert.equal(match.turn, 1);
  assert.equal(match.events.find((event) => event.type === "provider_result").reason, "timeout");
  assert.equal(match.events.find((event) => event.type === "fallback").provider, "slow");
});

test("fixed seed produces the same settlement", () => {
  const first = new MahjongMatch({ seed: 2026 }).run();
  const second = new MahjongMatch({ seed: 2026 }).run();
  assert.deepEqual(first.rankings, second.rankings);
  assert.equal(first.rankings.length, 4);
  assert.deepEqual(first.rankings.map(({ rank }) => rank), [1, 2, 3, 4]);
});

test("shape score values triples above loose pairs", () => {
  assert.ok(handValue([0, 0, 0, 1, 2]) > handValue([0, 0, 1, 1, 2]));
});
test("mainland competition baseline uses 144 tiles and fixed fan table",()=>{assert.equal(RULES_VERSION,"mainland-competition-v1");assert.equal(createWall().length,144);assert.equal(new Set(createWall().filter(t=>t>=34)).size,8);assert.ok(FAN_TABLE.length>=10);const match=new MahjongMatch({seed:5});assert.equal(match.players[match.wallState.dealer].hand.length,14);assert.equal(match.players.every(p=>p.hand.every(t=>t<34)),true);});
test("seed fixes dice opening four walls and exact 4x3 plus singles deal",()=>{const first=new MahjongMatch({seed:20260717}),second=new MahjongMatch({seed:20260717});assert.deepEqual(first.wallState.dice,second.wallState.dice);assert.equal(first.snapshot().wall.sides.length,4);assert.equal(first.snapshot().wall.sides.every(side=>side.stacks.length===18),true);const deal=first.events.filter(event=>event.type==="tile_taken"&&event.reason.startsWith("initial"));assert.deepEqual(deal.map(event=>[event.seat,event.tile]),second.events.filter(event=>event.type==="tile_taken"&&event.reason.startsWith("initial")).map(event=>[event.seat,event.tile]));const dealer=first.wallState.dealer,order=Array.from({length:4},(_,i)=>(dealer+i)%4);assert.deepEqual(deal.slice(0,16).map(event=>event.seat),order.flatMap(seat=>Array(4).fill(seat)));assert.equal(first.snapshot().wall.liveRemaining+first.snapshot().wall.replacementRemaining+first.players.reduce((n,p)=>n+p.hand.length+p.flowers.length,0),144);});
test("authority calls consume the latest discard and transfer turn ownership",()=>{const chi=new MahjongMatch({seed:1});chi.players[0].hand=[1];chi.players[1].hand=[0,2,9];assert.equal(chi.applyAction(0,{type:"discard",tile:1}).ok,true);assert.equal(chi.applyAction(1,{type:"chi",tiles:[0,1,2]}).ok,true);assert.equal(chi.players[0].discard.length,0);assert.equal(chi.currentSeat,1);assert.equal(chi.needsDiscard,true);assert.deepEqual(chi.snapshot().players[1].melds[0].tiles.map(tile=>tile.label),["1万","2万","3万"]);const pong=new MahjongMatch({seed:1});pong.players[0].hand=[3];pong.players[2].hand=[3,3,8];pong.applyAction(0,{type:"discard",tile:3});assert.equal(pong.applyAction(2,{type:"pong",tile:3}).ok,true);assert.equal(pong.currentSeat,2);assert.equal(pong.players[2].hand.length,1);const kong=new MahjongMatch({seed:1});kong.players[0].hand=[4];kong.players[3].hand=[4,4,4];kong.applyAction(0,{type:"discard",tile:4});const before=kong.players[3].hand.length;assert.equal(kong.applyAction(3,{type:"kong",tile:4}).ok,true);assert.equal(kong.players[3].hand.length,before-2);assert.equal(kong.players[3].melds[0].tiles.length,4);});
test("automated authority resolves a discard claim before the next draw",()=>{const match=new MahjongMatch({seed:3}),discarder=match.currentSeat,claimer=(discarder+2)%4;match.players[discarder].hand=[5];match.players[claimer].hand=[5,5,9];match.applyAction(discarder,{type:"discard",tile:5});match.step(()=>({type:"discard",tile:9}));assert.equal(match.events.some(event=>event.type==="pong"&&event.seat===claimer),true);assert.equal(match.players[claimer].melds.length,1);assert.equal(match.currentSeat,(claimer+1)%4);});
test("winning fan settlement remains authority validated",()=>{const win=new MahjongMatch({seed:1});win.players[0].hand=[0,0,0,1,1,1,2,2,2,3,3,3,4,4];const result=win.applyAction(0,{type:"win"});assert.equal(result.ok,true);assert.ok(result.points>=8);assert.equal(evaluateHand([0,0,0,1,1,1,2,2,2,3,3,3,4,4]).valid,true);});
test("provider draw reveals flowers through the replacement end",async()=>{const match=new MahjongMatch({seed:2}),seat=match.currentSeat;match.needsDiscard=false;match.wallState.live.unshift({tile:34,side:0,stack:0,layer:"upper",consumed:false,source:null});const provider={id:"mock",decide:async context=>({type:"discard",tile:context.hand[0]})};await match.stepWithProvider(provider);assert.equal(match.players[seat].flowers.includes(34),true);assert.equal(match.events.some(event=>event.type==="flower_revealed"),true);assert.equal(match.events.some(event=>event.type==="tile_taken"&&event.source==="replacement"),true);});
