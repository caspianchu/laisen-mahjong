import test from "node:test";
import assert from "node:assert/strict";
import { handValue, INITIAL_SCORE, MahjongMatch } from "../src/index.js";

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
