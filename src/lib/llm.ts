import crypto from "node:crypto";
import { getDb } from "./db";

export type Provider = "anthropic" | "openai" | "openrouter" | "ollama" | "mock";

export interface LlmConfig {
  provider: Provider;
  model: string;
  apiKey: string;
  baseUrl: string;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export class LlmError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

const PROVIDER_DEFAULTS: Record<Provider, { model: string; baseUrl: string; needsKey: boolean }> = {
  anthropic: { model: "claude-sonnet-4-5", baseUrl: "https://api.anthropic.com/v1", needsKey: true },
  openai: { model: "gpt-4.1", baseUrl: "https://api.openai.com/v1", needsKey: true },
  openrouter: { model: "anthropic/claude-sonnet-4.5", baseUrl: "https://openrouter.ai/api/v1", needsKey: true },
  ollama: { model: "llama3.2", baseUrl: "http://localhost:11434/v1", needsKey: false },
  mock: { model: "demo", baseUrl: "", needsKey: false },
};

const PROVIDER_LABELS: Record<Provider, string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  openrouter: "OpenRouter",
  ollama: "Ollama (local)",
  mock: "Demo mode",
};

export function providerLabel(provider: Provider): string {
  return PROVIDER_LABELS[provider];
}

interface StoredSettings {
  provider?: Provider;
  model?: string;
  apiKey?: string;
  baseUrl?: string;
}

function getRawSetting(key: string): string | null {
  const row = getDb().prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setSetting(key: string, value: string): void {
  getDb()
    .prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
    .run(key, value);
}

function secretKey(): Buffer | null {
  const secret = process.env.APP_SECRET;
  if (!secret) return null;
  return crypto.createHash("sha256").update(secret).digest();
}

function encodeSecret(value: string): string {
  if (!value) return "";
  const key = secretKey();
  if (!key) return `plain:${value}`;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

function decodeSecret(value: string): string {
  if (!value) return "";
  if (value.startsWith("plain:")) return value.slice(6);
  if (!value.startsWith("enc:")) return value;
  const key = secretKey();
  if (!key) return "";
  try {
    const [, iv64, tag64, data64] = value.split(":");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(iv64, "base64"));
    decipher.setAuthTag(Buffer.from(tag64, "base64"));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(data64, "base64")), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    return "";
  }
}

function readStored(): StoredSettings {
  const raw = getRawSetting("llm");
  if (!raw) return {};
  try {
    return JSON.parse(raw) as StoredSettings;
  } catch {
    return {};
  }
}

function envConfig(): Partial<LlmConfig> {
  const provider = (process.env.LLM_PROVIDER as Provider | undefined) ?? undefined;
  return {
    provider,
    model: process.env.LLM_MODEL,
    apiKey: process.env.LLM_API_KEY,
    baseUrl: process.env.LLM_BASE_URL,
  };
}

export function getLlmConfig(): LlmConfig {
  const stored = readStored();
  const env = envConfig();

  let provider = (stored.provider || env.provider || "mock") as Provider;
  if (!PROVIDER_DEFAULTS[provider]) provider = "mock";

  const storedKey = stored.apiKey ? decodeSecret(stored.apiKey) : "";
  let apiKey = storedKey || env.apiKey || "";
  if (!apiKey) {
    if (provider === "anthropic") apiKey = process.env.ANTHROPIC_API_KEY ?? "";
    if (provider === "openai") apiKey = process.env.OPENAI_API_KEY ?? "";
    if (provider === "openrouter") apiKey = process.env.OPENROUTER_API_KEY ?? "";
  }
  if (!apiKey && provider === "openai") apiKey = process.env.OPENAI_API_KEY ?? "";

  const defaults = PROVIDER_DEFAULTS[provider];
  const baseUrl = (stored.baseUrl || env.baseUrl || defaults.baseUrl).replace(/\/+$/, "");
  const model = stored.model || env.model || defaults.model;

  if (defaults.needsKey && !apiKey) {
    return { provider: "mock", model: "demo", apiKey: "", baseUrl: "" };
  }
  if (provider === "mock") {
    return { provider: "mock", model: "demo", apiKey: "", baseUrl: "" };
  }
  return { provider, model, apiKey, baseUrl };
}

export function isDemoMode(): boolean {
  return getLlmConfig().provider === "mock";
}

export interface LlmPublicState {
  provider: Provider;
  providerLabel: string;
  model: string;
  baseUrl: string;
  hasKey: boolean;
  demo: boolean;
}

export function getLlmPublicState(): LlmPublicState {
  const config = getLlmConfig();
  return {
    provider: config.provider,
    providerLabel: providerLabel(config.provider),
    model: config.model,
    baseUrl: config.baseUrl,
    hasKey: Boolean(config.apiKey),
    demo: config.provider === "mock",
  };
}

export function saveLlmSettings(input: { provider: Provider; model: string; apiKey?: string; baseUrl?: string }): void {
  const current = readStored();
  const apiKey = input.apiKey?.trim() ? encodeSecret(input.apiKey.trim()) : (current.apiKey ?? "");
  const payload: StoredSettings = {
    provider: input.provider,
    model: input.model.trim(),
    baseUrl: input.baseUrl?.trim() ?? "",
    apiKey,
  };
  setSetting("llm", JSON.stringify(payload));
}

