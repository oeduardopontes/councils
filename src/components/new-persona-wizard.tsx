"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { createPersonaAction } from "@/app/actions";
import type { PersonaDraft, SourceKind } from "@/lib/types";
import { emptyDraft } from "@/lib/types";

type Step = "sources" | "review";

interface SourceDraft {
  id: string;
  kind: SourceKind;
  title: string;
  url: string;
  content: string;
}

const KINDS: Array<{ value: SourceKind; label: string }> = [
  { value: "linkedin", label: "LinkedIn" },
  { value: "x", label: "X / thread" },
  { value: "essay", label: "Essay" },
  { value: "transcript", label: "Transcript" },
  { value: "other", label: "Other" },
];

function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

function newSource(index: number, kind: SourceKind = "linkedin"): SourceDraft {
  return {
    id: `s${index}`,
    kind,
    title: kind === "linkedin" ? "LinkedIn profile" : "",
    url: "",
    content: "",
  };
}

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
      {hint ? <span className="mt-1.5 block text-[12px] leading-snug text-muted">{hint}</span> : null}
    </label>
  );
}

function ListArea({
  label,
  values,
  onChange,
  placeholder,
  rows = 4,
}: {
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <Field label={label} hint="One per line.">
      <textarea
        className="field resize-y"
        rows={rows}
        value={values.join("\n")}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value.split("\n"))}
      />
    </Field>
  );
}

