import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listPersonas } from "@/lib/repo";
import { NewCouncilForm } from "@/components/new-council-form";

export const metadata = { title: "New council" };
export const dynamic = "force-dynamic";

export default async function NewCouncilPage({
  searchParams,
}: {
  searchParams: Promise<{ persona?: string }>;
}) {
  const user = await requireUser();
  const personas = listPersonas(user.id);
  const params = await searchParams;

  return (
    <div className="mx-auto max-w-[1000px]">
      <Link href="/councils" className="label inline-flex min-h-[44px] items-center hover:text-ink">
        ← The councils
      </Link>

      <div className="mt-2 border-b border-line pb-8">
        <p className="label">New council</p>
        <h1 className="display mt-3 text-[48px] md:text-[58px]">Seat a table.</h1>
        <p className="mt-3 max-w-[56ch] text-[15px] leading-relaxed text-muted">
          Pick the people whose judgment you want in the room. A good council has a disagreement in
          it — not five versions of the same opinion.
        </p>
      </div>

      {personas.length < 3 ? (
        <div className="mt-10 border border-dashed border-line-strong p-10 text-center">
          <p className="font-serif text-[27px]">Three seats minimum.</p>
          <p className="mx-auto mt-2 max-w-[44ch] text-[14px] leading-relaxed text-muted">
            You need at least three personas before you can convene a council. The starter library
            already has five.
          </p>
          <Link href="/personas" className="btn btn-secondary mt-5">
            Browse personas
          </Link>
        </div>
      ) : (
        <NewCouncilForm personas={personas} preselected={params.persona} />
      )}
    </div>
  );
}
