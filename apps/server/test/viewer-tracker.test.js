import test from "node:test";
import assert from "node:assert/strict";
import { ViewerTracker } from "../src/viewer-tracker.js";

test("viewer count deduplicates heartbeats and expires at the exact 60s window", () => {
  let now = 1_000;
  const tracker = new ViewerTracker({ now: () => now });
  assert.deepEqual(tracker.heartbeat("viewer_session_0001"), { ok: true, viewers: 1, windowSeconds: 60 });
  tracker.heartbeat("viewer_session_0001");
  tracker.heartbeat("viewer_session_0002");
  assert.equal(tracker.count().viewers, 2);
  now += 59_999;
  assert.equal(tracker.count().viewers, 2);
  now += 1;
  assert.equal(tracker.count().viewers, 0);
});

test("invalid or empty session ids never inflate the count", () => {
  const tracker = new ViewerTracker();
  assert.equal(tracker.heartbeat("").ok, false);
  assert.equal(tracker.heartbeat("short").ok, false);
  assert.equal(tracker.heartbeat("<script>bad-session</script>").ok, false);
  assert.equal(tracker.count().viewers, 0);
});
