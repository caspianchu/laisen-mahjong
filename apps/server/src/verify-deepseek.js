import { DeepSeekProvider } from "../../../packages/model-adapters/src/index.js";

if (!process.env.DEEPSEEK_API_KEY) {
  console.error("DEEPSEEK_API_KEY is not set; live verification was not attempted.");
  process.exitCode = 2;
} else {
  const provider = new DeepSeekProvider();
  const decision = await provider.decide({ protocolVersion: 1, seat: 0, turn: 0, hand: [0, 1, 2, 9, 10, 11, 18, 19, 20, 27, 28, 29, 33, 33], legalActions: [{ type: "discard", tiles: [0, 1, 2, 9, 10, 11, 18, 19, 20, 27, 28, 29, 33] }] });
  console.log(JSON.stringify({ provider: provider.id, model: provider.model, validDecision: decision.type === "discard" && Number.isInteger(decision.tile), decision }, null, 2));
}