export function clearApiKey(): void {
  const current = readStored();
  setSetting("llm", JSON.stringify({ ...current, apiKey: "" }));
}

async function parseError(response: Response): Promise<LlmError> {
  const text = await response.text().catch(() => "");
  let message = text.slice(0, 400);
  try {
    const json = JSON.parse(text) as { error?: { message?: string } | string };
    if (typeof json.error === "string") message = json.error;
    else if (json.error?.message) message = json.error.message;
  } catch {
    // keep raw text
  }
  return new LlmError(message || `Request failed with status ${response.status}`, response.status);
}

function openAiBody(config: LlmConfig, messages: ChatMessage[], stream: boolean, temperature: number, maxTokens: number) {
  return {
    model: config.model,
    messages,
    temperature,
    max_tokens: maxTokens,
    stream,
  };
}

function anthropicBody(config: LlmConfig, messages: ChatMessage[], stream: boolean, temperature: number, maxTokens: number) {
  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  const rest = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({ role: m.role, content: m.content }));
  return {
    model: config.model,
    max_tokens: maxTokens,
    temperature,
    system: system || undefined,
    messages: rest,
    stream,
  };
}

async function request(config: LlmConfig, messages: ChatMessage[], stream: boolean, temperature: number, maxTokens: number): Promise<Response> {
  const isAnthropic = config.provider === "anthropic";
  const url = isAnthropic ? `${config.baseUrl}/messages` : `${config.baseUrl}/chat/completions`;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (isAnthropic) {
    headers["x-api-key"] = config.apiKey;
    headers["anthropic-version"] = "2023-06-01";
  } else if (config.apiKey) {
    headers.Authorization = `Bearer ${config.apiKey}`;
  }
  if (config.provider === "openrouter") {
    headers["HTTP-Referer"] = process.env.APP_URL || "http://localhost:3000";
    headers["X-Title"] = "Councils";
  }

  const body = isAnthropic
    ? anthropicBody(config, messages, stream, temperature, maxTokens)
    : openAiBody(config, messages, stream, temperature, maxTokens);

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });
  if (!response.ok) throw await parseError(response);
  return response;
}

export async function chatComplete(
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number; config?: LlmConfig } = {},
): Promise<string> {
  const config = options.config ?? getLlmConfig();
  if (config.provider === "mock") throw new LlmError("Demo mode does not call a model.");
  const temperature = options.temperature ?? 0.7;
  const maxTokens = options.maxTokens ?? 1200;
  const response = await request(config, messages, false, temperature, maxTokens);
  const json = (await response.json()) as Record<string, unknown>;

  if (config.provider === "anthropic") {
    const content = json.content as Array<{ type: string; text?: string }> | undefined;
    return content?.filter((part) => part.type === "text").map((part) => part.text ?? "").join("") ?? "";
  }
  const choices = json.choices as Array<{ message?: { content?: string } }> | undefined;
  return choices?.[0]?.message?.content ?? "";
}

export async function* chatStream(
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number; config?: LlmConfig; signal?: AbortSignal } = {},
): AsyncGenerator<string> {
  const config = options.config ?? getLlmConfig();
  if (config.provider === "mock") throw new LlmError("Demo mode does not call a model.");
  const temperature = options.temperature ?? 0.7;
  const maxTokens = options.maxTokens ?? 1200;

  const isAnthropic = config.provider === "anthropic";
  const url = isAnthropic ? `${config.baseUrl}/messages` : `${config.baseUrl}/chat/completions`;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (isAnthropic) {
    headers["x-api-key"] = config.apiKey;
    headers["anthropic-version"] = "2023-06-01";
  } else if (config.apiKey) {
    headers.Authorization = `Bearer ${config.apiKey}`;
  }

  const body = isAnthropic
    ? anthropicBody(config, messages, true, temperature, maxTokens)
    : openAiBody(config, messages, true, temperature, maxTokens);

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: options.signal ?? AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw await parseError(response);
  if (!response.body) throw new LlmError("The model returned an empty stream.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      let event: Record<string, unknown>;
      try {
        event = JSON.parse(data) as Record<string, unknown>;
      } catch {
        continue;
      }
      if (isAnthropic) {
        if (event.type === "content_block_delta") {
          const delta = event.delta as { type?: string; text?: string } | undefined;
          if (delta?.text) yield delta.text;
        }
        if (event.type === "error") {
          const err = event.error as { message?: string } | undefined;
          throw new LlmError(err?.message ?? "The model stream failed.");
        }
      } else {
        const choices = event.choices as Array<{ delta?: { content?: string } }> | undefined;
        const text = choices?.[0]?.delta?.content;
        if (text) yield text;
        if (event.error) {
          const err = event.error as { message?: string };
          throw new LlmError(err.message ?? "The model stream failed.");
        }
      }
    }
  }
}

export async function testLlmConnection(): Promise<{ ok: boolean; message: string }> {
  const config = getLlmConfig();
  if (config.provider === "mock") {
    return { ok: true, message: "Demo mode is on — no model key is configured." };
  }
  try {
    const text = await chatComplete([{ role: "user", content: "Reply with the single word: ready." }], {
      maxTokens: 20,
      temperature: 0,
      config,
    });
    return { ok: true, message: `Connected to ${providerLabel(config.provider)} (${config.model}). Reply: ${text.trim().slice(0, 60)}` };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Unknown error" };
  }
}
