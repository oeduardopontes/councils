"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { createCouncilAction, type ActionState } from "@/app/actions";
import { Seal } from "@/components/brand";
import { SealStack } from "@/components/persona-card";
import type { Persona } from "@/lib/types";

const initial: ActionState = {};

export function NewCouncilForm({
  personas,
  preselected,
}: {
  personas: Persona[];
  preselected?: string;
}) {
  const [state, formAction, pending] = useActionState(createCouncilAction, initial);
  const [selected, setSelected] = useState<string[]>(preselected ? [preselected] : []);
  const [name, setName] = useState("");

  function toggle(id: string) {
    setSelected((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      if (current.length >= 6) return current;
      return [...current, id];
    });
  }

  const chosen = personas.filter((persona) => selected.includes(persona.id));

  return (
    <form action={formAction} className="mt-10 grid gap-12 lg:grid-cols-[1fr_320px]">
      <div>
        {state.error ? (
          <p className="mb-6 border-l-2 border-dissent bg-dissent/5 px-4 py-3 text-[14px] text-dissent" role="alert">
            {state.error}
          </p>
        ) : null}

        <section>
          <div className="mb-6 flex items-baseline gap-4 border-t border-line pt-4">
            <span className="label">01</span>
            <h2 className="text-[15px] font-medium">Name the table</h2>
          </div>
          <div className="grid gap-5">
            <label className="block">
              <span className="field-label">Council name</span>
              <input
                name="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="field"
                placeholder="e.g. The Long View"
                required
                autoFocus
              />
            </label>
            <label className="block">
              <span className="field-label">What is this table for?</span>
              <textarea
                name="description"
                rows={2}
                className="field resize-y"
                placeholder="A sentence you will understand in six months."
              />
            </label>
          </div>
        </section>

        <section className="mt-12">
          <div className="mb-3 flex items-baseline justify-between gap-4 border-t border-line pt-4">
            <div className="flex items-baseline gap-4">
              <span className="label">02</span>
              <h2 className="text-[15px] font-medium">Choose the seats</h2>
            </div>
            <span className={`label ${selected.length >= 3 ? "!text-ink" : ""}`}>{selected.length} of 6</span>
          </div>
          <p className="mb-5 text-[14px] text-muted">
            Three is the minimum. Six is the most a table can hold before it becomes a panel.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            {personas.map((persona) => {
              const active = selected.includes(persona.id);
              return (
                <button
                  key={persona.id}
                  type="button"
                  onClick={() => toggle(persona.id)}
                  aria-pressed={active}
                  className={`flex items-start gap-3.5 border p-4 text-left transition-colors ${
                    active ? "border-ink bg-surface" : "border-line bg-transparent hover:border-line-strong"
                  }`}
                >
                  <Seal name={persona.name} accent={persona.accent} size={42} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-[14px] font-medium">{persona.name}</span>
                      <span
                        className={`grid size-4 shrink-0 place-items-center rounded-full border text-[9px] ${
                          active ? "border-ink bg-ink text-paper" : "border-line-strong text-transparent"
                        }`}
                        aria-hidden="true"
                      >
                        ✓
                      </span>
                    </span>
                    <span className="mt-0.5 block truncate text-[12px] text-muted">{persona.headline}</span>
                    <span className="mt-2 block line-clamp-2 text-[12px] leading-snug text-ink-soft">
                      {persona.oneLiner}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {selected.map((id) => (
            <input key={id} type="hidden" name="personaIds" value={id} />
          ))}

          <p className="mt-5 text-[13px] text-muted">
            Missing someone?{" "}
            <Link href="/personas/new" className="text-link">
              Build a persona
            </Link>{" "}
            first, then come back.
          </p>
        </section>
      </div>

      <aside className="self-start border border-line bg-surface p-6 lg:sticky lg:top-24">
        <p className="label">The table</p>
        <p className="mt-3 font-serif text-[26px] leading-tight">{name || "Untitled council"}</p>

        <div className="mt-5 border-t border-line pt-4">
          {chosen.length === 0 ? (
            <p className="text-[13px] leading-relaxed text-muted">
              No seats chosen. Pick at least three people from the library.
            </p>
          ) : (
            <>
              <div className="mb-4">
                <SealStack personas={chosen} />
              </div>
              <ul className="space-y-2">
                {chosen.map((persona) => (
                  <li key={persona.id} className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-[13px]">{persona.name}</span>
                    <button
                      type="button"
                      className="shrink-0 font-mono text-[12px] uppercase tracking-[0.1em] text-muted hover:text-dissent"
                      onClick={() => toggle(persona.id)}
                    >
                      remove
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <button
          type="submit"
          className="btn btn-primary mt-6 w-full"
          disabled={pending || selected.length < 3 || !name.trim()}
        >
          {pending ? "Setting the table…" : "Convene the council"}
        </button>
        <p className="mt-3 text-center text-[12px] text-muted">You can change the seats later by starting fresh.</p>
      </aside>
    </form>
  );
}
