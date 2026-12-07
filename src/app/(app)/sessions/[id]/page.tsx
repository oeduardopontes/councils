import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getCouncilForUser, getSessionForUser, getTurns } from "@/lib/repo";
import { Seal } from "@/components/brand";
import { SessionRoom } from "@/components/session-room";
import { ShareButton } from "@/components/share-button";

export const dynamic = "force-dynamic";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const session = getSessionForUser(id, user.id);
  if (!session) notFound();

  const council = getCouncilForUser(session.councilId, user.id);
  if (!council) notFound();

  const personas = council.members.map((member) => member.persona);
  const turns = getTurns(session.id);

  return (
    <div className="mx-auto max-w-[1060px]">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link href={`/councils/${council.id}`} className="label inline-flex min-h-[44px] items-center hover:text-ink">
          ← {council.name}
        </Link>
        <ShareButton sessionId={session.id} initialPublic={session.isPublic} shareId={session.shareId} />
      </div>

      <header className="mt-3 border-b border-line pb-8">
        <p className="label">Session</p>
        <h1 className="display mt-3 max-w-[30ch] text-[42px] md:text-[54px]">{session.title}</h1>
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
          {personas.map((persona) => (
            <Link key={persona.id} href={`/personas/${persona.id}`} className="group flex items-center gap-2">
              <Seal name={persona.name} accent={persona.accent} size={26} />
              <span className="text-[13px] text-ink-soft transition-colors group-hover:text-ink">{persona.name}</span>
            </Link>
          ))}
          <span className="label hidden sm:inline">· Opened {formatDate(session.createdAt)}</span>
        </div>
      </header>

      <div className="mt-10">
        <SessionRoom
          sessionId={session.id}
          personas={personas}
          initialTurns={turns.map((turn) => ({
            id: turn.id,
            indexNo: turn.indexNo,
            question: turn.question,
            context: turn.context,
            synthesis: turn.synthesis,
            replies: turn.replies.map((reply) => ({ personaId: reply.personaId, content: reply.content })),
            rebuttals: turn.rebuttals.map((reply) => ({ personaId: reply.personaId, content: reply.content })),
          }))}
        />
      </div>
    </div>
  );
}
