import Link from "next/link";
import { Wordmark } from "./brand";

export function SiteHeader({ demo = false }: { demo?: boolean }) {
  return (
    <header className="relative z-30">
      <div className="container-page flex h-[78px] items-center justify-between gap-6">
        <Wordmark />
        <nav className="hidden items-center gap-7 md:flex" aria-label="Main">
          <Link href="/#how" className="inline-flex min-h-[36px] items-center text-[14px] text-muted transition-colors hover:text-ink">
            How it works
          </Link>
          <Link href="/#library" className="inline-flex min-h-[36px] items-center text-[14px] text-muted transition-colors hover:text-ink">
            The library
          </Link>
          {demo ? (
            <Link
              href="/s/demo-session"
              className="inline-flex min-h-[36px] items-center text-[14px] text-muted transition-colors hover:text-ink"
            >
              A session
            </Link>
          ) : null}
          <a
            href="https://github.com/oeduardopontes/councils"
            className="inline-flex min-h-[36px] items-center text-[14px] text-muted transition-colors hover:text-ink"
            rel="noreferrer"
            target="_blank"
          >
            GitHub
          </a>
        </nav>
        <div className="flex items-center gap-3">
          <Link href="/login" className="inline-flex min-h-[36px] items-center text-[13px] text-ink">
            Sign in
          </Link>
          <Link href="/signup" className="btn btn-secondary !min-h-[38px] !px-3.5 !text-[13px]">
            Open a table
          </Link>
        </div>
      </div>
    </header>
  );
}
