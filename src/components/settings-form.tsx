"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { saveSettingsAction, testLlmAction, type ActionState } from "@/app/actions";
import type { LlmPublicState, Provider } from "@/lib/llm";

const initial: ActionState = {};

const DEFAULTS: Record<Exclude<Provider, "mock">, { model: string; baseUrl: string }> = {
  anthropic: { model: "claude-sonnet-4-5", baseUrl: "https://api.anthropic.com/v1" },
  openai: { model: "gpt-4.1", baseUrl: "https://api.openai.com/v1" },
  openrouter: { model: "anthropic/claude-sonnet-4.5", baseUrl: "https://openrouter.ai/api/v1" },
  ollama: { model: "llama3.2", baseUrl: "http://localhost:11434/v1" },
};

const PROVIDERS: Array<{ value: Provider; label: string; hint: string }> = [
  { value: "anthropic", label: "Anthropic", hint: "Claude models. Best default for character work." },
  { value: "openai", label: "OpenAI", hint: "GPT models through the standard chat API." },
  { value: "openrouter", label: "OpenRouter", hint: "One key for many models." },
  { value: "ollama", label: "Ollama", hint: "Local models — no key, runs on your machine." },
  { value: "mock", label: "Demo mode", hint: "No model calls. Answers are drafted from the profile." },
];

export function SettingsForm({ state }: { state: LlmPublicState }) {
  const [saveState, formAction, pending] = useActionState(saveSettingsAction, initial);
  const [provider, setProvider] = useState<Provider>(state.provider);
  const [model, setModel] = useState(state.model === "demo" ? "" : state.model);
  const [baseUrl, setBaseUrl] = useState(state.baseUrl);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const current = provider === "mock" ? null : DEFAULTS[provider];

  function changeProvider(next: Provider) {
    setProvider(next);
    const previousDefault = provider === "mock" ? null : DEFAULTS[provider].model;
    if (!model || model === previousDefault) {
      setModel(next === "mock" ? "" : DEFAULTS[next].model);
    }
    if (next !== "mock" && (!baseUrl || Object.values(DEFAULTS).some((item) => item.baseUrl === baseUrl))) {
      setBaseUrl(DEFAULTS[next].baseUrl);
    }
  }

  async function test() {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testLlmAction();
      setTestResult(result);
    } catch (error) {
      setTestResult({ ok: false, message: error instanceof Error ? error.message : "Test failed." });
    } finally {
      setTesting(false);
    }
  }

  return (
    <form action={formAction} className="space-y-6">
      {saveState.error ? (
        <p className="border-l-2 border-dissent bg-dissent/5 px-4 py-3 text-[14px] text-dissent" role="alert">
          {saveState.error}
        </p>
      ) : null}
      {saveState.ok ? (
        <p className="border-l-2 border-agree bg-agree/5 px-4 py-3 text-[14px] text-agree" role="status">
          {saveState.message}
        </p>
      ) : null}

      <section className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-[15px] font-medium">Model</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">
              The council speaks through this model. Persona extraction uses the same one.
            </p>
          </div>
          <span className={`label ${state.demo ? "!text-brass" : "!text-agree"}`}>
            {state.demo ? "Demo mode" : `Connected · ${state.providerLabel}`}
          </span>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <label className="block">
            <span className="field-label">Provider</span>
            <select
              name="provider"
              value={provider}
              onChange={(event) => changeProvider(event.target.value as Provider)}
              className="field"
            >
              {PROVIDERS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <span className="mt-1.5 block text-[12px] text-muted">
              {PROVIDERS.find((item) => item.value === provider)?.hint}
            </span>
          </label>

          <label className="block">
            <span className="field-label">Model</span>
            <input
              name="model"
              value={model}
              onChange={(event) => setModel(event.target.value)}
              className="field"
              placeholder={current?.model ?? "Not used in demo mode"}
              disabled={provider === "mock"}
            />
          </label>
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <label className="block">
            <span className="field-label">Base URL</span>
            <input
              name="baseUrl"
              value={baseUrl}
              onChange={(event) => setBaseUrl(event.target.value)}
              className="field font-mono text-[13px]"
              placeholder={current?.baseUrl ?? "—"}
              disabled={provider === "mock"}
            />
            <span className="mt-1.5 block text-[12px] text-muted">
              Change this for a proxy, Azure, or a local server.
            </span>
          </label>

          <label className="block">
            <span className="field-label">API key</span>
            <input
              name="apiKey"
              type="password"
              autoComplete="off"
              className="field"
              placeholder={
                provider === "mock"
                  ? "Not used in demo mode"
                  : state.hasKey
                    ? "•••••••• saved — leave blank to keep"
                    : provider === "ollama"
                      ? "Not needed for Ollama"
                      : "sk-…"
              }
              disabled={provider === "mock" || provider === "ollama"}
            />
            <span className="mt-1.5 block text-[12px] text-muted">
              Stored in your local SQLite file. Add <code className="font-mono">APP_SECRET</code> to encrypt it at rest.
            </span>
          </label>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-5">
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? "Saving…" : "Save settings"}
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => void test()} disabled={testing}>
            {testing ? "Testing…" : "Test connection"}
          </button>
          {testResult ? (
            <span className={`text-[13px] ${testResult.ok ? "text-agree" : "text-dissent"}`}>
              {testResult.message}
            </span>
          ) : null}
        </div>
      </section>

      <section className="card p-6">
        <h2 className="text-[15px] font-medium">Demo mode</h2>
        <p className="mt-2 max-w-[72ch] text-[14px] leading-relaxed text-muted">
          With no key configured, Councils still runs end to end: persona extraction falls back to
          simple heuristics, and council replies are drafted from each persona&apos;s recorded beliefs.
          It is enough to feel the shape of the product, not enough to trust the answers. The
          pre-written demo session at{" "}
          <Link href="/s/demo-session" className="text-link">
            /s/demo-session
          </Link>{" "}
          is real copy, not generated.
        </p>
      </section>
    </form>
  );
}
