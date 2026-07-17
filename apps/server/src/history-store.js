import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

export class HistoryStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.records = [];
    this.writeQueue = Promise.resolve();
  }

  async load() {
    try {
      const content = JSON.parse(await readFile(this.filePath, "utf8"));
      this.records = Array.isArray(content.matches) ? content.matches : [];
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      this.records = [];
    }
    return this;
  }

  list() {
    return this.records
      .map(({ id, roundNumber, seed, rulesVersion, status, createdAt, completedAt, rankings, eventCount }) => ({ id, roundNumber, seed, rulesVersion, status, createdAt, completedAt, rankings, eventCount }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  get(id) {
    return this.records.find((record) => record.id === id) || null;
  }

  upsert(record) {
    const copy = structuredClone(record);
    const index = this.records.findIndex((item) => item.id === copy.id);
    if (index >= 0) this.records[index] = copy;
    else this.records.push(copy);
    this.writeQueue = this.writeQueue.then(() => this.flush());
    return this.writeQueue;
  }

  async flush() {
    await mkdir(dirname(this.filePath), { recursive: true });
    const temporary = `${this.filePath}.${process.pid}.tmp`;
    await writeFile(temporary, `${JSON.stringify({ version: 1, matches: this.records }, null, 2)}\n`, "utf8");
    await rename(temporary, this.filePath);
  }
}

export function historyRecord(match, metadata) {
  const snapshot = match.snapshot();
  return {
    id: metadata.id,
    roundNumber: metadata.roundNumber,
    seed: snapshot.seed,
    rulesVersion: snapshot.rulesVersion,
    status: snapshot.status,
    createdAt: metadata.createdAt,
    completedAt: snapshot.status === "finished" ? (metadata.completedAt ||= new Date().toISOString()) : null,
    players: snapshot.players.map(({ id, name, model, seat, score }) => ({ id, name, model, seat, score })),
    rankings: snapshot.rankings,
    eventCount: match.events.length,
    fairness: metadata.fairness || null,
    events: structuredClone(match.events)
  };
}
