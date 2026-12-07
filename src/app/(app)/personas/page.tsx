import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listPersonas } from "@/lib/repo";
import { PersonaCard } from "@/components/persona-card";

export const metadata = { title: "Personas" };
export const dynamic = "force-dynamic";

export default async function PersonasPage() {
  const user = await requireUser();
  const personas = listPersonas(user.id);
  const own = personas.filter((persona) => !persona.isStarter);
  const starters = personas.filter((persona) => persona.isStarter);

  return (
    <div>
      <div className="flex flex-col gap-6 border-b border-line pb-9 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="label">The library</p>
          <h1 className="display mt-4 text-[52px] md:text-[62px]">Minds you can seat.</h1>
          <p className="mt-3 max-w-[54ch] text-[16px] leading-relaxed text-muted">
            A persona is a small model of how someone argues: what they believe, what they notice,
            and what they would refuse to say.
          </p>
        </div>
        <Link href="/personas/new" className="btn btn-primary self-start md:self-auto">
          Add a persona
        </Link>
      </div>

      <section className="mt-10">
        <div className="mb-5 flex items-baseline justify-between">
          <h2 className="text-[15px] font-medium">Your personas</h2>
          <span className="label">{own.length === 0 ? "None yet" : `${own.length} saved`}</span>
        </div>

        {own.length === 0 ? (
          <div className="card border-dashed p-8 md:p-10">
            <p className="font-serif text-[26px]">Start with someone you actually quote.</p>
            <p className="mt-2 max-w-[58ch] text-[14px] leading-relaxed text-muted">
              Paste a LinkedIn profile, a thread, an essay, or a talk transcript. We extract the
              voice, the beliefs, the recurring arguments — and keep the sentences that prove them.
            </p>
            <Link href="/personas/new" className="btn btn-secondary mt-5">
              Build your first persona
            </Link>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {own.map((persona) => (
              <PersonaCard key={persona.id} persona={persona} />
            ))}
          </div>
        )}
      </section>

      <section className="mt-16">
        <div className="mb-5 flex items-baseline justify-between">
          <div>
            <h2 className="text-[15px] font-medium">The starter library</h2>
            <p className="mt-1 text-[13px] text-muted">
              Public-domain voices, built to show what a good persona looks like.
            </p>
          </div>
          <span className="label">{starters.length} voices</span>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {starters.map((persona) => (
            <PersonaCard key={persona.id} persona={persona} />
          ))}
        </div>
      </section>
    </div>
  );
}
