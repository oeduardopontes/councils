import Link from "next/link";
import { requireUser } from "@/lib/auth";
import {
  countPersonasForUser,
  countSessionsForCouncil,
  countSessionsForUser,
  listCouncils,
  listPersonas,
  listSessionsForUser,
  listStarterPersonas,
} from "@/lib/repo";
import { CouncilCard } from "@/components/council-card";
import { PersonaRow, SealStack } from "@/components/persona-card";

export const metadata = { title: "Your table" };
export const dynamic = "force-dynamic";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(value));
}

export default async function DashboardPage() {
  const user = await requireUser();
  const councils = listCouncils(user.id);
  const personas = listPersonas(user.id);
  const ownCount = countPersonasForUser(user.id);
  const sessions = listSessionsForUser(user.id, 6);
  const sessionCount = countSessionsForUser(user.id);
  const starters = listStarterPersonas().slice(0, 5);

  return (
    <div>
      <div className="flex flex-col gap-6 border-b border-line pb-9 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="label">The table</p>
          <h1 className="display mt-4 text-[52px] md:text-[62px]">Your table.</h1>
          <p className="mt-3 max-w-[52ch] text-[16px] leading-relaxed text-muted">
            Councils you have convened, and the minds you have seated at them.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/personas/new" className="btn btn-quiet">
            Add a persona
          </Link>
          <Link href="/councils/new" className="btn btn-primary">
            New council
          </Link>
        </div>
      </div>

      <dl className="grid grid-cols-3 border-b border-line">
        {[
          { label: ownCount + starters.length === 1 ? "Persona" : "Personas", value: ownCount + starters.length },
          { label: councils.length === 1 ? "Council" : "Councils", value: councils.length },
          { label: sessionCount === 1 ? "Session" : "Sessions", value: sessionCount },
        ].map((stat, index) => (
          <div
            key={stat.label}
            className={`flex items-baseline gap-4 py-6 ${index > 0 ? "border-l border-line pl-6 md:pl-10" : ""}`}
          >
            <dt className="label order-2">{stat.label}</dt>
            <dd className="display order-1 text-[34px] leading-none">{stat.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_340px]">
        <section>
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-[15px] font-medium">Your councils</h2>
            <Link href="/councils" className="label transition-colors hover:text-ink">
              All councils →
            </Link>
          </div>

          {councils.length === 0 ? (
            <div className="card border-dashed p-10 text-center">
              <p className="font-serif text-[27px]">No council yet.</p>
              <p className="mx-auto mt-2 max-w-[42ch] text-[14px] leading-relaxed text-muted">
                Pick three to five people, seat them together, and ask the question you have been
                carrying around.
              </p>
              <Link href="/councils/new" className="btn btn-primary mt-6">
                Convene your first council
              </Link>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2">
              {councils.map((council) => (
                <CouncilCard
                  key={council.id}
                  council={council}
                  sessionCount={countSessionsForCouncil(council.id)}
                />
              ))}
              <Link
                href="/councils/new"
                className="flex min-h-[180px] flex-col items-center justify-center gap-2 border border-dashed border-line-strong p-6 text-center transition-colors hover:border-ink"
              >
                <span className="text-[26px] leading-none text-muted">+</span>
                <span className="text-[14px] text-muted">Convene another council</span>
              </Link>
            </div>
          )}

          <div className="mt-14">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[15px] font-medium">Your personas</h2>
              <Link href="/personas" className="label transition-colors hover:text-ink">
                Library →
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {personas
                .filter((persona) => !persona.isStarter)
                .slice(0, 4)
                .map((persona) => (
                  <Link
                    key={persona.id}
                    href={`/personas/${persona.id}`}
                    className="flex items-center gap-4 border-t border-line py-4"
                  >
                    <SealStack personas={[persona]} />
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-medium">{persona.name}</p>
                      <p className="truncate text-[13px] text-muted">{persona.oneLiner || persona.headline}</p>
                    </div>
                  </Link>
                ))}
            </div>
            {ownCount === 0 ? (
              <p className="border-t border-line py-4 text-[14px] text-muted">
                You have not built a persona yet.{" "}
                <Link href="/personas/new" className="text-link">
                  Add someone from a profile, essay, or talk
                </Link>
                .
              </p>
            ) : null}
          </div>
        </section>

        <aside className="flex flex-col gap-10">
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[15px] font-medium">Recent sessions</h2>
            </div>
            {sessions.length === 0 ? (
              <p className="border-t border-line py-4 text-[14px] leading-relaxed text-muted">
                No sessions yet. Open a council and ask something real.
              </p>
            ) : (
              <ul className="border-t border-line">
                {sessions.map((session) => (
                  <li key={session.id}>
                    <Link href={`/sessions/${session.id}`} className="group block border-b border-line py-4">
                      <div className="flex items-center justify-between gap-3">
                        <span className="label">{session.councilName}</span>
                        <span className="font-mono text-[12px] text-muted">{formatDate(session.updatedAt)}</span>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-[14px] leading-snug transition-colors group-hover:text-cobalt">
                        {session.title}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-[15px] font-medium">Starter library</h2>
              <Link href="/personas" className="label transition-colors hover:text-ink">
                Browse →
              </Link>
            </div>
            <div>
              {starters.map((persona) => (
                <PersonaRow key={persona.id} persona={persona} />
              ))}
            </div>
          </section>

          <section className="border border-line bg-paper-deep/60 p-5">
            <p className="label">Open source</p>
            <p className="mt-3 text-[14px] leading-relaxed text-ink-soft">
              Councils runs on your machine, your SQLite file, and your model key. Fork it, change
              the starter library, keep the receipts.
            </p>
            <a
              href="https://github.com/oeduardopontes/councils"
              className="btn-link mt-2 !min-h-[36px] text-[13px]"
              target="_blank"
              rel="noreferrer"
            >
              View the repository →
            </a>
          </section>
        </aside>
      </div>
    </div>
  );
}
