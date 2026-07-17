import { createHash } from "node:crypto";

export const PROMPT_VERSION = "mahjong-public-v1";
export const PUBLIC_SYSTEM_PROMPT = `你是中国大陆四人麻将竞赛 AI。你只能使用请求中提供的己方手牌、公开事件与合法动作。遵守 mainland-competition-v1（144张含八种花牌，花牌公开后墙尾补牌）；不得请求或推断其他席隐藏牌。所有席位统一返回 JSON：{"type":"discard","tile":整数,"summary":"不超过120字的公开策略摘要"}。不要输出私有思维链。`;
export const PROMPT_HASH = createHash("sha256").update(PUBLIC_SYSTEM_PROMPT).digest("hex");
export const FAIRNESS_PARAMETERS = Object.freeze({ temperature:0, timeoutMs:8000, retries:0, contextPolicy:"latest-authority-state", fallback:"deterministic", outputSchema:"discard-v1" });
export function fairnessSnapshot(modelId) { return { modelId, promptVersion:PROMPT_VERSION, promptHash:PROMPT_HASH, prompt:PUBLIC_SYSTEM_PROMPT, parameters:{...FAIRNESS_PARAMETERS}, transportDifferences:"Only provider endpoint, authentication header and model identifier differ." }; }
export function assertUniformFairness(snapshots) { const expected=JSON.stringify({v:PROMPT_VERSION,h:PROMPT_HASH,p:FAIRNESS_PARAMETERS}); for(const item of snapshots){if(JSON.stringify({v:item.promptVersion,h:item.promptHash,p:item.parameters})!==expected) throw new ProviderError("fairness_mismatch",`Fairness mismatch at ${item.modelId}`);} return true; }
export function buildProviderRequest(modelId, context) { return { modelId, systemPrompt:PUBLIC_SYSTEM_PROMPT, promptVersion:PROMPT_VERSION, promptHash:PROMPT_HASH, parameters:{...FAIRNESS_PARAMETERS}, context:structuredClone(context) }; }
export function mockDecisionFromRequest(request) { const hand=request.context.hand; const counts=new Map(); for(const tile of hand) counts.set(tile,(counts.get(tile)||0)+1); const tile=[...hand].sort((a,b)=>(counts.get(a)===1?0:1)-(counts.get(b)===1?0:1)||b-a)[0]; return {type:"discard",tile,summary:`${request.modelId} mock protocol decision`}; }

export class ProviderError extends Error {
  constructor(code, message, detail = {}) {
    super(message);
    this.name = "ProviderError";
    this.code = code;
    this.detail = detail;
  }
}

export class MockProvider {
  constructor({ id = "mock" } = {}) {
    this.id = id;
    this.kind = "mock";
    this.requests = [];
  }
  async decide(context) { const request=buildProviderRequest(this.id,context); this.requests.push(request); return mockDecisionFromRequest(request); }
}

export class DeepSeekProvider {
  constructor({
    apiKey = process.env.DEEPSEEK_API_KEY,
    baseUrl = process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
    model = process.env.DEEPSEEK_MODEL || "deepseek-chat",
    fetchImpl = globalThis.fetch
  } = {}) {
    if (!apiKey) throw new ProviderError("missing_api_key", "DEEPSEEK_API_KEY is required");
    this.id = "deepseek";
    this.kind = "remote";
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.model = model;
    this.fetch = fetchImpl;
  }

  async decide(context, { signal } = {}) {
    let response;
    try {
      response = await this.fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        signal,
        headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({
          model: this.model,
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: PUBLIC_SYSTEM_PROMPT },
            { role: "user", content: JSON.stringify(context) }
          ]
        })
      });
    } catch (error) {
      if (error.name === "AbortError") throw new ProviderError("timeout", "provider request timed out");
      throw new ProviderError("network_error", error.message);
    }
    if (!response.ok) {
      const code = response.status === 429 ? "rate_limited" : "http_error";
      throw new ProviderError(code, `provider returned HTTP ${response.status}`, { status: response.status });
    }
    let payload;
    try {
      payload = await response.json();
      const content = payload.choices?.[0]?.message?.content;
      if (typeof content !== "string") throw new Error("missing choices[0].message.content");
      const normalized = content.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
      const decision = JSON.parse(normalized);
      return { type: decision.type, tile: decision.tile, summary: String(decision.summary || "").slice(0, 120) };
    } catch (error) {
      throw new ProviderError("invalid_json", `invalid provider response: ${error.message}`);
    }
  }
}

export function createProvider(name, options = {}) {
  if (!name || name === "mock") return new MockProvider(options);
  if (name === "deepseek") return new DeepSeekProvider(options);
  throw new ProviderError("unknown_provider", `Unknown provider: ${name}`);
}

export function providersFromEnv(env = process.env) {
  const requested = (env.MAHJONG_PROVIDERS || "mock,mock,mock,mock").split(",").map((name) => name.trim().toLowerCase());
  if (requested.length !== 4) throw new ProviderError("invalid_config", "MAHJONG_PROVIDERS must contain four comma-separated providers");
  return requested.map((name, seat) => {
    try {
      return createProvider(name, { id: `${name}-${seat}`, apiKey: env.DEEPSEEK_API_KEY, baseUrl: env.DEEPSEEK_BASE_URL, model: env.DEEPSEEK_MODEL });
    } catch (error) {
      if (error.code !== "missing_api_key") throw error;
      return new MockProvider({ id: `mock-fallback-${seat}` });
    }
  });
}
