import { MahjongMatch } from "../../../packages/game-engine/src/index.js";

const seed = Number(process.argv[2] || 20260716);
const match = new MahjongMatch({ seed });
const state = match.run();
console.log(JSON.stringify({ seed, turns: state.turn, status: state.status, rankings: state.rankings }, null, 2));
