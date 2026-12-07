import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { PersonaCard } from "@/components/persona-card";
import { Seal, Wordmark } from "@/components/brand";
import { getCouncilById, getSessionByShareId, getTurns, listStarterPersonas } from "@/lib/repo";
import type { Persona, Synthesis } from "@/lib/types";

export const dynamic = "force-dynamic";

interface DemoPreview {
  question: string;
  replies: Array<{ persona: Persona; content: string }>;
  synthesis: Synthesis | null;
}

function loadDemo(): DemoPreview | null {
  try {
    const session = getSessionByShareId("demo-session");
    if (!session) return null;
    const council = getCouncilById(session.councilId);
    if (!council) return null;
    const turn = getTurns(session.id)[0];
    if (!turn) return null;
    const personas = council.members.map((member) => member.persona);
    const replies = personas
      .map((persona) => ({
        persona,
        content: turn.replies.find((reply) => reply.personaId === persona.id)?.content ?? "",
      }))
      .filter((reply) => reply.content);
    return { question: turn.question, replies, synthesis: turn.synthesis };
  } catch {
    return null;
  }
}

function excerpt(text: string, words: number): string {
  const parts = text.split(/\s+/);
  return parts.length > words ? `${parts.slice(0, words).join(" ")}…` : text;
}

const STEPS = [
  {
    number: "01",
    title: "Read",
    body: "A LinkedIn profile, a thread, an essay, a talk transcript. Paste it, upload it, or fetch a public page. Every claim keeps its receipt.",
    note: "Sources stay attached to the persona.",
  },
  {
    number: "02",
    title: "Distill",
    body: "We extract the voice, the beliefs underneath, the moves they repeat, and the positions they would defend — with verbatim quotes, not vibes.",
    note: "A persona is a model, not an imitation.",
  },
  {
    number: "03",
    title: "Convene",
    body: "Each voice answers alone first. Then one rebuttal each, after hearing the room. A clerk maps the agreement, the fault lines, what moved, and the sharpest objection.",
    note: "Three to six seats. No groupthink.",
  },
];

