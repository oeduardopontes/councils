import { describe, expect, it } from "vitest";
import { buildExtractionMessages, heuristicPersona, parsePersonaJson } from "@/lib/persona";
import { initials, accentFor } from "@/lib/types";

const SOURCE = `I have spent twelve years building product teams inside companies that were convinced they were about to die. The lesson I keep relearning is that speed is not the same thing as urgency. Urgency is a feeling; speed is a system. When a team tells me they need to move faster, I ask them to show me the last three decisions they made and how long each one sat waiting for a meeting. The person who owns the outcome should be the person who can say no to the work.`;

function input() {
  return {
    name: "Nadia Okafor",
    headline: "Operator",
    role: "Operator",
    org: "Independent",
    location: "Lagos",
    sources: [{ id: "s1", kind: "linkedin" as const, title: "Profile", content: SOURCE }],
  };
}

describe("heuristicPersona", () => {
  it("turns the summary into third person", () => {
    const draft = heuristicPersona(input());
    expect(draft.summary.startsWith("They have spent")).toBe(true);
    expect(draft.summary).toContain("they keep relearning");
  });

  it("finds a thesis for the one-liner instead of a keyword dump", () => {
    const draft = heuristicPersona(input());
    expect(draft.oneLiner).toBe("Urgency is a feeling; speed is a system");
  });

  it("does not match domain hints inside other words", () => {
    const draft = heuristicPersona(input());
    expect(draft.domains).not.toContain("AI");
    expect(draft.domains).toContain("Leadership");
  });

  it("carries source ids into positions and quotes", () => {
    const draft = heuristicPersona(input());
    expect(draft.positions.length).toBeGreaterThan(0);
    expect(draft.quotes.length).toBeGreaterThan(0);
    expect(draft.positions[0].source_ids).toEqual(["s1"]);
    expect(draft.quotes[0].source_id).toBe("s1");
  });

  it("rejects an empty source list before extraction", () => {
    expect(() => heuristicPersona({ ...input(), sources: [] })).toThrow();
  });
});

describe("parsePersonaJson", () => {
  it("accepts fenced JSON with extra fields", () => {
    const raw = `Here you go:\n\`\`\`json\n${JSON.stringify({
      name: "Ada",
      headline: "Mathematician",
      one_liner: "Patterns first",
      summary: "A careful mind.",
      domains: ["Computing"],
      voice: { tone: "Precise", rhythm: "Short", vocabulary: ["engine"], moves: ["Distinguish"] },
      worldview: { beliefs: ["Machines execute"], heuristics: ["Model it"], avoids: ["Hype"] },
      positions: [{ claim: "Build the small model", stance: "Test it", source_ids: ["s1"] }],
      quotes: [{ text: "Weave", source_id: "s1" }],
      blind_spots: ["Politics"],
      style: "Lyrical",
      extra: "ignored",
    })}\n\`\`\``;
    const draft = parsePersonaJson(raw);
    expect(draft.name).toBe("Ada");
    expect(draft.domains).toEqual(["Computing"]);
    expect(draft.voice.vocabulary).toEqual(["engine"]);
  });

  it("throws when there is no JSON", () => {
    expect(() => parsePersonaJson("I cannot help with that.")).toThrow();
  });
});

describe("buildExtractionMessages", () => {
  it("labels sources and keeps the identity", () => {
    const messages = buildExtractionMessages(input());
    expect(messages[0].content).toContain("Return ONLY a JSON object");
    expect(messages[1].content).toContain('id="s1"');
    expect(messages[1].content).toContain("Nadia Okafor");
    expect(messages[1].content).toContain("Lagos");
  });
});

describe("small helpers", () => {
  it("builds initials", () => {
    expect(initials("Marcus Aurelius")).toBe("MA");
    expect(initials("Seneca")).toBe("SE");
    expect(initials("  ")).toBe("?");
  });

  it("is deterministic about accents", () => {
    expect(accentFor("Ada Lovelace")).toBe(accentFor("Ada Lovelace"));
  });
});
