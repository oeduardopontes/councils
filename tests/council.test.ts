import { describe, expect, it } from "vitest";
import {
  buildRebuttalMessages,
  demoRebuttal,
  demoReply,
  demoSynthesis,
  parseSynthesis,
  personaSystemPrompt,
} from "@/lib/council";
import type { Persona } from "@/lib/types";

function persona(id: string, name: string): Persona {
  return {
    id,
    userId: null,
    name,
    headline: "Operator",
    role: "Operator",
    org: "",
    location: "",
    accent: "cobalt",
    summary: "A clear-eyed operator.",
    oneLiner: "Speed is a system.",
    domains: ["Product"],
    voice: { tone: "Direct", rhythm: "Short", vocabulary: ["system"], moves: ["Names the tradeoff"] },
    worldview: {
      beliefs: ["Speed is a system, not a feeling."],
      heuristics: ["Name the next reversible step."],
      avoids: ["Vagueness"],
    },
    positions: [
      {
        claim: "When a team says it needs to move faster, the delay is usually in decisions, not building.",
        stance: "Instrument the decision queue.",
        source_ids: ["s1"],
      },
    ],
    quotes: [{ text: "Speed is a system.", source_id: "s1" }],
    blindSpots: ["Can underrate morale."],
    style: "Direct.",
    status: "ready",
    isStarter: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

const QUESTION = "My team ships slowly and I keep adding people. Should I hire two more engineers?";

describe("demoReply", () => {
  it("gives each seat a different opener", () => {
    const openers = ["a", "b", "c"].map((_, index) => demoReply(persona(`p${index}`, `P${index}`), QUESTION, index).split("\n")[0]);
    expect(new Set(openers).size).toBe(3);
  });

  it("never speaks draft instructions", () => {
    const reply = demoReply(persona("p1", "Nadia"), QUESTION, 0);
    expect(reply).not.toContain("Extracted offline");
    expect(reply).not.toContain("rewrite it in your own words");
  });

  it("uses a position when it is actually relevant", () => {
    const reply = demoReply(persona("p1", "Nadia"), QUESTION, 0);
    expect(reply).toContain("the delay is usually in decisions");
  });

  it("falls back to a belief when no position is relevant", () => {
    const reply = demoReply(persona("p1", "Nadia"), "Should I take the job in Lisbon?", 0);
    expect(reply).toContain("Speed is a system, not a feeling.");
    expect(reply).not.toContain("the delay is usually in decisions");
  });
});

describe("buildRebuttalMessages", () => {
  it("includes the speaker's opening and the other councillors", () => {
    const messages = buildRebuttalMessages(
      persona("a", "Ada"),
      QUESTION,
      "Two years of savings.",
      "My opening answer.",
      [{ persona: persona("m", "Marcus"), content: "Marcus opening." }],
    );
    expect(messages[0].content).toContain("You are Ada");
    expect(messages[1].content).toContain("My opening answer.");
    expect(messages[1].content).toContain("Marcus — Operator");
    expect(messages[1].content).toContain("80–140 words");
  });
});

describe("demoRebuttal", () => {
  it("answers another councillor by name and stays short", () => {
    const reply = demoRebuttal(
      persona("a", "Ada"),
      QUESTION,
      [{ persona: persona("m", "Marcus"), content: "You are asking the wrong question. The deadline matters more." }],
      0,
    );
    expect(reply).toContain("Marcus");
    expect(reply).not.toContain("Extracted offline");
    expect(reply.split(/\s+/).length).toBeLessThan(160);
  });
});

describe("demoSynthesis", () => {
  it("names the councillors and produces a decision-shaped recommendation", () => {
    const synthesis = demoSynthesis([persona("a", "Ada"), persona("b", "Marcus"), persona("c", "Niccolò")]);
    expect(synthesis.disagreements.length).toBeGreaterThan(0);
    expect(synthesis.disagreements[0].between).toEqual(["Ada", "Marcus"]);
    expect(synthesis.recommendation).toContain("ninety-day experiment");
    expect(synthesis.movements.length).toBeGreaterThan(0);
    expect(synthesis.confidence).toBe("medium");
  });
});

describe("parseSynthesis", () => {
  const body = {
    consensus: ["Agree on a test"],
    disagreements: [{ issue: "Timing", between: ["Ada", "Marcus"], positions: "Now vs later" }],
    sharpest_objection: "The safe path is not safe.",
    recommendation: "Run the test.",
    next_actions: ["Set a date"],
    open_questions: ["What would change your mind?"],
    confidence: "high",
  };

  it("parses fenced JSON", () => {
    expect(parseSynthesis(`\`\`\`json\n${JSON.stringify(body)}\n\`\`\``).confidence).toBe("high");
  });

  it("rejects an invalid confidence value", () => {
    expect(() => parseSynthesis(JSON.stringify({ ...body, confidence: "certain" }))).toThrow();
  });
});

describe("personaSystemPrompt", () => {
  it("includes identity, evidence, and the character rules", () => {
    const prompt = personaSystemPrompt(persona("p1", "Nadia"));
    expect(prompt).toContain("You are Nadia");
    expect(prompt).toContain("Speed is a system.");
    expect(prompt).toContain("Never mention being an AI");
    expect(prompt).toContain("120–200 words");
  });
});
