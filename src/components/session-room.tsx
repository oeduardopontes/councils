"use client";

import { useEffect, useRef, useState } from "react";
import { askFollowUpAction } from "@/app/actions";
import type { Persona, Synthesis } from "@/lib/types";
import { TurnBlock, type ReplyState, type ReplyView, type TurnData } from "./turn-block";

interface InitialReply {
  personaId: string;
  content: string;
}

interface InitialTurn {
  id: string;
  indexNo: number;
  question: string;
  context: string;
  synthesis: Synthesis | null;
  replies: InitialReply[];
  rebuttals: InitialReply[];
}

interface LiveState {
  turnId: string;
  texts: Record<string, string>;
  states: Record<string, ReplyState>;
  errors: Record<string, string>;
  rebuttalPersonaIds: string[];
  rebuttalTexts: Record<string, string>;
  rebuttalStates: Record<string, ReplyState>;
  rebuttalErrors: Record<string, string>;
  synthesis: Synthesis | null;
  phase: "streaming" | "rebuttal" | "thinking" | "done" | "error";
  synthesisError?: string;
}

function hydrateTurn(turn: InitialTurn, personas: Persona[]): TurnData {
  const replies: ReplyView[] = personas
    .map((persona) => {
      const reply = turn.replies.find((item) => item.personaId === persona.id);
      return {
        persona,
        content: reply?.content ?? "",
        state: (reply ? "done" : "waiting") as ReplyState,
      };
    })
    .filter((reply) => reply.content.length > 0);

  const rebuttals: ReplyView[] = personas
    .map((persona) => {
      const reply = turn.rebuttals.find((item) => item.personaId === persona.id);
      return reply
        ? { persona, content: reply.content, state: "done" as ReplyState }
        : null;
    })
    .filter((reply): reply is ReplyView => Boolean(reply));

  return {
    id: turn.id,
    indexNo: turn.indexNo,
    question: turn.question,
    context: turn.context,
    replies,
    rebuttals,
    synthesis: turn.synthesis,
    synthesisState: turn.synthesis ? "done" : replies.length > 0 ? "error" : "idle",
    synthesisError: replies.length > 0 && !turn.synthesis ? "The synthesis did not finish. Ask again to retry." : undefined,
  };
}

