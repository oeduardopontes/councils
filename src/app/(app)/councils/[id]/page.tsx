import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getCouncilForUser, listSessionsForCouncil } from "@/lib/repo";
import { Seal } from "@/components/brand";
import { StartSessionForm } from "@/components/start-session-form";

export const dynamic = "force-dynamic";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

export default async function CouncilPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const council = getCouncilForUser(id, user.id);
  if (!council) notFound();

  const sessions = listSessionsForCouncil(council.id);
  const members = council.members.map((member) => member.persona);

  return (
    <div>
      <Link href="/councils" className="label inline-flex min-h-[44px] items-center hover:text-ink">
        ← The councils
      </Link>

      <header className="mt-2 border-b border-line pb-9">
        <p className="label">Council · {members.length} seats</p>
        <h1 className="display mt-3 text-[50px] md:text-[62px]">{council.name}</h1>
        <p className="mt-3 max-w-[62ch] text-[16px] leading-relaxed text-muted">
          {council.description || "A table for the questions you keep circling."}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          {members.map((persona) => (
            <Link key={persona.id} href={`/personas/${persona.id}`} className="group flex items-center gap-2">
              <Seal name={persona.name} accent={persona.accent} size={28} />
              <span className="text-[13px] text-ink-soft transition-colors group-hover:text-ink">{persona.name}</span>
            </Link>
          ))}
        </div>
      </header>

      <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_320px]">
        <div>
          <div id="ask" className="scroll-mt-24">
            <h2 className="mb-4 text-[15px] font-medium">Open a session</h2>
            <StartSessionForm councilId={council.id} />
            <p className="mt-3 text-[12px] leading-relaxed text-muted">
              Every session is saved. The council answers in parallel, then one rebuttal each, then a
              clerk maps where they agree, where they split, what moved, and the objection you would
              not have raised yourself.
            </p>
          </div>

          <section className="mt-12">
            <div className="mb-4 flex items-baseline justify-between border-t border-line pt-4">
              <h2 className="text-[15px] font-medium">Sessions at this table</h2>
              <span className="label">{sessions.length}</span>
            </div>
            {sessions.length === 0 ? (
              <p className="border-t border-line py-5 text-[14px] text-muted">
                No sessions yet. The chairs are empty.
              </p>
            ) : (
              <ul className="border-t border-line">
                {sessions.map((session) => (
                  <li key={session.id}>
                    <Link href={`/sessions/${session.id}`} className="group block border-b border-line py-4">
                      <div className="flex items-center justify-between gap-4">
                        <span className="font-mono text-[12px] uppercase tracking-[0.1em] text-muted">
                          {formatDate(session.createdAt)}
                        </span>
                        <span className="text-[12px] text-muted transition-transform duration-200 group-hover:translate-x-0.5">
                          →
                        </span>
                      </div>
                      <p className="mt-1.5 font-serif text-[20px] leading-snug transition-colors group-hover:text-cobalt">
                        {session.title}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="space-y-8">
          <section className="border border-line bg-surface">
            <div className="border-b border-line px-5 py-3">
              <p className="label">The seats</p>
            </div>
            <ul>
              {members.map((persona, index) => (
                <li key={persona.id} className="border-b border-line last:border-b-0">
                  <Link href={`/personas/${persona.id}`} className="group flex gap-3 px-5 py-4">
                    <span className="mt-0.5 font-mono text-[12px] text-muted">{String(index + 1).padStart(2, "0")}</span>
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium group-hover:text-cobalt">{persona.name}</p>
                      <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-muted">{persona.headline}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <p className="label">Not sitting here yet</p>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              Build a persona from someone you actually read, then open a fresh council with them.
            </p>
            <Link href="/personas/new" className="btn btn-quiet mt-4 w-full">
              Add a persona
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
