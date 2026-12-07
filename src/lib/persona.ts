import { z } from "zod";
import { chatComplete } from "./llm";
import type { PersonaDraft, SourceKind } from "./types";
import { emptyDraft } from "./types";

export const personaDraftSchema = z.object({
  name: z.string().min(1),
  headline: z.string().default(""),
  one_liner: z.string().default(""),
  summary: z.string().default(""),
  domains: z.array(z.string()).default([]),
  voice: z
    .object({
      tone: z.string().default(""),
      rhythm: z.string().default(""),
      vocabulary: z.array(z.string()).default([]),
      moves: z.array(z.string()).default([]),
    })
    .default({ tone: "", rhythm: "", vocabulary: [], moves: [] }),
  worldview: z
    .object({
      beliefs: z.array(z.string()).default([]),
      heuristics: z.array(z.string()).default([]),
      avoids: z.array(z.string()).default([]),
    })
    .default({ beliefs: [], heuristics: [], avoids: [] }),
  positions: z
    .array(
      z.object({
        claim: z.string(),
        stance: z.string().default(""),
        source_ids: z.array(z.string()).default([]),
      }),
    )
    .default([]),
  quotes: z.array(z.object({ text: z.string(), source_id: z.string().default("") })).default([]),
  blind_spots: z.array(z.string()).default([]),
  style: z.string().default(""),
});

export interface ExtractionSource {
  id: string;
  kind: SourceKind;
  title: string;
  content: string;
}

export interface ExtractionInput {
  name: string;
  headline?: string;
  role?: string;
  org?: string;
  location?: string;
  sources: ExtractionSource[];
}

const MAX_SOURCE_CHARS = 12_000;
const MAX_TOTAL_CHARS = 48_000;

