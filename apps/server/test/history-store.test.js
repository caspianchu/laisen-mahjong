import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { HistoryStore, historyRecord } from "../src/history-store.js";
import { MahjongMatch } from "../../../packages/game-engine/src/index.js";

test("completed authority events and settlement survive a store restart", async (context) => {
  const directory = await mkdtemp(join(tmpdir(), "mahjong-history-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const path = join(directory, "matches.json");
  const match = new MahjongMatch({ seed: 8080 });
  match.run();
  const metadata = { id: "match-test", roundNumber: 1, createdAt: "2026-07-16T00:00:00.000Z" };
  const originalEvents = structuredClone(match.events);
  const first = await new HistoryStore(path).load();
  await first.upsert(historyRecord(match, metadata));
  const second = await new HistoryStore(path).load();
  const restored = second.get("match-test");
  assert.equal(second.list().length, 1);
  assert.equal(restored.status, "finished");
  assert.equal(restored.roundNumber, 1);
  assert.deepEqual(restored.events, originalEvents);
  assert.deepEqual(restored.rankings, match.rankings);
  assert.equal(restored.eventCount, originalEvents.length);
});

test("upsert replaces an in-progress record atomically", async (context) => {
  const directory = await mkdtemp(join(tmpdir(), "mahjong-history-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const path = join(directory, "matches.json");
  const store = await new HistoryStore(path).load();
  const match = new MahjongMatch({ seed: 12 });
  const metadata = { id: "match-live", roundNumber: 1, createdAt: "2026-07-16T00:00:00.000Z" };
  await store.upsert(historyRecord(match, metadata));
  match.step(() => ({ type: "pass" }));
  await store.upsert(historyRecord(match, metadata));
  const disk = JSON.parse(await readFile(path, "utf8"));
  assert.equal(disk.matches.length, 1);
  assert.equal(disk.matches[0].eventCount, match.events.length);
});
