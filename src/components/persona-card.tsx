import Link from "next/link";
import type { Persona } from "@/lib/types";
import { Seal } from "./brand";

export function PersonaCard({ persona, href }: { persona: Persona; href?: string }) {
  return (
    <Link
      href={href ?? `/personas/${persona.id}`}
      className="group card flex h-full flex-col gap-5 p-6 transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-line-strong"
    >
      <div className="flex items-start justify-between gap-3">
        <Seal name={persona.name} accent={persona.accent} size={52} />
        {persona.isStarter ? <span className="label mt-1">Starter</span> : null}
      </div>

      <div className="flex-1">
        <h3 className="font-serif text-[26px] leading-[1.08] tracking-[-0.02em]">{persona.name}</h3>
        <p className="mt-1.5 text-[13px] leading-snug text-muted">{persona.headline}</p>
        <p className="mt-4 text-[15px] leading-[1.55] text-ink-soft">
          {persona.oneLiner || persona.summary}
        </p>
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1.5 border-t border-line pt-4">
        {persona.domains.slice(0, 3).map((domain) => (
          <span key={domain} className="label">
            {domain}
          </span>
        ))}
      </div>
    </Link>
  );
}

export function PersonaRow({ persona }: { persona: Persona }) {
  return (
    <Link
      href={`/personas/${persona.id}`}
      className="group flex items-center gap-4 border-b border-line py-3.5 last:border-b-0"
    >
      <Seal name={persona.name} accent={persona.accent} size={38} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium">{persona.name}</p>
        <p className="truncate text-[13px] text-muted">{persona.headline}</p>
      </div>
      <span className="text-muted transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true">
        →
      </span>
    </Link>
  );
}

export function SealStack({ personas, max = 4 }: { personas: Persona[]; max?: number }) {
  const visible = personas.slice(0, max);
  const rest = personas.length - visible.length;
  return (
    <div className="flex items-center">
      {visible.map((persona, index) => (
        <span
          key={persona.id}
          className={`rounded-full ring-2 ring-surface ${index > 0 ? "-ml-2.5" : ""}`}
          style={{ zIndex: visible.length - index }}
        >
          <Seal name={persona.name} accent={persona.accent} size={34} />
        </span>
      ))}
      {rest > 0 ? (
        <span className="-ml-2.5 grid size-[34px] place-items-center rounded-full border border-line bg-paper-deep font-mono text-[12px] text-muted ring-2 ring-surface">
          +{rest}
        </span>
      ) : null}
    </div>
  );
}
