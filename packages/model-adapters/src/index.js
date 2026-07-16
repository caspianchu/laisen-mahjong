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
  }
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
            { role: "system", content: "You are a mahjong agent. Return JSON only: {\"type\":\"discard\",\"tile\":number,\"summary\":\"short public strategy\"}. Never request hidden opponents' hands." },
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
