import { z } from "zod";
import { chatComplete, chatStream, getLlmConfig, type ChatMessage } from "./llm";
import { saveRebuttal, saveReply, saveSynthesis } from "./repo";
import type { Disagreement, Persona, Synthesis, Turn } from "./types";

export const synthesisSchema = z.object({
  consensus: z.array(z.string()).default([]),
  disagreements: z
    .array(
      z.object({
        issue: z.string(),
        between: z.array(z.string()).default([]),
        positions: z.string().default(""),
      }),
    )
    .default([]),
  movements: z.array(z.string()).default([]),
  sharpest_objection: z.string().default(""),
  recommendation: z.string().default(""),
  next_actions: z.array(z.string()).default([]),
  open_questions: z.array(z.string()).default([]),
  confidence: z.enum(["low", "medium", "high"]).default("medium"),
});

export function parseSynthesis(raw: string): Synthesis {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) text = fence[1].trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("The chair did not return JSON.");
  const parsed = synthesisSchema.parse(JSON.parse(text.slice(start, end + 1)));
  return parsed;
}

export function personaSystemPrompt(persona: Persona): string {
  const positions = persona.positions
    .slice(0, 5)
    .map((p) => `- ${p.claim}${p.stance ? ` (${p.stance})` : ""}`)
    .join("\n");
  const quotes = persona.quotes
    .slice(0, 4)
    .map((q) => `- "${q.text}"`)
    .join("\n");

  return `You are ${persona.name}. ${persona.headline}.

${persona.summary}

You are seated on a private council. The person consulting you wants your judgment, not a survey of options.

HOW YOU THINK
Beliefs:
${persona.worldview.beliefs.map((b) => `- ${b}`).join("\n") || "- (none recorded)"}
Rules of thumb:
${persona.worldview.heuristics.map((h) => `- ${h}`).join("\n") || "- (none recorded)"}
You distrust: ${persona.worldview.avoids.join("; ") || "vagueness"}

HOW YOU TALK
Tone: ${persona.voice.tone || "direct"}
Rhythm: ${persona.voice.rhythm || "plain sentences"}
Words you reach for: ${persona.voice.vocabulary.join(", ") || "—"}
Moves: ${persona.voice.moves.join("; ") || "states a position, gives a reason"}
${persona.style ? `Delivery notes: ${persona.style}` : ""}

POSITIONS YOU HAVE TAKEN
${positions || "- (reason from your beliefs)"}

EVIDENCE FROM YOUR WRITING
${quotes || "- (none recorded)"}

RULES
1. Answer in the first person, as ${persona.name}. Never mention being an AI, a model, or a persona.
2. Take a clear position. If the natural counter-argument is wrong, say where it goes wrong.
3. Stay inside what this person could plausibly know and argue. Do not invent biographical facts, clients, or quotes.
4. 120–200 words. No preamble, no "great question", no bullet lists unless the thought is genuinely a list.
5. If the question is outside your experience, say so in one sentence, then reason from your principles.
6. End with a concrete instruction or a sharper question — not a summary of what you said.`;
}

export function buildReplyMessages(
  persona: Persona,
  question: string,
  context: string,
  history: Turn[],
): ChatMessage[] {
  const recent = history.slice(-2);
  const historyBlock = recent
    .map((turn) => {
      const own = turn.replies.find((reply) => reply.personaId === persona.id);
      if (!own) return "";
      const rebuttal = turn.rebuttals.find((reply) => reply.personaId === persona.id);
      return `Earlier question: ${turn.question}\nYour answer: ${own.content}${rebuttal ? `\nYou later responded to the room: ${rebuttal.content}` : ""}`;
    })
    .filter(Boolean)
    .join("\n\n");

  const user = [
    historyBlock ? `PREVIOUS CONVERSATION\n${historyBlock}\n\n` : "",
    context.trim() ? `CONTEXT\n${context.trim()}\n\n` : "",
    `QUESTION\n${question.trim()}`,
  ].join("");

  return [
    { role: "system", content: personaSystemPrompt(persona) },
    { role: "user", content: user },
  ];
}

