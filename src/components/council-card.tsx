import Link from "next/link";
import type { CouncilWithMembers } from "@/lib/types";
import { SealStack } from "./persona-card";

export function CouncilCard({ council, sessionCount }: { council: CouncilWithMembers; sessionCount?: number }) {
  return (
    <Link
      href={`/councils/${council.id}`}
      className="group card flex h-full flex-col p-6 transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-line-strong"
    >
      <div className="flex items-start justify-between gap-4">
        <h3 className="font-serif text-[27px] leading-[1.08] tracking-[-0.02em]">{council.name}</h3>
        <span className="mt-1 text-muted transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true">
          →
        </span>
      </div>
      <p className="mt-2 min-h-[44px] text-[14px] leading-[1.55] text-muted">
        {council.description || `${council.members.length} voices, seated together.`}
      </p>

      <div className="mt-auto flex items-end justify-between gap-4 pt-7">
        <SealStack personas={council.members.map((member) => member.persona)} />
        <span className="label pb-1">
          {council.members.length} seats
          {typeof sessionCount === "number"
            ? ` · ${sessionCount} ${sessionCount === 1 ? "session" : "sessions"}`
            : ""}
        </span>
      </div>
    </Link>
  );
}
