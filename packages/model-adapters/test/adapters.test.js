import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { assertUniformFairness, DeepSeekProvider, fairnessSnapshot, MockProvider, PROMPT_HASH, ProviderError, providersFromEnv } from "../src/index.js";

async function fakeApi(handler) {
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { baseUrl: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((resolve) => server.close(resolve)) };
}

test("DeepSeek adapter executes the OpenAI-compatible HTTP contract without leaking hidden hands", async (context) => {
  let requestBody;
  let authorization;
  const api = await fakeApi(async (request, response) => {
    authorization = request.headers.authorization;
    let raw = "";
    for await (const chunk of request) raw += chunk;
    requestBody = JSON.parse(raw);
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ choices: [{ message: { content: '{"type":"discard","tile":27,"summary":"先打孤张字牌"}' } }] }));
  });
  context.after(api.close);
  const provider = new DeepSeekProvider({ apiKey: "test-secret", baseUrl: api.baseUrl, model: "deepseek-chat" });
  const ownView = { protocolVersion: 1, seat: 0, turn: 3, hand: [1, 2, 27], legalActions: [{ type: "discard", tiles: [1, 2, 27] }] };
  const decision = await provider.decide(ownView);
  assert.deepEqual(decision, { type: "discard", tile: 27, summary: "先打孤张字牌" });
  assert.equal(authorization, "Bearer test-secret");
  assert.equal(requestBody.model, "deepseek-chat");
  assert.equal(requestBody.messages[1].content, JSON.stringify(ownView));
  assert.equal(requestBody.messages[1].content.includes("opponents"), false);
});

test("rate limits and malformed JSON have observable error codes", async (context) => {
  const limited = await fakeApi((_request, response) => response.writeHead(429).end("slow down"));
  context.after(limited.close);
  await assert.rejects(new DeepSeekProvider({ apiKey: "x", baseUrl: limited.baseUrl }).decide({}), (error) => error instanceof ProviderError && error.code === "rate_limited");

  const broken = await fakeApi((_request, response) => {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ choices: [{ message: { content: "not json" } }] }));
  });
  context.after(broken.close);
  await assert.rejects(new DeepSeekProvider({ apiKey: "x", baseUrl: broken.baseUrl }).decide({}), (error) => error.code === "invalid_json");
});

test("configuration falls back every unconfigured remote seat to Mock", () => {
  const providers = providersFromEnv({ MAHJONG_PROVIDERS: "deepseek,mock,deepseek,mock" });
  assert.deepEqual(providers.map((provider) => provider.kind), ["mock", "mock", "mock", "mock"]);
  assert.match(providers[0].id, /fallback/);
});
test("all eight seats share one prompt hash and tampering blocks start",()=>{const seats=Array.from({length:8},(_,i)=>fairnessSnapshot(`model-${i}`));assert.equal(new Set(seats.map(s=>s.promptHash)).size,1);assert.equal(seats[0].promptHash,PROMPT_HASH);assert.equal(assertUniformFairness(seats),true);seats[5].parameters.timeoutMs=1;assert.throws(()=>assertUniformFairness(seats),/model-5/);});
test("Mock provider executes the same versioned request envelope",async()=>{const provider=new MockProvider({id:"mock-a"});const decision=await provider.decide({hand:[0,1,2],legalActions:[{type:"discard",tiles:[0,1,2]}]});assert.equal(decision.type,"discard");assert.equal(provider.requests.length,1);assert.equal(provider.requests[0].promptHash,PROMPT_HASH);assert.equal(provider.requests[0].parameters.temperature,0);});