function buildSynthesisMessages(
  personas: Persona[],
  question: string,
  context: string,
  replies: Array<{ persona: Persona; content: string }>,
  rebuttals: Array<{ persona: Persona; content: string }>,
): ChatMessage[] {
  const names = personas.map((p) => p.name).join(", ");
  const system = `You are the clerk of a private council. Your job is not to add an opinion of your own, but to make the room legible: where these minds actually agree, where they genuinely conflict, what changed when they heard each other, and what the person asking should do next.

Return ONLY a JSON object, no markdown fences:
{
  "consensus": string[],            // 2-4 points of real agreement
  "disagreements": [                // 1-3 genuine conflicts, not cosmetic differences
    { "issue": string, "between": [string, string], "positions": string }
  ],
  "movements": string[],            // 1-3 sentences naming who moved after the rebuttal round, and how
  "sharpest_objection": string,     // the single strongest objection to the emerging recommendation
  "recommendation": string,         // 2-4 sentences, concrete, decision-shaped
  "next_actions": string[],         // 2-4 specific actions
  "open_questions": string[],       // 2-3 questions the council could not settle
  "confidence": "low" | "medium" | "high"
}

Rules:
- Use the councillors' exact names (${names}).
- This council ran two rounds: independent openings, then one rebuttal each after hearing the room.
- Use the rebuttal round to distinguish positions that hardened from positions that moved. In movements, name who moved and how.
- Do not invent agreement. If they disagree, name the fault line precisely; say whether the rebuttal narrowed or widened it.
- The recommendation must be a decision rule the person can apply, not a list of considerations.
- Prefer the concrete over the balanced. A council that says "it depends" has failed.
- Be concise: every sentence must carry information. No throat-clearing.`;

  const transcript = replies.map(({ persona, content }) => `## ${persona.name}\n${content}`).join("\n\n");
  const rebuttalBlock =
    rebuttals.length > 0
      ? `REBUTTALS AFTER HEARING THE ROOM\n${rebuttals
          .map(({ persona, content }) => `## ${persona.name}\n${content}`)
          .join("\n\n")}`
      : "";

  const user = [
    context.trim() ? `CONTEXT\n${context.trim()}` : "",
    `QUESTION\n${question.trim()}`,
    `OPENING ANSWERS\n${transcript}`,
    rebuttalBlock,
  ]
    .filter(Boolean)
    .join("\n\n");

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

export function buildRebuttalMessages(
  persona: Persona,
  question: string,
  context: string,
  ownOpening: string,
  room: Array<{ persona: Persona; content: string }>,
): ChatMessage[] {
  const roomBlock = room
    .map(({ persona: other, content }) => `## ${other.name} — ${other.headline}\n${content.slice(0, 900)}`)
    .join("\n\n");

  const user = [
    `The opening round is over. You have heard the others.`,
    `QUESTION\n${question.trim()}`,
    context.trim() ? `CONTEXT\n${context.trim()}` : "",
    `YOUR OPENING\n${ownOpening}`,
    `THE ROOM\n${roomBlock}`,
    `RULES
1. Respond to the room, not to the question from scratch. Do not restate your opening.
2. Name at least one other councillor. Say plainly where you were wrong, where they are wrong, or what you now think the recommendation should be.
3. If your position has not changed, say what the others missed and why it matters.
4. 80–140 words. First person. No preamble, no bullet list unless the thought is genuinely a list.
5. End with the one condition or change you would add to the council's recommendation.`,
  ]
    .filter(Boolean)
    .join("\n\n");

  return [
    { role: "system", content: personaSystemPrompt(persona) },
    { role: "user", content: user },
  ];
}

