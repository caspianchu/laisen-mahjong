# Mahjong Multi-LLM Arena

四名 AI 选手自动对局的麻将观战实验场。当前里程碑是可复现的 Mock AI 单桌 MVP。

## Requirements

- Node.js 20+

## Development

```bash
npm test
npm start
```

打开 <http://localhost:3000> 观看比赛。

## MVP architecture

- `packages/game-engine`: versioned simplified rules, authoritative state machine, deterministic Mock agents and settlement.
- `apps/server`: Node HTTP server that advances the match and validates actions.
- `apps/web`: dependency-free responsive spectator UI.

Completed and in-progress match timelines are atomically persisted to `.data/matches.json`. The spectator UI exposes a history drawer backed by `GET /api/history` and `GET /api/history/:id`; each detail record contains the authority event stream and final settlement for replay.

Viewer presence uses anonymous client-generated session IDs and a strict 60-second heartbeat window; the server deduplicates sessions and never invents viewers. Social capture controls render exportable 9:16 and 16:9 SVG result cards without sending match data to another service.

The browser only renders server snapshots. Each automated decision runs in a disposable worker with a hard timeout; a hung or malformed agent is terminated and replaced by deterministic fallback play. `POST /api/actions` demonstrates the same legality gate used by automated play; rejected actions are appended to the event log. This MVP uses `simple-arena-v1`, a deliberately simplified shape-scoring ruleset rather than full tournament mahjong.

## Model providers

All seats use Mock providers by default. Provider choice is configuration-only:

```bash
MAHJONG_PROVIDERS=deepseek,mock,mock,mock \
DEEPSEEK_API_KEY=... \
npm start
```

Keys are read only from environment variables. Missing DeepSeek credentials automatically select Mock for that seat. Remote agents receive only their own hand and legal discard actions; timeout, rate-limit, malformed JSON and fallback outcomes are recorded as authority events. With a key configured, `npm run verify:deepseek` performs one explicit live decision smoke test.
