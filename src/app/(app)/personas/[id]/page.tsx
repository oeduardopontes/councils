import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getPersonaForUser, listSources } from "@/lib/repo";
import { Seal } from "@/components/brand";
import type { SourceKind } from "@/lib/types";

export const dynamic = "force-dynamic";

const KIND_LABEL: Record<SourceKind, string> = {
  linkedin: "LinkedIn",
  x: "X / thread",
  essay: "Essay",
  transcript: "Transcript",
  other: "Source",
};

function SectionTitle({ index, children }: { index: string; children: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-baseline gap-4 border-t border-line pt-4">
      <span className="label">{index}</span>
      <h2 className="text-[15px] font-medium">{children}</h2>
    </div>
  );
}

export default async function PersonaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const persona = getPersonaForUser(id, user.id);
  if (!persona) notFound();

  const sources = listSources(persona.id);
  const sourceIndex = persona.blindSpots.length > 0 ? "06" : "05";
  const sourceTitle = (sourceId: string) => sources.find((source) => source.id === sourceId)?.title;
  const accent = persona.accent;

  return (
    <div>
      <Link href="/personas" className="label inline-flex min-h-[44px] items-center hover:text-ink">
        ← The library
      </Link>

      <header className="mt-2 grid gap-7 border-b border-line pb-10 md:grid-cols-[104px_1fr] md:gap-9">
        <Seal name={persona.name} accent={accent} size={104} className="hidden md:grid" />
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <p className="label">{persona.isStarter ? "Starter persona" : "Your persona"}</p>
            {persona.role ? <span className="label">· {persona.role}</span> : null}
          </div>
          <h1 className="display mt-3 text-[52px] md:text-[64px]">{persona.name}</h1>
          <p className="mt-2 text-[16px] text-ink-soft">{persona.headline}</p>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
            {persona.domains.map((domain) => (
              <span key={domain} className="label">
                {domain}
              </span>
            ))}
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href={`/councils/new?persona=${persona.id}`} className="btn btn-primary">
              Seat at a council
            </Link>
            <Link href="/personas/new" className="btn btn-quiet">
              Add another
            </Link>
          </div>
        </div>
      </header>

      <div className="mt-12 grid gap-14 lg:grid-cols-[1fr_340px]">
        <div>
          <p className="max-w-[62ch] font-serif text-[25px] leading-[1.4] tracking-[-0.01em] text-ink">
            {persona.summary}
          </p>
          {persona.oneLiner ? (
            <p className="mt-6 border-l-2 border-cobalt pl-5 font-serif text-[20px] italic leading-snug text-ink-soft">
              &ldquo;{persona.oneLiner}&rdquo;
            </p>
          ) : null}

          <section className="mt-12">
            <SectionTitle index="01">How they think</SectionTitle>
            <div className="space-y-4">
              {persona.worldview.beliefs.map((belief) => (
                <div key={belief} className="flex gap-3">
                  <span className="mt-[10px] size-1.5 shrink-0 rounded-full bg-cobalt/70" />
                  <p className="text-[16px] leading-relaxed text-ink-soft">{belief}</p>
                </div>
              ))}
              {persona.worldview.beliefs.length === 0 ? (
                <p className="text-[14px] text-muted">No beliefs recorded yet.</p>
              ) : null}
            </div>

            <div className="mt-8 grid gap-8 sm:grid-cols-2">
              <div>
                <p className="label mb-3">Rules of thumb</p>
                <ul className="space-y-2.5">
                  {persona.worldview.heuristics.map((heuristic) => (
                    <li key={heuristic} className="flex gap-2.5 text-[14px] leading-relaxed text-ink-soft">
                      <span className="mt-[9px] size-1 shrink-0 rounded-full bg-line-strong" />
                      {heuristic}
                    </li>
                  ))}
                  {persona.worldview.heuristics.length === 0 ? (
                    <li className="text-[13px] text-muted">Nothing recorded yet.</li>
                  ) : null}
                </ul>
              </div>
              <div>
                <p className="label mb-3">What they distrust</p>
                <ul className="space-y-2.5">
                  {persona.worldview.avoids.map((avoid) => (
                    <li key={avoid} className="flex gap-2.5 text-[14px] leading-relaxed text-ink-soft">
                      <span className="mt-[9px] size-1 shrink-0 rounded-full bg-dissent/50" />
                      {avoid}
                    </li>
                  ))}
                  {persona.worldview.avoids.length === 0 ? (
                    <li className="text-[13px] text-muted">No recorded distrust.</li>
                  ) : null}
                </ul>
              </div>
            </div>
          </section>

          <section className="mt-12">
            <SectionTitle index="02">Where they land</SectionTitle>
            <div className="space-y-0">
              {persona.positions.map((position, index) => (
                <div key={`${position.claim}-${index}`} className="border-b border-line py-5 first:pt-0 last:border-b-0">
                  <p className="font-serif text-[20px] leading-snug tracking-[-0.01em]">{position.claim}</p>
                  {position.stance ? (
                    <p className="mt-2 max-w-[62ch] text-[14px] leading-relaxed text-muted">{position.stance}</p>
                  ) : null}
                </div>
              ))}
              {persona.positions.length === 0 ? (
                <p className="text-[14px] text-muted">No positions recorded yet.</p>
              ) : null}
            </div>
          </section>

          {persona.quotes.length > 0 ? (
            <section className="mt-12">
              <SectionTitle index="03">In their own words</SectionTitle>
              <div className="space-y-7">
                {persona.quotes.map((quote, index) => (
                  <figure key={`${quote.text}-${index}`} className="border-l border-cobalt/40 pl-5">
                    <blockquote className="font-serif text-[22px] italic leading-[1.4] text-ink">
                      &ldquo;{quote.text}&rdquo;
                    </blockquote>
                    {sourceTitle(quote.source_id) ? (
                      <figcaption className="label mt-2.5">{sourceTitle(quote.source_id)}</figcaption>
                    ) : null}
                  </figure>
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="space-y-10">
          <section className="border border-line bg-surface p-6">
            <p className="label">
              <span className="text-ink">04</span> — Voice
            </p>
            <dl className="mt-4 space-y-4">
              {persona.voice.tone ? (
                <div>
                  <dt className="label !text-ink-soft">Tone</dt>
                  <dd className="mt-1 text-[14px] leading-relaxed">{persona.voice.tone}</dd>
                </div>
              ) : null}
              {persona.voice.rhythm ? (
                <div>
                  <dt className="label !text-ink-soft">Rhythm</dt>
                  <dd className="mt-1 text-[14px] leading-relaxed">{persona.voice.rhythm}</dd>
                </div>
              ) : null}
            </dl>
            {persona.voice.vocabulary.length > 0 ? (
              <div className="mt-5 border-t border-line pt-4">
                <p className="label !text-ink-soft">Reaches for</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {persona.voice.vocabulary.map((word) => (
                    <span key={word} className="border border-line bg-paper px-2 py-0.5 font-mono text-[12px] text-ink-soft">
                      {word}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
            {persona.voice.moves.length > 0 ? (
              <div className="mt-5 border-t border-line pt-4">
                <p className="label !text-ink-soft">Moves</p>
                <ul className="mt-2 space-y-1.5">
                  {persona.voice.moves.map((move) => (
                    <li key={move} className="text-[13px] leading-relaxed text-ink-soft">
                      {move}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          {persona.blindSpots.length > 0 ? (
            <section>
              <div className="mb-4 flex items-baseline gap-3 border-t border-line pt-4">
                <span className="label">05</span>
                <h2 className="text-[15px] font-medium">Blind spots</h2>
              </div>
              <ul className="space-y-3">
                {persona.blindSpots.map((spot) => (
                  <li key={spot} className="flex gap-2.5 text-[14px] leading-relaxed text-muted">
                    <span className="mt-[9px] size-1 shrink-0 rounded-full bg-line-strong" />
                    {spot}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section>
            <div className="mb-4 flex items-baseline justify-between border-t border-line pt-4">
              <div className="flex items-baseline gap-3">
                <span className="label">{sourceIndex}</span>
                <h2 className="text-[15px] font-medium">Sources</h2>
              </div>
              <span className="label">
                {sources.reduce((total, source) => total + source.wordCount, 0).toLocaleString()} words
              </span>
            </div>
            <ul className="space-y-4">
              {sources.map((source) => (
                <li key={source.id} className="border-b border-line pb-4 last:border-b-0">
                  <div className="flex items-center gap-2">
                    <span className="label !text-cobalt">{KIND_LABEL[source.kind]}</span>
                    <span className="font-mono text-[12px] text-muted">{source.wordCount.toLocaleString()}w</span>
                  </div>
                  <p className="mt-1 text-[14px] font-medium leading-snug">{source.title}</p>
                  {source.url ? (
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 block truncate font-mono text-[12px] text-muted hover:text-cobalt"
                    >
                      {source.url}
                    </a>
                  ) : null}
                </li>
              ))}
              {sources.length === 0 ? <li className="text-[13px] text-muted">No sources attached.</li> : null}
            </ul>
          </section>

          {persona.isStarter ? (
            <p className="border-t border-line pt-4 text-[12px] leading-relaxed text-muted">
              Built from public-domain texts. You can seat this persona, but not edit it — copy the
              idea into a new persona if you want your own version.
            </p>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