export function NewPersonaWizard({ demo }: { demo: boolean }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>("sources");
  const [identity, setIdentity] = useState({ name: "", headline: "", role: "", org: "", location: "" });
  const [sources, setSources] = useState<SourceDraft[]>([newSource(1)]);
  const [draft, setDraft] = useState<PersonaDraft>(emptyDraft());
  const [isDemoDraft, setIsDemoDraft] = useState(demo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [fetching, setFetching] = useState(false);

  const usableSources = sources.filter((source) => source.content.trim().length >= 40);
  const canRead = identity.name.trim().length > 0 && usableSources.length > 0;
  const totalWords = useMemo(
    () => sources.reduce((total, source) => total + countWords(source.content), 0),
    [sources],
  );

  function updateSource(id: string, patch: Partial<SourceDraft>) {
    setSources((current) => current.map((source) => (source.id === id ? { ...source, ...patch } : source)));
  }

  function addSource(kind: SourceKind = "linkedin") {
    if (sources.length >= 12) {
      setError("Twelve sources is the limit for one persona.");
      return;
    }
    const nextIndex = sources.length + 1;
    setSources((current) => [...current, newSource(nextIndex, kind)]);
  }

  function removeSource(id: string) {
    setSources((current) => (current.length === 1 ? current : current.filter((source) => source.id !== id)));
  }

  async function importUrl() {
    const value = urlInput.trim();
    if (!value) return;
    setFetching(true);
    setError("");
    try {
      const response = await fetch("/api/sources/fetch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: value }),
      });
      const json = (await response.json()) as {
        source?: { title: string; text: string; url: string; kind: SourceKind };
        error?: string;
      };
      if (!response.ok || !json.source) throw new Error(json.error ?? "Could not fetch that page.");
      const source = json.source;
      setSources((current) => {
        const index = current.length + 1;
        return [
          ...current,
          {
            id: `s${index}`,
            kind: source.kind,
            title: source.title,
            url: source.url,
            content: source.text,
          },
        ];
      });
      setUrlInput("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not fetch that page.");
    } finally {
      setFetching(false);
    }
  }

  async function readFiles(files: FileList | null) {
    if (!files) return;
    const accepted = Array.from(files).slice(0, 12 - sources.length);
    const loaded: SourceDraft[] = [];
    for (const file of accepted) {
      const text = await file.text();
      loaded.push({
        id: `s${sources.length + loaded.length + 1}`,
        kind: "other",
        title: file.name,
        url: "",
        content: text.slice(0, 60_000),
      });
    }
    if (loaded.length > 0) setSources((current) => [...current, ...loaded]);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function readMaterial() {
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/personas/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...identity,
          sources: usableSources.map(({ id, kind, title, content }) => ({ id, kind, title, content })),
        }),
      });
      const json = (await response.json()) as { draft?: PersonaDraft; demo?: boolean; error?: string };
      if (!response.ok || !json.draft) throw new Error(json.error ?? "The reading failed.");
      setDraft({
        ...json.draft,
        name: json.draft.name || identity.name,
        role: identity.role,
        org: identity.org,
        location: identity.location,
        headline: json.draft.headline || identity.headline,
      });
      setIsDemoDraft(Boolean(json.demo));
      setStep("review");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The reading failed.");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setError("");
    if (!draft.name.trim()) {
      setError("The persona needs a name.");
      return;
    }
    setBusy(true);
    try {
      const cleanDraft: PersonaDraft = {
        ...draft,
        domains: draft.domains.map((value) => value.trim()).filter(Boolean),
        blindSpots: draft.blindSpots.map((value) => value.trim()).filter(Boolean),
        voice: {
          ...draft.voice,
          vocabulary: draft.voice.vocabulary.map((value) => value.trim()).filter(Boolean),
          moves: draft.voice.moves.map((value) => value.trim()).filter(Boolean),
        },
        worldview: {
          beliefs: draft.worldview.beliefs.map((value) => value.trim()).filter(Boolean),
          heuristics: draft.worldview.heuristics.map((value) => value.trim()).filter(Boolean),
          avoids: draft.worldview.avoids.map((value) => value.trim()).filter(Boolean),
        },
        positions: draft.positions.filter((position) => position.claim.trim()),
        quotes: draft.quotes.filter((quote) => quote.text.trim()),
      };

      const result = await createPersonaAction({
        draft: cleanDraft,
        sources: sources.map(({ kind, title, url, content }) => ({ kind, title, url, content })),
      });
      if (result.error || !result.id) throw new Error(result.error ?? "Could not save the persona.");
      router.push(`/personas/${result.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the persona.");
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-[900px]">
      <Link href="/personas" className="label inline-flex min-h-[44px] items-center hover:text-ink">
        ← The library
      </Link>

      <div className="mt-2 flex flex-col gap-6 border-b border-line pb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="label">New persona</p>
          <h1 className="display mt-3 text-[48px] md:text-[58px]">Build a mind.</h1>
          <p className="mt-3 max-w-[54ch] text-[15px] leading-relaxed text-muted">
            Give it their own words. We will read for the beliefs underneath, the moves they repeat,
            and the sentences that prove it.
          </p>
        </div>
        <div className="flex items-center gap-3 font-mono text-[12px] uppercase tracking-[0.12em]">
          <span className={step === "sources" ? "text-ink" : "text-muted"}>01 Sources</span>
          <span className="h-px w-8 bg-line-strong" />
          <span className={step === "review" ? "text-ink" : "text-muted"}>02 Review</span>
        </div>
      </div>

      {error ? (
        <p className="mt-6 border-l-2 border-dissent bg-dissent/5 px-4 py-3 text-[14px] text-dissent" role="alert">
          {error}
        </p>
      ) : null}

      {step === "sources" ? (
        <div className="mt-9">
          <section>
            <div className="mb-6 flex items-baseline gap-4 border-t border-line pt-4">
              <span className="label">01</span>
              <h2 className="text-[15px] font-medium">Who is this?</h2>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Name">
                <input
                  className="field"
                  value={identity.name}
                  onChange={(event) => setIdentity({ ...identity, name: event.target.value })}
                  placeholder="e.g. Ada Lovelace"
                  autoFocus
                />
              </Field>
              <Field label="Headline">
                <input
                  className="field"
                  value={identity.headline}
                  onChange={(event) => setIdentity({ ...identity, headline: event.target.value })}
                  placeholder="e.g. Mathematician · wrote the first algorithm"
                />
              </Field>
            </div>
            <div className="mt-5 grid gap-5 sm:grid-cols-3">
              <Field label="Role">
                <input
                  className="field"
                  value={identity.role}
                  onChange={(event) => setIdentity({ ...identity, role: event.target.value })}
                  placeholder="Operator, writer…"
                />
              </Field>
              <Field label="Organization">
                <input
                  className="field"
                  value={identity.org}
                  onChange={(event) => setIdentity({ ...identity, org: event.target.value })}
                  placeholder="Company or era"
                />
              </Field>
              <Field label="Location">
                <input
                  className="field"
                  value={identity.location}
                  onChange={(event) => setIdentity({ ...identity, location: event.target.value })}
                  placeholder="City"
                />
              </Field>
            </div>
          </section>

          <section className="mt-12">
            <div className="mb-4 flex items-baseline justify-between gap-4 border-t border-line pt-4">
              <div className="flex items-baseline gap-4">
                <span className="label">02</span>
                <h2 className="text-[15px] font-medium">Their own words</h2>
              </div>
              <span className="label">{totalWords.toLocaleString()} words</span>
            </div>
            <p className="mb-5 max-w-[62ch] text-[14px] leading-relaxed text-muted">
              Paste profile text, posts, essays, or talk transcripts. More range is better than more
              volume: three different pieces beat one long one.
            </p>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                className="field"
                value={urlInput}
                onChange={(event) => setUrlInput(event.target.value)}
                placeholder="https://example.com/an-essay"
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void importUrl();
                  }
                }}
              />
              <button type="button" className="btn btn-quiet shrink-0" onClick={() => void importUrl()} disabled={fetching}>
                {fetching ? "Fetching…" : "Fetch page"}
              </button>
            </div>
            <p className="mt-2 text-[12px] leading-snug text-muted">
              Public pages only. LinkedIn and X block automated readers — copy their text and paste it
              below instead.
            </p>

            <div className="mt-6 space-y-5">
              {sources.map((source, index) => (
                <div key={source.id} className="border border-line bg-surface">
                  <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
                    <select
                      value={source.kind}
                      onChange={(event) => updateSource(source.id, { kind: event.target.value as SourceKind })}
                      className="bg-transparent font-mono text-[12px] uppercase tracking-[0.1em] text-ink-soft outline-none"
                      aria-label="Source type"
                    >
                      {KINDS.map((kind) => (
                        <option key={kind.value} value={kind.value}>
                          {kind.label}
                        </option>
                      ))}
                    </select>
                    <input
                      value={source.title}
                      onChange={(event) => updateSource(source.id, { title: event.target.value })}
                      placeholder="Title (optional)"
                      className="min-w-0 flex-1 bg-transparent px-1 text-[13px] outline-none placeholder:text-muted"
                      aria-label="Source title"
                    />
                    <button
                      type="button"
                      onClick={() => removeSource(source.id)}
                      className="grid size-7 place-items-center text-[15px] text-muted transition-colors hover:text-dissent disabled:opacity-30"
                      disabled={sources.length === 1}
                      aria-label={`Remove source ${index + 1}`}
                    >
                      ×
                    </button>
                  </div>
                  <textarea
                    value={source.content}
                    onChange={(event) => updateSource(source.id, { content: event.target.value })}
                    rows={6}
                    placeholder="Paste the text here — profile summary, posts, an essay, a transcript."
                    className="block w-full resize-y bg-transparent px-4 py-3 text-[14px] leading-relaxed outline-none placeholder:text-muted"
                  />
                  <div className="flex items-center justify-between border-t border-line px-3 py-1.5">
                    <span className="font-mono text-[12px] text-muted">{countWords(source.content)} words</span>
                    {source.url ? (
                      <span className="max-w-[60%] truncate font-mono text-[12px] text-muted">{source.url}</span>
                    ) : (
                      <span className="font-mono text-[12px] text-muted">source {source.id}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button type="button" className="btn btn-quiet" onClick={() => addSource()}>
                + Add source
              </button>
              <button type="button" className="btn btn-quiet" onClick={() => fileRef.current?.click()}>
                Upload files
              </button>
              <input
                ref={fileRef}
                type="file"
                multiple
                accept=".txt,.md,.csv,.json,.html"
                className="hidden"
                onChange={(event) => void readFiles(event.target.files)}
              />
              <span className="text-[12px] text-muted">.txt, .md, .csv, .json — up to 12 sources.</span>
            </div>
          </section>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
            <p className="max-w-[44ch] text-[12px] leading-relaxed text-muted">
              {demo
                ? "Demo mode: the first pass is drafted offline from the text. You can edit everything before saving."
                : "The reading uses your configured model. Nothing is saved until you approve the draft."}
            </p>
            <button type="button" className="btn btn-primary" onClick={() => void readMaterial()} disabled={!canRead || busy}>
              {busy ? "Reading…" : "Read the material →"}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-9">
          {isDemoDraft ? (
            <div className="mb-8 border-l-2 border-brass bg-brass/5 px-4 py-3 text-[13px] leading-relaxed text-ink-soft">
              <strong className="font-medium">Offline draft.</strong> No model key is configured, so this
              was assembled from the text with simple heuristics. Edit it — or add a key in{" "}
              <Link href="/settings" className="text-link">
                Settings
              </Link>{" "}
              and rebuild for a real read.
            </div>
          ) : null}

          <section>
            <div className="mb-6 flex items-baseline gap-4 border-t border-line pt-4">
              <span className="label">01</span>
              <h2 className="text-[15px] font-medium">The identity</h2>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Name">
                <input
                  className="field"
                  value={draft.name}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                />
              </Field>
              <Field label="Headline">
                <input
                  className="field"
                  value={draft.headline}
                  onChange={(event) => setDraft({ ...draft, headline: event.target.value })}
                />
              </Field>
            </div>
            <div className="mt-5">
              <Field label="One-liner" hint="Their thesis in one line.">
                <input
                  className="field"
                  value={draft.oneLiner}
                  onChange={(event) => setDraft({ ...draft, oneLiner: event.target.value })}
                />
              </Field>
            </div>
            <div className="mt-5">
              <Field label="Summary" hint="Two or three sentences on what they are like to consult.">
                <textarea
                  className="field resize-y"
                  rows={3}
                  value={draft.summary}
                  onChange={(event) => setDraft({ ...draft, summary: event.target.value })}
                />
              </Field>
            </div>
            <div className="mt-5">
              <Field label="Domains" hint="Comma separated.">
                <input
                  className="field"
                  value={draft.domains.join(", ")}
                  onChange={(event) => setDraft({ ...draft, domains: event.target.value.split(",") })}
                />
              </Field>
            </div>
          </section>

          <section className="mt-10">
            <div className="mb-6 flex items-baseline gap-4 border-t border-line pt-4">
              <span className="label">02</span>
              <h2 className="text-[15px] font-medium">How they think</h2>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <ListArea
                label="Beliefs"
                values={draft.worldview.beliefs}
                onChange={(values) => setDraft({ ...draft, worldview: { ...draft.worldview, beliefs: values } })}
                placeholder="Most suffering comes from opinion about events, not the events."
                rows={4}
              />
              <ListArea
                label="Rules of thumb"
                values={draft.worldview.heuristics}
                onChange={(values) => setDraft({ ...draft, worldview: { ...draft.worldview, heuristics: values } })}
                placeholder="Ask what part of this is actually yours to decide."
                rows={4}
              />
              <ListArea
                label="What they distrust"
                values={draft.worldview.avoids}
                onChange={(values) => setDraft({ ...draft, worldview: { ...draft.worldview, avoids: values } })}
                placeholder="Moralizing; forecasting with confidence."
                rows={3}
              />
              <ListArea
                label="Blind spots"
                values={draft.blindSpots}
                onChange={(values) => setDraft({ ...draft, blindSpots: values })}
                placeholder="Underrates how much institutions shape outcomes."
                rows={3}
              />
            </div>
          </section>

          <section className="mt-10">
            <div className="mb-4 flex items-baseline justify-between border-t border-line pt-4">
              <div className="flex items-baseline gap-4">
                <span className="label">03</span>
                <h2 className="text-[15px] font-medium">Positions they would defend</h2>
              </div>
              <button
                type="button"
                className="label transition-colors hover:text-ink"
                onClick={() =>
                  setDraft({
                    ...draft,
                    positions: [...draft.positions, { claim: "", stance: "", source_ids: [] }],
                  })
                }
              >
                + Add position
              </button>
            </div>
            <div className="space-y-4">
              {draft.positions.map((position, index) => (
                <div key={index} className="border border-line bg-surface p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="label">Position {index + 1}</span>
                    <button
                      type="button"
                      className="text-[13px] text-muted hover:text-dissent"
                      onClick={() =>
                        setDraft({ ...draft, positions: draft.positions.filter((_, i) => i !== index) })
                      }
                    >
                      Remove
                    </button>
                  </div>
                  <textarea
                    className="field resize-y"
                    rows={2}
                    value={position.claim}
                    placeholder="The claim, in one sentence."
                    onChange={(event) => {
                      const next = [...draft.positions];
                      next[index] = { ...position, claim: event.target.value };
                      setDraft({ ...draft, positions: next });
                    }}
                  />
                  <input
                    className="field mt-2"
                    value={position.stance}
                    placeholder="How they would argue it."
                    onChange={(event) => {
                      const next = [...draft.positions];
                      next[index] = { ...position, stance: event.target.value };
                      setDraft({ ...draft, positions: next });
                    }}
                  />
                </div>
              ))}
              {draft.positions.length === 0 ? (
                <p className="text-[13px] text-muted">No positions yet. Add two or three.</p>
              ) : null}
            </div>
          </section>

          <section className="mt-10">
            <div className="mb-4 flex items-baseline justify-between border-t border-line pt-4">
              <div className="flex items-baseline gap-4">
                <span className="label">04</span>
                <h2 className="text-[15px] font-medium">In their own words</h2>
              </div>
              <button
                type="button"
                className="label transition-colors hover:text-ink"
                onClick={() =>
                  setDraft({
                    ...draft,
                    quotes: [...draft.quotes, { text: "", source_id: sources[0]?.id ?? "" }],
                  })
                }
              >
                + Add quote
              </button>
            </div>
            <div className="space-y-4">
              {draft.quotes.map((quote, index) => (
                <div key={index} className="border border-line bg-surface p-4">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span className="label">Quote {index + 1}</span>
                    <div className="flex items-center gap-3">
                      <select
                        value={quote.source_id}
                        onChange={(event) => {
                          const next = [...draft.quotes];
                          next[index] = { ...quote, source_id: event.target.value };
                          setDraft({ ...draft, quotes: next });
                        }}
                        className="max-w-[180px] bg-transparent font-mono text-[12px] uppercase tracking-[0.08em] text-muted outline-none"
                        aria-label="Quote source"
                      >
                        {sources.map((source) => (
                          <option key={source.id} value={source.id}>
                            {source.title || source.id}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="text-[13px] text-muted hover:text-dissent"
                        onClick={() => setDraft({ ...draft, quotes: draft.quotes.filter((_, i) => i !== index) })}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <textarea
                    className="field resize-y font-serif text-[16px] italic"
                    rows={2}
                    value={quote.text}
                    placeholder="Verbatim from the source."
                    onChange={(event) => {
                      const next = [...draft.quotes];
                      next[index] = { ...quote, text: event.target.value };
                      setDraft({ ...draft, quotes: next });
                    }}
                  />
                </div>
              ))}
              {draft.quotes.length === 0 ? (
                <p className="text-[13px] text-muted">No quotes yet. Verbatim evidence makes the persona trustworthy.</p>
              ) : null}
            </div>
          </section>

          <section className="mt-10">
            <div className="mb-6 flex items-baseline gap-4 border-t border-line pt-4">
              <span className="label">05</span>
              <h2 className="text-[15px] font-medium">How they sound</h2>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Tone">
                <input
                  className="field"
                  value={draft.voice.tone}
                  onChange={(event) => setDraft({ ...draft, voice: { ...draft.voice, tone: event.target.value } })}
                />
              </Field>
              <Field label="Rhythm">
                <input
                  className="field"
                  value={draft.voice.rhythm}
                  onChange={(event) => setDraft({ ...draft, voice: { ...draft.voice, rhythm: event.target.value } })}
                />
              </Field>
              <ListArea
                label="Vocabulary"
                values={draft.voice.vocabulary}
                onChange={(values) => setDraft({ ...draft, voice: { ...draft.voice, vocabulary: values } })}
                rows={3}
              />
              <ListArea
                label="Moves"
                values={draft.voice.moves}
                onChange={(values) => setDraft({ ...draft, voice: { ...draft.voice, moves: values } })}
                rows={3}
              />
            </div>
            <div className="mt-5">
              <Field label="Delivery notes" hint="One sentence for an actor playing them.">
                <input
                  className="field"
                  value={draft.style}
                  onChange={(event) => setDraft({ ...draft, style: event.target.value })}
                />
              </Field>
            </div>
          </section>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
            <button type="button" className="btn btn-quiet" onClick={() => setStep("sources")} disabled={busy}>
              ← Edit sources
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
              {busy ? "Seating…" : "Seat this persona"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