export function SessionRoom({
  sessionId,
  personas,
  initialTurns,
}: {
  sessionId: string;
  personas: Persona[];
  initialTurns: InitialTurn[];
}) {
  const [turns, setTurns] = useState<TurnData[]>(() =>
    initialTurns.map((turn) => hydrateTurn(turn, personas)),
  );
  const [live, setLive] = useState<LiveState | null>(null);
  const [askBusy, setAskBusy] = useState(false);
  const [askError, setAskError] = useState("");
  const [question, setQuestion] = useState("");
  const [context, setContext] = useState("");
  const [contextOpen, setContextOpen] = useState(false);
  const started = useRef(new Set<string>());
  const running = useRef(false);

  async function runTurn(turnId: string) {
    if (running.current) return;
    running.current = true;
    setAskError("");

    const texts: Record<string, string> = {};
    const states: Record<string, ReplyState> = {};
    const errors: Record<string, string> = {};
    const rebuttalTexts: Record<string, string> = {};
    const rebuttalStates: Record<string, ReplyState> = {};
    const rebuttalErrors: Record<string, string> = {};
    personas.forEach((persona) => {
      states[persona.id] = "waiting";
      rebuttalStates[persona.id] = "waiting";
    });
    setLive({
      turnId,
      texts: {},
      states,
      errors: {},
      rebuttalPersonaIds: [],
      rebuttalTexts,
      rebuttalStates,
      rebuttalErrors,
      synthesis: null,
      phase: "streaming",
    });

    let finalSynthesis: Synthesis | null = null;
    let synthesisError = "";

    const handle = (event: Record<string, unknown>) => {
      const type = event.type as string;
      if (type === "persona_start") {
        const personaId = event.personaId as string;
        states[personaId] = "streaming";
        setLive((current) =>
          current ? { ...current, states: { ...current.states, [personaId]: "streaming" } } : current,
        );
      }
      if (type === "persona_delta") {
        const personaId = event.personaId as string;
        const text = event.text as string;
        texts[personaId] = (texts[personaId] ?? "") + text;
        setLive((current) =>
          current
            ? {
                ...current,
                texts: { ...current.texts, [personaId]: texts[personaId] },
                states: { ...current.states, [personaId]: "streaming" },
              }
            : current,
        );
      }
      if (type === "persona_done") {
        const personaId = event.personaId as string;
        states[personaId] = "done";
        setLive((current) =>
          current ? { ...current, states: { ...current.states, [personaId]: "done" } } : current,
        );
      }
      if (type === "persona_error") {
        const personaId = event.personaId as string;
        const message = event.message as string;
        states[personaId] = "error";
        errors[personaId] = message;
        setLive((current) =>
          current
            ? {
                ...current,
                states: { ...current.states, [personaId]: "error" },
                errors: { ...current.errors, [personaId]: message },
              }
            : current,
        );
      }
      if (type === "rebuttal_start") {
        const personaIds = (event.personaIds as string[] | undefined) ?? [];
        setLive((current) =>
          current
            ? {
                ...current,
                phase: "rebuttal",
                rebuttalPersonaIds: personaIds,
                rebuttalStates: Object.fromEntries(personaIds.map((id) => [id, "waiting" as ReplyState])),
              }
            : current,
        );
      }
      if (type === "rebuttal_persona_start") {
        const personaId = event.personaId as string;
        rebuttalStates[personaId] = "streaming";
        setLive((current) =>
          current ? { ...current, rebuttalStates: { ...current.rebuttalStates, [personaId]: "streaming" } } : current,
        );
      }
      if (type === "rebuttal_delta") {
        const personaId = event.personaId as string;
        const text = event.text as string;
        rebuttalTexts[personaId] = (rebuttalTexts[personaId] ?? "") + text;
        setLive((current) =>
          current
            ? {
                ...current,
                rebuttalTexts: { ...current.rebuttalTexts, [personaId]: rebuttalTexts[personaId] },
                rebuttalStates: { ...current.rebuttalStates, [personaId]: "streaming" },
              }
            : current,
        );
      }
      if (type === "rebuttal_done") {
        const personaId = event.personaId as string;
        rebuttalStates[personaId] = "done";
        setLive((current) =>
          current ? { ...current, rebuttalStates: { ...current.rebuttalStates, [personaId]: "done" } } : current,
        );
      }
      if (type === "rebuttal_error") {
        const personaId = event.personaId as string;
        const message = event.message as string;
        rebuttalStates[personaId] = "error";
        rebuttalErrors[personaId] = message;
        setLive((current) =>
          current
            ? {
                ...current,
                rebuttalStates: { ...current.rebuttalStates, [personaId]: "error" },
                rebuttalErrors: { ...current.rebuttalErrors, [personaId]: message },
              }
            : current,
        );
      }
      if (type === "synthesis_start") {
        setLive((current) => (current ? { ...current, phase: "thinking" } : current));
      }
      if (type === "done") {
        finalSynthesis = event.synthesis as Synthesis;
        setLive((current) =>
          current ? { ...current, phase: "done", synthesis: finalSynthesis } : current,
        );
      }
      if (type === "synthesis_error") {
        synthesisError = event.message as string;
        setLive((current) =>
          current ? { ...current, phase: "error", synthesisError } : current,
        );
      }
    };

    try {
      const response = await fetch(`/api/turns/${turnId}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error ?? `The council could not start (${response.status}).`);
      }
      if (!response.body) throw new Error("The council returned an empty stream.");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newline = buffer.indexOf("\n");
        while (newline >= 0) {
          const line = buffer.slice(0, newline).trim();
          buffer = buffer.slice(newline + 1);
          if (line) {
            try {
              handle(JSON.parse(line) as Record<string, unknown>);
            } catch {
              // ignore malformed keep-alive lines
            }
          }
          newline = buffer.indexOf("\n");
        }
      }
      if (buffer.trim()) {
        try {
          handle(JSON.parse(buffer) as Record<string, unknown>);
        } catch {
          // ignore
        }
      }

      setTurns((current) =>
        current.map((turn) => {
          if (turn.id !== turnId) return turn;
          const replies: ReplyView[] = personas
            .map((persona) => ({
              persona,
              content: texts[persona.id] ?? "",
              state: "done" as ReplyState,
            }))
            .filter((reply) => reply.content.length > 0);
          const rebuttals: ReplyView[] = personas
            .map((persona) => ({
              persona,
              content: rebuttalTexts[persona.id] ?? "",
              state: "done" as ReplyState,
            }))
            .filter((reply) => reply.content.length > 0);
          return {
            ...turn,
            replies,
            rebuttals,
            synthesis: finalSynthesis,
            synthesisState: finalSynthesis ? "done" : "error",
            synthesisError: finalSynthesis ? undefined : synthesisError || "The synthesis did not finish.",
          };
        }),
      );
      setLive(null);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "The council stopped.";
      setAskError(message);
      setLive((current) =>
        current ? { ...current, phase: "error", synthesisError: message } : current,
      );
    } finally {
      running.current = false;
    }
  }

  useEffect(() => {
    const pending = initialTurns[initialTurns.length - 1];
    if (!pending) return;
    if (pending.replies.length === 0 && !pending.synthesis && !started.current.has(pending.id)) {
      started.current.add(pending.id);
      void runTurn(pending.id);
    }
    // Only on mount: pending turns are started once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function ask(event: React.FormEvent) {
    event.preventDefault();
    if (askBusy || live) return;
    const clean = question.trim();
    if (clean.length < 3) return;
    setAskBusy(true);
    setAskError("");
    try {
      const result = await askFollowUpAction(sessionId, clean, context);
      if (result.error || !result.turnId) throw new Error(result.error ?? "Could not add the question.");
      const turnId = result.turnId;
      setTurns((current) => [
        ...current,
        {
          id: turnId,
          indexNo: current.length,
          question: clean,
          context,
          replies: personas.map((persona) => ({
            persona,
            content: "",
            state: "waiting" as ReplyState,
          })),
          rebuttals: [],
          synthesis: null,
          synthesisState: "idle",
        },
      ]);
      setQuestion("");
      started.current.add(turnId);
      setAskBusy(false);
      void runTurn(turnId);
      window.setTimeout(() => {
        document.getElementById("session-thread")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    } catch (caught) {
      setAskError(caught instanceof Error ? caught.message : "Could not add the question.");
      setAskBusy(false);
    }
  }

  function withLive(turn: TurnData): TurnData {
    if (!live || live.turnId !== turn.id) return turn;
    const replies: ReplyView[] = personas.map((persona) => ({
      persona,
      content: live.texts[persona.id] ?? "",
      state: live.states[persona.id] ?? "waiting",
      error: live.errors[persona.id],
    }));
    const rebuttals: ReplyView[] =
      live.phase === "streaming"
        ? turn.rebuttals
        : live.rebuttalPersonaIds.map((id) => {
            const persona = personas.find((item) => item.id === id)!;
            return {
              persona,
              content: live.rebuttalTexts[id] ?? "",
              state: live.rebuttalStates[id] ?? "waiting",
              error: live.rebuttalErrors[id],
            };
          });
    return {
      ...turn,
      replies,
      rebuttals,
      synthesis: live.synthesis ?? turn.synthesis,
      synthesisState:
        live.phase === "rebuttal"
          ? "rebuttal"
          : live.phase === "thinking"
            ? "thinking"
            : live.phase === "error"
              ? "error"
              : live.synthesis
                ? "done"
                : "idle",
      synthesisError: live.synthesisError,
    };
  }

  const busy = Boolean(live) || askBusy;

  return (
    <div>
      {askError ? (
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3 border-l-2 border-dissent bg-dissent/5 px-4 py-3">
          <p className="text-[14px] text-dissent">{askError}</p>
          {live ? (
            <button
              type="button"
              className="label !text-dissent hover:underline"
              onClick={() => void runTurn(live.turnId)}
            >
              Try again
            </button>
          ) : null}
        </div>
      ) : null}

      <div id="session-thread" className="scroll-mt-24">
        {turns.length === 0 ? (
          <div className="border border-dashed border-line-strong px-6 py-14 text-center">
            <p className="font-serif text-[30px]">The table is quiet.</p>
            <p className="mx-auto mt-2 max-w-[44ch] text-[14px] leading-relaxed text-muted">
              Put the decision on the table. Every councillor answers alone, hears the room, and gets
              one rebuttal. Then the clerk maps it.
            </p>
          </div>
        ) : (
          <div className="space-y-12">
            {turns.map((turn) => (
              <TurnBlock key={turn.id} turn={withLive(turn)} />
            ))}
          </div>
        )}
      </div>

      <form onSubmit={ask} className="mt-12 border-t border-line pt-8">
        <label className="label" htmlFor="follow-up">
          {turns.length === 0 ? "Ask the table" : "Continue the session"}
        </label>
        <textarea
          id="follow-up"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          rows={2}
          maxLength={4000}
          disabled={busy}
          placeholder={turns.length === 0 ? "What are you actually deciding?" : "Push back, add a constraint, or ask what they would do next."}
          className="mt-3 w-full resize-none border-b border-line bg-transparent pb-3 font-serif text-[22px] leading-snug tracking-[-0.01em] outline-none transition-colors placeholder:text-muted focus:border-ink disabled:opacity-50"
        />
        {contextOpen ? (
          <textarea
            value={context}
            onChange={(event) => setContext(event.target.value)}
            rows={2}
            maxLength={4000}
            disabled={busy}
            placeholder="Context: numbers, constraints, what you have already tried."
            className="mt-3 w-full resize-y border border-line bg-surface p-3 text-[14px] leading-relaxed outline-none placeholder:text-muted"
          />
        ) : null}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setContextOpen((open) => !open)}
            className="label transition-colors hover:text-ink"
          >
            {contextOpen ? "− Context" : "+ Add context"}
          </button>
          <div className="flex items-center gap-4">
            {busy ? <span className="label animate-pulse">The council is in session…</span> : null}
            <button type="submit" className="btn btn-primary" disabled={busy || question.trim().length < 3}>
              {askBusy ? "Adding…" : "Ask →"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
