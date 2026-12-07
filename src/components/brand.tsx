import Link from "next/link";
import type { Accent } from "@/lib/types";
import { initials } from "@/lib/types";
import { accentHex } from "@/lib/palette";

export function CouncilMark({ size = 22, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="12" cy="3.4" r="1.7" fill="var(--color-cobalt)" />
      <circle cx="19.4" cy="16.2" r="1.7" fill="currentColor" />
      <circle cx="4.6" cy="16.2" r="1.7" fill="currentColor" />
      <circle cx="12" cy="12" r="0.9" fill="currentColor" />
    </svg>
  );
}

export function Wordmark({ href = "/", tone = "ink" }: { href?: string; tone?: "ink" | "paper" }) {
  return (
    <Link
      href={href}
      className="group inline-flex items-center gap-2.5"
      aria-label="Councils home"
    >
      <CouncilMark size={21} className={tone === "paper" ? "text-paper" : "text-ink"} />
      <span
        className={`text-[20px] font-semibold tracking-[-0.03em] ${
          tone === "paper" ? "text-paper" : "text-ink"
        }`}
      >
        councils
        <span className={tone === "paper" ? "text-brass-light" : "text-cobalt"}>.</span>
      </span>
    </Link>
  );
}

export function Seal({
  name,
  accent,
  size = 48,
  className = "",
}: {
  name: string;
  accent: Accent;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={`seal ${className}`}
      style={{
        ["--seal" as string]: accentHex(accent),
        width: size,
        height: size,
        fontSize: Math.max(12, Math.round(size * 0.36)),
      }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}
