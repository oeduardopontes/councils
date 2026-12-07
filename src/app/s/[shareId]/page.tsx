import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getCouncilById, getSessionByShareId, getTurns } from "@/lib/repo";
import type { Persona } from "@/lib/types";
import { Wordmark } from "@/components/brand";
import { TurnBlock, type ReplyView, type TurnData } from "@/components/turn-block";

export const dynamic = "force-dynamic";

function hydrate(turn: ReturnType<typeof getTurns>[number], personas: Persona[]): TurnData {
  const replies: ReplyView[] = [];
  for (const persona of personas) {
    const reply = turn.replies.find((item) => item.personaId === persona.id);
    if (reply) replies.push({ persona, content: reply.content, state: "done" });
  }

  const rebuttals: ReplyView[] = [];
  for (const persona of personas) {
    const reply = turn.rebuttals.find((item) => item.personaId === persona.id);
    if (reply) rebuttals.push({ persona, content: reply.content, state: "done" });
  }

  return {
    id: turn.id,
    indexNo: turn.indexNo,
    question: turn.question,
    context: turn.context,
    replies,
    rebuttals,
    synthesis: turn.synthesis,
    synthesisState: turn.synthesis ? "done" : replies.length > 0 ? "error" : "idle",
    synthesisError: replies.length > 0 && !turn.synthesis ? "The synthesis did not finish." : undefined,
  };
}

export async function generateMetadata({ params }: { params: Promise<{ shareId: string }> }): Promise<Metadata> {
  const { shareId } = await params;
  const session = getSessionByShareId(shareId);
  return {
    title: session ? `${session.title} — a council session` : "Council session",
    robots: { index: false, follow: false },
  };
}

export default async function SharedSessionPage({ params }: { params: Promise<{ shareId: string }> }) {
  const { shareId } = await params;
  const session = getSessionByShareId(shareId);
  if (!session) notFound();

  const council = getCouncilById(session.councilId);
  if (!council) notFound();

  const personas = council.members.map((member) => member.persona);
  const turns = getTurns(session.id);

  return (
    <div className="min-h-screen">
      <header className="border-b border-line">
        <div className="container-page flex h-[70px] items-center justify-between gap-4">
          <Wordmark />
          <div className="flex items-center gap-5">
            <span className="label hidden sm:inline">Shared session</span>
            <Link href="/signup" className="btn btn-primary !min-h-[38px] !px-4 !text-[13px]">
              Open a table
            </Link>
          </div>
        </div>
      </header>

      <main className="container-page py-12 md:py-16">
        <p className="label">
          {council.name} · {personas.length} seats
        </p>
        <h1 className="display mt-4 max-w-[26ch] text-[42px] md:text-[58px]">{session.title}</h1>

        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line pb-8">
          {personas.map((persona) => (
            <span key={persona.id} className="flex items-center gap-2">
              <span className="size-1 rounded-full bg-line-strong" />
              <span className="text-[13px] text-ink-soft">{persona.name}</span>
            </span>
          ))}
          <span className="label">Read-only</span>
        </div>

        <div className="mt-10 space-y-14">
          {turns.length === 0 ? (
            <p className="font-serif text-[24px] text-muted">This session has no rounds yet.</p>
          ) : (
            turns.map((turn) => <TurnBlock key={turn.id} turn={hydrate(turn, personas)} />)
          )}
        </div>

        <footer className="mt-16 flex flex-col gap-6 border-t border-line pt-8 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-serif text-[30px] leading-tight">Bring your own table.</p>
            <p className="mt-1 text-[13px] text-muted">
              Build personas from people you trust, then seat them together.
            </p>
          </div>
          <Link href="/signup" className="btn btn-primary self-start sm:self-auto">
            Open a council
          </Link>
        </footer>
      </main>
    </div>
  );
}
