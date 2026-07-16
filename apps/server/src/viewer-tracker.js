const SESSION_PATTERN = /^[a-zA-Z0-9_-]{12,80}$/;

export class ViewerTracker {
  constructor({ ttlMs = 60_000, now = () => Date.now() } = {}) {
    this.ttlMs = ttlMs;
    this.now = now;
    this.sessions = new Map();
  }

  heartbeat(sessionId) {
    if (typeof sessionId !== "string" || !SESSION_PATTERN.test(sessionId)) return { ok: false, reason: "invalid_session" };
    this.prune();
    this.sessions.set(sessionId, this.now());
    return { ok: true, viewers: this.sessions.size, windowSeconds: Math.round(this.ttlMs / 1000) };
  }

  count() {
    this.prune();
    return { viewers: this.sessions.size, windowSeconds: Math.round(this.ttlMs / 1000) };
  }

  prune() {
    const cutoff = this.now() - this.ttlMs;
    for (const [sessionId, seenAt] of this.sessions) {
      if (seenAt <= cutoff) this.sessions.delete(sessionId);
    }
  }
}
