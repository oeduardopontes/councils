import type { Accent } from "@/lib/types";

export const ACCENT_HEX: Record<Accent, string> = {
  cobalt: "#1f36d6",
  moss: "#47663f",
  clay: "#a24c2e",
  brass: "#7d5a1c",
  plum: "#6c3f6f",
  slate: "#4b5563",
};

export function accentHex(accent: Accent): string {
  return ACCENT_HEX[accent] ?? ACCENT_HEX.cobalt;
}
