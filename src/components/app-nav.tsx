"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/app/actions";
import { Wordmark } from "./brand";

const LINKS = [
  { href: "/dashboard", label: "Table" },
  { href: "/personas", label: "Personas" },
  { href: "/councils", label: "Councils" },
  { href: "/settings", label: "Settings" },
];

export function AppNav({ user }: { user: { name: string; email: string } }) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/95">
      <div className="container-page flex h-[62px] items-center justify-between gap-6">
        <div className="flex items-center gap-8">
          <Wordmark />
          <nav className="hidden items-center gap-6 md:flex" aria-label="Main">
            {LINKS.map((link) => {
              const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`inline-flex min-h-[36px] items-center text-[14px] transition-colors ${
                    active ? "text-ink" : "text-muted hover:text-ink"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-4">
          <span className="hidden text-[13px] text-muted sm:inline">{user.name}</span>
          <form action={logoutAction}>
            <button type="submit" className="label transition-colors hover:text-ink">
              Sign out
            </button>
          </form>
        </div>
      </div>

      <nav className="container-page flex gap-5 overflow-x-auto border-t border-line py-2 md:hidden" aria-label="Main">
        {LINKS.map((link) => {
          const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`whitespace-nowrap text-[13px] ${active ? "text-ink" : "text-muted"}`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