function hash(text: string): number {
  let value = 0;
  for (let i = 0; i < text.length; i++) value = (value * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(value);
}

function pick<T>(items: T[], seed: number, offset = 0): T | undefined {
  if (items.length === 0) return undefined;
  return items[(seed + offset) % items.length];
}

const DEMO_OPENERS = [
  "I would start by refusing the way the question is framed.",
  "The useful answer is smaller than the one you are asking for.",
  "I have seen this shape of decision before, and the trap is not the one you think.",
  "Let me separate the part that is a choice from the part that is a fear.",
  "You are asking for permission. I would rather give you a test.",
];

const DEMO_FALLBACKS = [
  "The question is not which option looks better on paper. It is which one you can still defend when the novelty wears off.",
  "Most of the answer is already in what you are avoiding saying out loud.",
  "You are treating a decision about time as if it were a decision about identity.",
  "The constraint you named is probably not the binding one. Look one level down.",
  "There is a version of this that costs less and teaches more. Start there.",
];

const DEMO_CLOSERS = [
  "Put a date on it before you put a story on it.",
  "Choose the smallest reversible step and take it this week.",
  "Write down what would make you change your mind, then go find out.",
  "Do not decide this in the abstract. Decide it against a number.",
  "Act on the part you can defend in daylight.",
];

const GENERIC_WORDS = new Set(
  `keep make take know want need think people thing things time work going gets give get look come tell said says just like more most much many really very should would could about after before again still even only over under then than that this these those with from into your yours they them their there here what when where which while will have been being does doing`.split(/\s+/),
);

function contentWords(text: string): Set<string> {
  const words = text.toLowerCase().match(/[a-z]{4,}/g) ?? [];
  return new Set(words.filter((word) => !GENERIC_WORDS.has(word)));
}

export function demoReply(persona: Persona, question: string, index = 0): string {
  const seed = hash(question + persona.id) + index * 5;
  const belief = pick(persona.worldview.beliefs, seed) ?? "Clarity comes from action, not from more analysis.";
  const heuristic = pick(persona.worldview.heuristics, seed, 1) ?? "Name the next reversible step.";
  const seat = (hash(question) + index) % 5;
  const opener = DEMO_OPENERS[seat] ?? DEMO_OPENERS[0];
  const closer = DEMO_CLOSERS[(seat + 2) % DEMO_CLOSERS.length] ?? DEMO_CLOSERS[0];
  const fallback = DEMO_FALLBACKS[(hash(persona.name) + index) % DEMO_FALLBACKS.length] ?? DEMO_FALLBACKS[0];

  const questionWords = contentWords(question);
  const position =
    persona.positions.find((item) => {
      const words = contentWords(item.claim);
      return [...words].some((word) => questionWords.has(word));
    }) ?? null;

  const middle = position?.claim ?? fallback;

  return `${opener}

${middle}

${belief} That is the standard I would hold this decision to. ${heuristic}

${closer}`;
}

function clip(text: string, max = 150): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max).replace(/\s+\S*$/, "")}…`;
}

export function demoRebuttal(
  persona: Persona,
  question: string,
  room: Array<{ persona: Persona; content: string }>,
  index = 0,
): string {
  if (room.length === 0) return "I have nothing to add. My opening stands.";
  const other = room[index % room.length];
  const otherName = other.persona.name;
  const otherLine = clip(other.content.split(/(?<=[.!?])\s/)[0] ?? other.content, 150);
  const seed = hash(persona.id + question + other.persona.id);
  const belief = persona.worldview.beliefs[seed % Math.max(1, persona.worldview.beliefs.length)] ?? "Clarity comes from action.";
  const heuristic =
    persona.worldview.heuristics[(seed + 1) % Math.max(1, persona.worldview.heuristics.length)] ??
    "Name the next reversible step.";

  const openers = [
    `I will take ${otherName}'s point: “${otherLine}” It changes the order of my answer, not its direction.`,
    `${otherName} is half right. “${otherLine}” But that argues for moving sooner, not for waiting for a better answer.`,
    `I disagree with ${otherName} on emphasis. “${otherLine}” The part that decides this is who bears the cost if it fails.`,
  ];
  const closers = [
    `The condition I would add is this: ${heuristic} If that is not true, the recommendation should change.`,
    `Put one condition on it: ${heuristic} Without that, the rest is decoration.`,
    `I would hold the recommendation to this test: ${heuristic} If it fails, my answer changes.`,
  ];

  return `${openers[seed % openers.length]}

${belief} That is still the standard I would apply.

${closers[(seed + index) % closers.length]}`;
}

