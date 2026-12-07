import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { countSessionsForCouncil, listCouncils } from "@/lib/repo";
import { CouncilCard } from "@/components/council-card";

export const metadata = { title: "Councils" };
export const dynamic = "force-dynamic";

export default async function CouncilsPage() {
  const user = await requireUser();
  const councils = listCouncils(user.id);

  return (
    <div>
      <div className="flex flex-col gap-6 border-b border-line pb-9 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="label">The councils</p>
          <h1 className="display mt-4 text-[52px] md:text-[62px]">Tables you have set.</h1>
          <p className="mt-3 max-w-[54ch] text-[16px] leading-relaxed text-muted">
            Three to six people per table. Each council keeps its own history, so you can return to a
            decision a month later.
          </p>
        </div>
        <Link href="/councils/new" className="btn btn-primary self-start md:self-auto">
          New council
        </Link>
      </div>

      {councils.length === 0 ? (
        <div className="mt-12 border border-dashed border-line-strong p-12 text-center">
          <p className="font-serif text-[30px]">No table yet.</p>
          <p className="mx-auto mt-3 max-w-[46ch] text-[14px] leading-relaxed text-muted">
            A council is a small group you trust to disagree with you. Pick three, give them a name,
            and ask the question you have been avoiding.
          </p>
          <Link href="/councils/new" className="btn btn-primary mt-6">
            Convene a council
          </Link>
        </div>
      ) : (
        <div className="mt-10 grid gap-5 sm:grid-cols-2">
          {councils.map((council) => (
            <CouncilCard key={council.id} council={council} sessionCount={countSessionsForCouncil(council.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
