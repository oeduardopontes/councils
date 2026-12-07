"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { startSessionAction } from "@/app/actions";

export function StartSessionForm({ councilId }: { councilId: string }) {
  const router = useRouter();
  const [question, setQuestion] = useState("");
  const [context, setContext] = useState("");
  const [contextOpen, setContextOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const result = await startSessionAction(councilId, question, context);
      if (result.error || !result.sessionId) throw new Error(result.error ?? "Could not open the session.");
      router.push(`/sessions/${result.sessionId}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not open the session.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="border border-line bg-surface p-5 md:p-6">
      <label className="label" htmlFor="question">
        Ask the table
      </label>
      <textarea
        id="question"
        value={question}
        onChange={(event) => setQuestion(event.target.value)}
        rows={3}
        maxLength={4000}
        placeholder="What are you actually deciding?"
        className="mt-3 w-full resize-none bg-transparent font-serif text-[24px] leading-[1.3] tracking-[-0.01em] outline-none placeholder:text-muted md:text-[26px]"
      />

      {contextOpen ? (
        <textarea
          value={context}
          onChange={(event) => setContext(event.target.value)}
          rows={2}
          maxLength={4000}
          placeholder="Context the council should know: numbers, constraints, what you have already tried."
          className="mt-2 w-full resize-y border-t border-line bg-transparent pt-3 text-[14px] leading-relaxed outline-none placeholder:text-muted"
        />
      ) : null}

      {error ? <p className="mt-3 text-[13px] text-dissent">{error}</p> : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <button
          type="button"
          onClick={() => setContextOpen((open) => !open)}
          className="label transition-colors hover:text-ink"
        >
          {contextOpen ? "− Context" : "+ Add context"}
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy || question.trim().length < 8}>
          {busy ? "Opening…" : "Convene →"}
        </button>
      </div>
    </form>
  );
}