export function buildExtractionMessages(input: ExtractionInput) {
  let budget = MAX_TOTAL_CHARS;
  const blocks: string[] = [];
  for (const source of input.sources) {
    if (budget <= 0) break;
    const content = source.content.slice(0, Math.min(MAX_SOURCE_CHARS, budget));
    budget -= content.length;
    blocks.push(
      `<source id="${source.id}" kind="${source.kind}" title="${source.title.replace(/"/g, "'")}">\n${content}\n</source>`,
    );
  }

  const identity = [
    `Name: ${input.name}`,
    input.headline ? `Headline: ${input.headline}` : "",
    input.role ? `Role: ${input.role}` : "",
    input.org ? `Organization: ${input.org}` : "",
    input.location ? `Location: ${input.location}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const system = `You build "council personas": compressed, evidence-grounded models of how a specific person thinks and sounds, used to give advice in their voice.

You are not writing a biography or a caricature. You are extracting the machinery of their thinking: what they believe, how they argue, what they notice, what they would refuse to say.

Return ONLY a JSON object. No markdown fences, no commentary.

Shape:
{
  "name": string,
  "headline": string,              // one line: role + domain, <= 80 chars
  "one_liner": string,             // their thesis in <= 90 chars, no period needed
  "summary": string,               // 2-3 sentences, third person, what they are like to consult
  "domains": string[],             // 3-5 short labels
  "voice": {
    "tone": string,                // one sentence
    "rhythm": string,              // one sentence about sentence length / structure
    "vocabulary": string[],        // 4-8 characteristic words or phrases
    "moves": string[]              // 3-5 recurring argumentative moves
  },
  "worldview": {
    "beliefs": string[],           // 3-5 first-order beliefs
    "heuristics": string[],        // 3-5 rules of thumb they actually apply
    "avoids": string[]             // 2-4 things they refuse or distrust
  },
  "positions": [                   // 3-6 specific positions, each a claim + how they'd argue it
    { "claim": string, "stance": string, "source_ids": string[] }
  ],
  "quotes": [                      // 2-5 VERBATIM spans from the sources
    { "text": string, "source_id": string }
  ],
  "blind_spots": string[],         // 2-3 honest limitations of this worldview
  "style": string                  // one sentence of delivery notes for an actor playing them
}

Rules:
- Ground every claim in the supplied material. Do not invent biography, credentials, or quotes.
- Quotes must be exact spans copied from the sources, and source_id must be one of the ids given.
- Positions should be specific enough to disagree with.
- Blind spots are limitations, not insults.
- Write in English, even if the sources are in another language. Quotes must stay verbatim in the source language; do not manufacture an English "quote".
- Never use horoscope language ("visionary", "passionate", "thought leader"). Name the actual belief.`;

  const user = `Build the persona for this person.\n\n${identity}\n\nSOURCES:\n${blocks.join("\n\n")}`;

  return [
    { role: "system" as const, content: system },
    { role: "user" as const, content: user },
  ];
}

export function parsePersonaJson(raw: string): PersonaDraft {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) text = fence[1].trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("The model did not return JSON.");
  const parsed = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  const result = personaDraftSchema.parse(parsed);
  return normalizeDraft(result);
}

export function normalizeDraft(raw: z.infer<typeof personaDraftSchema>): PersonaDraft {
  return {
    name: raw.name.trim(),
    headline: raw.headline.trim(),
    role: "",
    org: "",
    location: "",
    oneLiner: raw.one_liner.trim(),
    summary: raw.summary.trim(),
    domains: dedupe(raw.domains.map((d) => d.trim()).filter(Boolean)).slice(0, 6),
    voice: {
      tone: raw.voice.tone.trim(),
      rhythm: raw.voice.rhythm.trim(),
      vocabulary: dedupe(raw.voice.vocabulary.map((v) => v.trim()).filter(Boolean)).slice(0, 10),
      moves: dedupe(raw.voice.moves.map((v) => v.trim()).filter(Boolean)).slice(0, 6),
    },
    worldview: {
      beliefs: dedupe(raw.worldview.beliefs.map((v) => v.trim()).filter(Boolean)).slice(0, 6),
      heuristics: dedupe(raw.worldview.heuristics.map((v) => v.trim()).filter(Boolean)).slice(0, 6),
      avoids: dedupe(raw.worldview.avoids.map((v) => v.trim()).filter(Boolean)).slice(0, 5),
    },
    positions: raw.positions
      .filter((p) => p.claim.trim())
      .slice(0, 8)
      .map((p) => ({ claim: p.claim.trim(), stance: p.stance.trim(), source_ids: p.source_ids })),
    quotes: raw.quotes
      .filter((q) => q.text.trim())
      .slice(0, 6)
      .map((q) => ({ text: q.text.trim(), source_id: q.source_id })),
    blindSpots: dedupe(raw.blind_spots.map((v) => v.trim()).filter(Boolean)).slice(0, 5),
    style: raw.style.trim(),
  };
}

function dedupe(values: string[]): string[] {
  return [...new Set(values.map((v) => v.trim()).filter(Boolean))];
}

export async function extractPersona(input: ExtractionInput): Promise<PersonaDraft> {
  if (input.sources.length === 0) throw new Error("Add at least one source before extracting a persona.");
  const messages = buildExtractionMessages(input);
  const raw = await chatComplete(messages, { temperature: 0.3, maxTokens: 2200 });
  try {
    return parsePersonaJson(raw);
  } catch (firstError) {
    const retry = await chatComplete(
      [
        ...messages,
        { role: "assistant" as const, content: raw.slice(0, 4000) },
        {
          role: "user" as const,
          content: `That response was invalid: ${firstError instanceof Error ? firstError.message : "unknown error"}. Return the JSON object only, with every required field present.`,
        },
      ],
      { temperature: 0.1, maxTokens: 2200 },
    );
    return parsePersonaJson(retry);
  }
}

const STOPWORDS = new Set(
  `the a an and or but if then than that this these those for from with without into onto about above after again against all am is are was were be been being because been before below between both by can could did do does doing down during each few further had has have having he her here hers herself him himself his how i in its itself just me more most my myself no nor not now of off on once only other ought our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself yourselves`
    .split(/\s+/)
    .filter(Boolean),
);

const DOMAIN_HINTS: Record<string, string[]> = {
  Leadership: ["team", "leader", "manage", "manager", "culture", "decision", "delegate"],
  Product: ["product", "user", "customer", "feature", "roadmap", "feedback"],
  Design: ["design", "interface", "visual", "type", "layout", "craft"],
  Engineering: ["code", "engineer", "system", "technical", "build", "architecture"],
  Marketing: ["marketing", "audience", "brand", "content", "story", "channel"],
  Sales: ["sales", "client", "deal", "pipeline", "close", "pricing"],
  Finance: ["money", "revenue", "cost", "budget", "invest", "profit"],
  Hiring: ["hire", "candidate", "interview", "recruit", "talent"],
  Strategy: ["strategy", "market", "competition", "position", "advantage"],
  Writing: ["write", "writing", "essay", "book", "sentence", "read"],
  Health: ["health", "sleep", "exercise", "energy", "stress", "habit"],
  Music: ["music", "track", "sound", "song", "studio", "listen"],
  Education: ["learn", "teach", "school", "student", "education", "practice"],
  Investing: ["invest", "portfolio", "risk", "return", "asset"],
  Startups: ["startup", "founder", "venture", "fundraise", "runway"],
  AI: ["ai", "model", "agent", "automation", "machine", "intelligence"],
};

function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=["'(]?[A-Z0-9])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 30 && s.length < 400);
}

function topKeywords(text: string, count: number): string[] {
  const words = text.toLowerCase().match(/[a-z][a-z'-]{3,}/g) ?? [];
  const freq = new Map<string, number>();
  for (const word of words) {
    if (STOPWORDS.has(word)) continue;
    freq.set(word, (freq.get(word) ?? 0) + 1);
  }
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([word]) => word);
}

function thirdPerson(text: string): string {
  return text
    .replace(/\bI am\b/g, "They are")
    .replace(/\bI was\b/g, "They were")
    .replace(/\bI'm\b/g, "They're")
    .replace(/\bI've\b/g, "They've")
    .replace(/\bI'd\b/g, "They'd")
    .replace(/\bI'll\b/g, "They'll")
    .replace(/\bI\b/g, "They")
    .replace(/\bmy\b/g, "their")
    .replace(/\bMy\b/g, "Their")
    .replace(/\bme\b/g, "them")
    .replace(/\bmyself\b/g, "themselves")
    .replace(/\bwe\b/g, "they")
    .replace(/\bWe\b/g, "They")
    .replace(/\bour\b/g, "their")
    .replace(/\bOur\b/g, "Their")
    .replace(/([a-z,;:]\s+)They\b/g, "$1they")
    .replace(/([a-z,;:]\s+)Their\b/g, "$1their");
}

export function heuristicPersona(input: ExtractionInput): PersonaDraft {
  if (input.sources.length === 0) throw new Error("Add at least one source before extracting a persona.");
  const draft = emptyDraft();
  draft.name = input.name.trim();
  draft.headline = input.headline?.trim() || "Persona from supplied material";

  const allText = input.sources.map((s) => s.content).join("\n\n");
  const allSentences = sentences(allText);
  const firstPerson = allSentences.filter((s) => /\b(I|my|me|we|our)\b/.test(s));
  const claims = firstPerson.length >= 2 ? firstPerson : allSentences;
  const keywordList = topKeywords(allText, 10);

  const lower = allText.toLowerCase();
  const countWord = (word: string) => (lower.match(new RegExp(`\\b${word}\\b`, "g")) ?? []).length;
  const domains = Object.entries(DOMAIN_HINTS)
    .map(([domain, words]) => ({
      domain,
      score: words.reduce((total, word) => total + countWord(word), 0),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((entry) => entry.domain);

  draft.summary = thirdPerson(allSentences.slice(0, 2).join(" ")).slice(0, 420);
  const thesis = allSentences
    .filter(
      (sentence) =>
        sentence.length >= 32 &&
        sentence.length <= 120 &&
        /\b(is|are|was|were|means|requires|comes from)\b/i.test(sentence) &&
        !/^I\b/.test(sentence),
    )
    .sort((a, b) => a.length - b.length)[0];
  draft.oneLiner = thesis ? thesis.replace(/[.!?]$/, "") : "";
  draft.domains = domains.length > 0 ? domains : keywordList.slice(0, 3).map((word) => word[0].toUpperCase() + word.slice(1));
  draft.voice = {
    tone: "Direct, first person, argumentative.",
    rhythm: "Drafted offline from the supplied text — revise after reading.",
    vocabulary: keywordList.slice(0, 6),
    moves: ["States a position and defends it", "Uses a concrete example", "Returns to a core principle"],
  };
  draft.worldview = {
    beliefs: claims.slice(0, 3).map((s) => s.slice(0, 220)),
    heuristics: allSentences
      .filter((s) => /\b(should|must|never|always|need to|have to|the key is)\b/i.test(s))
      .slice(0, 3)
      .map((s) => s.slice(0, 220)),
    avoids: [],
  };
  draft.positions = claims.slice(0, 3).map((claim, index) => ({
    claim: claim.slice(0, 220),
    stance: "Extracted offline. Read it, then rewrite it in your own words.",
    source_ids: [input.sources[Math.min(index, input.sources.length - 1)].id],
  }));
  draft.quotes = claims.slice(0, 2).map((text, index) => ({
    text: text.slice(0, 240),
    source_id: input.sources[Math.min(index, input.sources.length - 1)].id,
  }));
  draft.blindSpots = [];
  draft.style = "Drafted offline. Add a model key in Settings for a sharper persona.";
  return draft;
}
