import test from "node:test";
import assert from "node:assert/strict";
import { createWall, evaluateHand, FAN_TABLE, handValue, INITIAL_SCORE, MahjongMatch, RULES_SUMMARY, RULES_VERSION } from "../src/index.js";

test("four seats start with equal visible scores", () => {
  const match = new MahjongMatch({ seed: 42 });
  assert.deepEqual(match.players.map((player) => player.score), Array(4).fill(INITIAL_SCORE));
  assert.equal(match.players.every((player) => player.hand.length === 13), true);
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
  assert.equal(received.seat, 0);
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
test("mainland competition baseline uses 144 tiles and fixed fan table",()=>{assert.equal(RULES_VERSION,"mainland-competition-v1");assert.equal(createWall().length,144);assert.equal(new Set(createWall().filter(t=>t>=34)).size,8);assert.ok(FAN_TABLE.length>=10);const match=new MahjongMatch({seed:5});assert.equal(match.players.every(p=>p.hand.length===13&&p.hand.every(t=>t<34)),true);});
test("authority validates chi pong kong and winning fan settlement",()=>{const chi=new MahjongMatch({seed:1});chi.players[0].hand=[0,1,2];assert.equal(chi.applyAction(0,{type:"chi",tiles:[0,1,2]}).ok,true);assert.equal(chi.players[0].melds[0].type,"chi");const pong=new MahjongMatch({seed:1});pong.players[0].hand=[3,3,3];assert.equal(pong.applyAction(0,{type:"pong",tile:3}).ok,true);const kong=new MahjongMatch({seed:1});kong.players[0].hand=[4,4,4,4];const flowers=kong.players[0].flowers.length;assert.equal(kong.applyAction(0,{type:"kong",tile:4}).ok,true);assert.equal(kong.players[0].hand.length,1);assert.ok(kong.players[0].flowers.length>=flowers);const win=new MahjongMatch({seed:1});win.players[0].hand=[0,0,0,1,1,1,2,2,2,3,3,3,4,4];const result=win.applyAction(0,{type:"win"});assert.equal(result.ok,true);assert.ok(result.points>=8);assert.equal(evaluateHand([0,0,0,1,1,1,2,2,2,3,3,3,4,4]).valid,true);});
test("provider draw reveals flowers through the same authority path",async()=>{const match=new MahjongMatch({seed:2});match.wall.push(0,34);const provider={id:"mock",decide:async context=>({type:"discard",tile:context.hand[0]})};await match.stepWithProvider(provider);assert.equal(match.players[0].flowers.includes(34),true);assert.equal(match.events.some(event=>event.type==="flower_revealed"),true);});