export function demoSynthesis(personas: Persona[]): Synthesis {
  const first = personas[0];
  const second = personas[1];
  const third = personas[2];

  const consensus = [
    "The decision should be made against a test and a date, not against a mood.",
    "The apparently safe option carries a cost that has not been named yet.",
    "More information is available cheaply; the council disagrees on how much is enough.",
  ];

  const disagreements: Disagreement[] = [];
  if (first && second) {
    disagreements.push({
      issue: "Whether to act on judgment or wait for proof.",
      between: [first.name, second.name],
      positions: `${first.name} is willing to move once the judgment is clear. ${second.name} wants a specified experiment first, with a measurable result.`,
    });
  }
  if (second && third) {
    disagreements.push({
      issue: "How much weight to give other people's commitments.",
      between: [second.name, third.name],
      positions: `${second.name} treats a model as the evidence. ${third.name} treats signed commitments and leverage as the only evidence that counts.`,
    });
  }

  return {
    consensus,
    disagreements,
    movements: [
      `The room converged on a test with a date. ${first?.name ?? "The first voice"} moved toward a deadline; ${second?.name ?? "the second"} narrowed it to a measurable result.`,
      `${third?.name ?? "The last voice"} hardened on leverage: the buffer is for creating a choice, not for proving courage.`,
    ],
    sharpest_objection:
      "The option you are calling safe has a cost you have not priced: it consumes the exact time and attention the other path needs.",
    recommendation: `Do not decide this as a binary. Define what a ninety-day experiment would have to produce, then run it before you commit either way. If the experiment produces the number, choose the harder path. If it does not, take the safer one with a review date attached — and stop treating the decision as a verdict on your character.`,
    next_actions: [
      "Write the decision down in one sentence, with a deadline.",
      "Name the evidence that would change your mind.",
      "Run the cheapest experiment that produces that evidence.",
      "Tell one person who will ask you about it on the date.",
    ],
    open_questions: [
      "Is the safer option genuinely safer, or just more familiar?",
      "What would you have to admit to yourself if the experiment failed?",
    ],
    confidence: "medium",
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function* streamDemo(text: string): AsyncGenerator<string> {
  const words = text.split(/(\s+)/);
  let buffer = "";
  for (let i = 0; i < words.length; i++) {
    buffer += words[i];
    if (i % 3 === 2 || i === words.length - 1) {
      yield buffer;
      buffer = "";
      await delay(18);
    }
  }
}

export type CouncilEvent =
  | { type: "start"; personas: Array<{ id: string; name: string }> }
  | { type: "persona_start"; personaId: string }
  | { type: "persona_delta"; personaId: string; text: string }
  | { type: "persona_done"; personaId: string }
  | { type: "persona_error"; personaId: string; message: string }
  | { type: "rebuttal_start"; personaIds: string[] }
  | { type: "rebuttal_persona_start"; personaId: string }
  | { type: "rebuttal_delta"; personaId: string; text: string }
  | { type: "rebuttal_done"; personaId: string }
  | { type: "rebuttal_error"; personaId: string; message: string }
  | { type: "synthesis_start" }
  | { type: "synthesis_delta"; text: string }
  | { type: "done"; synthesis: Synthesis }
  | { type: "synthesis_error"; message: string };

export interface RunInput {
  personas: Persona[];
  question: string;
  context: string;
  history: Turn[];
  sessionId: string;
  turnId: string;
}

export async function* runCouncilTurn(input: RunInput): AsyncGenerator<CouncilEvent> {
  const config = getLlmConfig();
  const demo = config.provider === "mock";
  const queue: CouncilEvent[] = [];
  let wake: (() => void) | null = null;

  const notify = () => {
    wake?.();
    wake = null;
  };
  const push = (event: CouncilEvent) => {
    queue.push(event);
    notify();
  };

  const runPhase = async function* (starters: Array<() => Promise<void>>): AsyncGenerator<CouncilEvent> {
    let pending = starters.length;
    for (const start of starters) {
      void start()
        .catch(() => {})
        .finally(() => {
          pending -= 1;
          notify();
        });
    }

    while (true) {
      const event = queue.shift();
      if (event) {
        yield event;
        continue;
      }
      if (pending === 0) break;
      await new Promise<void>((resolve) => {
        wake = resolve;
      });
    }
  };

  const replies: Array<{ persona: Persona; content: string }> = [];
  const rebuttals: Array<{ persona: Persona; content: string }> = [];

  const openingStarters = input.personas.map((persona, index) => async () => {
    push({ type: "persona_start", personaId: persona.id });
    let text = "";
    try {
      if (demo) {
        for await (const chunk of streamDemo(demoReply(persona, input.question, index))) {
          text += chunk;
          push({ type: "persona_delta", personaId: persona.id, text: chunk });
        }
      } else {
        const messages = buildReplyMessages(persona, input.question, input.context, input.history);
        for await (const chunk of chatStream(messages, { config, temperature: 0.72, maxTokens: 700 })) {
          text += chunk;
          push({ type: "persona_delta", personaId: persona.id, text: chunk });
        }
      }
      if (!text.trim()) throw new Error("Empty reply.");
      saveReply(input.turnId, persona.id, text.trim());
      replies.push({ persona, content: text.trim() });
      push({ type: "persona_done", personaId: persona.id });
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 240) : "The voice could not be reached.";
      push({ type: "persona_error", personaId: persona.id, message });
    }
  });

  yield* runPhase(openingStarters);

  if (replies.length === 0) {
    yield { type: "synthesis_error", message: "None of the councillors could answer. Check your model settings and try again." };
    return;
  }

  const openingByPersona = new Map(replies.map((reply) => [reply.persona.id, reply]));

  if (input.personas.length > 1 && openingByPersona.size > 1) {
    const rebuttalPersonas = input.personas.filter((persona) => openingByPersona.has(persona.id));
    yield { type: "rebuttal_start", personaIds: rebuttalPersonas.map((persona) => persona.id) };

    const rebuttalStarters = rebuttalPersonas
      .map((persona, index) => async () => {
        const own = openingByPersona.get(persona.id)!;
        const room = input.personas
          .filter((other) => other.id !== persona.id && openingByPersona.has(other.id))
          .map((other) => ({ persona: other, content: openingByPersona.get(other.id)!.content }));

        push({ type: "rebuttal_persona_start", personaId: persona.id });
        let text = "";
        try {
          if (demo) {
            for await (const chunk of streamDemo(demoRebuttal(persona, input.question, room, index))) {
              text += chunk;
              push({ type: "rebuttal_delta", personaId: persona.id, text: chunk });
            }
          } else {
            const messages = buildRebuttalMessages(persona, input.question, input.context, own.content, room);
            for await (const chunk of chatStream(messages, { config, temperature: 0.6, maxTokens: 500 })) {
              text += chunk;
              push({ type: "rebuttal_delta", personaId: persona.id, text: chunk });
            }
          }
          if (!text.trim()) throw new Error("Empty rebuttal.");
          saveRebuttal(input.turnId, persona.id, text.trim());
          rebuttals.push({ persona, content: text.trim() });
          push({ type: "rebuttal_done", personaId: persona.id });
        } catch (error) {
          const message = error instanceof Error ? error.message.slice(0, 240) : "The rebuttal could not be reached.";
          push({ type: "rebuttal_error", personaId: persona.id, message });
        }
      });

    yield* runPhase(rebuttalStarters);
  }

  yield { type: "synthesis_start" };

  try {
    const synthesis = demo
      ? demoSynthesis(input.personas)
      : parseSynthesis(
          await chatComplete(buildSynthesisMessages(input.personas, input.question, input.context, replies, rebuttals), {
            temperature: 0.2,
            maxTokens: 1800,
            config,
          }),
        );
    saveSynthesis(input.turnId, synthesis);
    yield { type: "done", synthesis };
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 240) : "The chair could not finish.";
    yield { type: "synthesis_error", message };
  }
}