export default function LandingPage() {
  let starters: Persona[] = [];
  try {
    starters = listStarterPersonas();
  } catch {
    starters = [];
  }
  const demo = loadDemo();

  return (
    <div className="min-h-screen overflow-x-clip">
      <SiteHeader demo={Boolean(demo)} />

      <main>
        <section className="container-page grid gap-14 pb-16 pt-6 lg:grid-cols-[1.08fr_0.92fr] lg:gap-16 lg:pb-24 lg:pt-10">
          <div className="animate-rise">
            <p className="flex items-center gap-3">
              <span className="size-1.5 rounded-full bg-cobalt" />
              <span className="label">A private table for hard decisions</span>
            </p>

            <h1 className="display mt-7 text-[52px] leading-[0.96] tracking-[-0.035em] sm:text-[64px] lg:text-[76px]">
              Convene the
              <br />
              minds you <em className="italic">trust</em>.
            </h1>

            <p className="mt-7 max-w-[47ch] text-[18px] leading-[1.6] text-ink-soft md:text-[18.5px]">
              Build a persona from what someone actually wrote — a profile, an essay, a talk. Seat
              three to five of them at one table. Ask the question you keep circling.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href="/signup" className="btn btn-primary">
                Open a table
              </Link>
              <Link href={demo ? "/s/demo-session" : "/signup"} className="btn-link">
                {demo ? "Read a session" : "See how it works"} <span aria-hidden="true">→</span>
              </Link>
            </div>

            <dl className="mt-11 grid max-w-[520px] grid-cols-3 gap-6 border-t border-line pt-5">
              {[
                ["Seats", "3–6"],
                ["Open source", "MIT"],
                ["Models", "Yours"],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="label">{label}</dt>
                  <dd className="mt-1 font-serif text-[20px] leading-none">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative">
            <div className="relative border border-line bg-surface">
              <div className="flex items-center justify-between border-b border-line px-5 py-3">
                <span className="label">Session · The Long View</span>
                <span className="flex items-center gap-2 font-mono text-[12px] uppercase tracking-[0.1em] text-muted">
                  <span className="size-1.5 rounded-full bg-cobalt" />
                  live example
                </span>
              </div>

              {demo ? (
                <>
                  <div className="px-5 pb-5 pt-6">
                    <p className="label mb-2">The question</p>
                    <p className="font-serif text-[20px] leading-[1.32] tracking-[-0.01em]">
                      {excerpt(demo.question, 26)}
                    </p>
                  </div>

                  <div className="border-y border-line">
                    {demo.replies.slice(0, 3).map((reply) => (
                      <div key={reply.persona.id} className="flex gap-3 border-b border-line px-5 py-3.5 last:border-b-0">
                        <Seal name={reply.persona.name} accent={reply.persona.accent} size={30} />
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium">{reply.persona.name}</p>
                          <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-muted">
                            {excerpt(reply.content, 20)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="px-5 py-5">
                    <p className="label mb-2">The sense of the room</p>
                    <p className="border-l-2 border-cobalt pl-3 text-[13px] leading-[1.6] text-ink-soft">
                      {excerpt(demo.synthesis?.recommendation ?? "", 38)}
                    </p>
                    <Link href="/s/demo-session" className="btn-link mt-4 !min-h-[32px] text-[13px]">
                      Read the full session →
                    </Link>
                  </div>
                </>
              ) : (
                <div className="p-8">
                  <p className="font-serif text-[22px] leading-snug">
                    A council of three, arguing about a job offer and a studio.
                  </p>
                  <Link href="/signup" className="btn-link mt-4">
                    Open your own table →
                  </Link>
                </div>
              )}
            </div>

            <p className="mt-4 text-right font-mono text-[12px] uppercase tracking-[0.12em] text-muted">
              Marcus Aurelius · Ada Lovelace · Machiavelli
            </p>
          </div>
        </section>

        <section id="how" className="border-t border-line">
          <div className="container-page grid gap-12 py-16 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20 lg:py-24">
            <div className="lg:sticky lg:top-24 lg:self-start">
              <p className="label">01 — Method</p>
              <h2 className="display mt-5 max-w-[16ch] text-[42px] leading-[1.04] tracking-[-0.025em] md:text-[52px]">
                A persona is a small, honest model of a mind.
              </h2>
              <p className="mt-5 max-w-[40ch] text-[15px] leading-relaxed text-muted">
                Not a chatbot with a name. Not a scraped avatar. A working model of how someone
                reasons — built from their own sentences, and open to inspection.
              </p>
            </div>

            <div>
              {STEPS.map((step, index) => (
                <div
                  key={step.number}
                  className={`grid grid-cols-[44px_1fr] gap-5 py-8 md:grid-cols-[64px_1fr] ${
                    index === 0 ? "border-t border-line-strong" : "border-t border-line"
                  }`}
                >
                  <span className="font-mono text-[12px] tracking-[0.1em] text-cobalt">{step.number}</span>
                  <div>
                    <h3 className="font-serif text-[30px] leading-none tracking-[-0.02em]">{step.title}</h3>
                    <p className="mt-3 max-w-[54ch] text-[15px] leading-[1.65] text-ink-soft">{step.body}</p>
                    <p className="mt-3 font-mono text-[12px] uppercase tracking-[0.1em] text-muted">{step.note}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-ink text-paper">
          <div className="container-page grid gap-12 py-16 lg:grid-cols-[1.1fr_0.9fr] lg:gap-20 lg:py-24">
            <div>
              <p className="label !text-paper/60">02 — The output</p>
              <blockquote className="display mt-6 max-w-[18ch] text-[42px] leading-[1.04] text-paper md:text-[56px]">
                A council that agrees with you is a mirror. You already have one.
              </blockquote>
              <p className="mt-6 max-w-[42ch] text-[15px] leading-relaxed text-paper/60">
                The value is not the average of the answers. It is the fault line you did not see,
                named precisely, with someone willing to defend it.
              </p>
            </div>

            <div className="self-end">
              {[
                ["Consensus", "What the room actually agrees on, stated plainly."],
                ["Fault lines", "Where the disagreement is real, and between whom."],
                ["Sharpest objection", "The strongest case against the emerging answer."],
                ["Next actions", "Specific moves, not a list of considerations."],
              ].map(([title, body], index) => (
                <div
                  key={title}
                  className={`grid grid-cols-[36px_1fr] gap-4 py-4 ${
                    index === 0 ? "border-t border-paper/20" : "border-t border-paper/10"
                  }`}
                >
                  <span className="font-mono text-[12px] text-paper/60">{String(index + 1).padStart(2, "0")}</span>
                  <div>
                    <p className="text-[14px] font-medium text-paper">{title}</p>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-paper/65">{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {starters.length > 0 ? (
          <section id="library" className="border-b border-line">
            <div className="container-page py-16 lg:py-24">
              <div className="flex flex-col gap-5 border-b border-line pb-7 md:flex-row md:items-end md:justify-between">
                <div>
                  <p className="label">03 — The starter library</p>
                  <h2 className="display mt-4 text-[42px] leading-[1.04] md:text-[50px]">Begin with the canon.</h2>
                </div>
                <p className="max-w-[44ch] text-[14px] leading-relaxed text-muted">
                  Five public-domain voices, built to show what a good persona looks like. Then add
                  the people you actually cite.
                </p>
              </div>

              <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {starters.slice(0, 4).map((persona) => (
                  <PersonaCard key={persona.id} persona={persona} />
                ))}
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
                <Link href="/personas" className="btn-link">
                  Browse all personas <span aria-hidden="true">→</span>
                </Link>
                <p className="text-[12px] text-muted">
                  Built from public-domain texts. Your own personas stay private.
                </p>
              </div>
            </div>
          </section>
        ) : null}

        <section className="container-page py-16 lg:py-24">
          <div className="grid gap-10 border-t border-line-strong pt-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-end">
            <div>
              <p className="label">04 — Start</p>
              <h2 className="display mt-5 max-w-[14ch] text-[52px] leading-[0.98] tracking-[-0.03em] md:text-[68px]">
                Bring your own table.
              </h2>
              <p className="mt-5 max-w-[46ch] text-[16px] leading-relaxed text-ink-soft">
                Open a council, build one persona from someone you read, and ask something you have
                been avoiding. It takes about ten minutes.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 lg:justify-end">
              <Link href="/signup" className="btn btn-primary">
                Open a table
              </Link>
              <a
                href="https://github.com/oeduardopontes/councils"
                className="btn btn-secondary"
                target="_blank"
                rel="noreferrer"
              >
                Run it yourself
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="container-page flex flex-col gap-6 py-9 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-5">
            <Wordmark />
            <span className="label hidden sm:inline">Open source · MIT</span>
          </div>
          <nav className="flex flex-wrap items-center gap-x-6 gap-y-2" aria-label="Footer">
            {demo ? (
              <Link href="/s/demo-session" className="inline-flex min-h-[32px] items-center text-[13px] text-muted hover:text-ink">
                Example session
              </Link>
            ) : null}
            <Link href="/personas" className="inline-flex min-h-[32px] items-center text-[13px] text-muted hover:text-ink">
              Personas
            </Link>
            <a
              href="https://github.com/oeduardopontes/councils"
              className="inline-flex min-h-[32px] items-center text-[13px] text-muted hover:text-ink"
              target="_blank"
              rel="noreferrer"
            >
              GitHub
            </a>
            <span className="inline-flex min-h-[32px] items-center text-[13px] text-muted">2026</span>
          </nav>
        </div>
      </footer>
    </div>
  );
}
