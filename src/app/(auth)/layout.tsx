import Link from "next/link";
import { Wordmark } from "@/components/brand";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.02fr_0.98fr]">
      <aside className="relative hidden overflow-hidden bg-ink px-12 py-11 text-paper lg:flex lg:flex-col">
        <Wordmark tone="paper" />
        <div className="pointer-events-none absolute -bottom-52 -right-40 text-paper/[0.12]">
          <svg width="620" height="620" viewBox="0 0 620 620" fill="none" aria-hidden="true">
            <circle cx="310" cy="310" r="268" stroke="currentColor" strokeWidth="1" />
            <circle cx="310" cy="42" r="4" fill="#1f36d6" />
            <circle cx="542" cy="444" r="4" fill="currentColor" />
            <circle cx="78" cy="444" r="4" fill="currentColor" />
          </svg>
        </div>
        <div className="relative mt-auto max-w-[520px] pb-4">
          <p className="label !text-paper/65">Private council · since 2026</p>
          <blockquote className="display mt-6 text-[46px] !leading-[1.04] text-paper">
            The point is not consensus. It is the objection you would not have raised yourself.
          </blockquote>
          <div className="mt-10 flex items-center gap-4 border-t border-paper/15 pt-5">
            <span className="label !text-paper/65">Method</span>
            <p className="text-[13px] leading-snug text-paper/65">
              Every persona is built from what its person actually wrote.
            </p>
          </div>
        </div>
      </aside>

      <main className="flex min-h-screen flex-col px-6 py-8 sm:px-12">
        <div className="lg:hidden">
          <Wordmark />
        </div>
        <div className="mx-auto flex w-full max-w-[404px] flex-1 flex-col justify-center py-14">{children}</div>
        <p className="text-center text-[12px] text-muted">
          Open source · MIT ·{" "}
          <Link href="https://github.com/oeduardopontes/councils" className="text-link" target="_blank" rel="noreferrer">
            GitHub
          </Link>
        </p>
      </main>
    </div>
  );
}
