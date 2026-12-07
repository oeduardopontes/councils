"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  endUserSession,
  getCurrentUser,
  hashPassword,
  startUserSession,
  verifyPassword,
} from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  getLlmConfig,
  getLlmPublicState,
  saveLlmSettings,
  testLlmConnection,
  providerLabel,
  type Provider,
} from "@/lib/llm";
import {
  createCouncil,
  createPersona,
  createSessionRecord,
  createTurn,
  getCouncilForUser,
  getSessionForUser,
  setSessionPublic,
} from "@/lib/repo";
import { DEMO_CREDENTIALS } from "@/lib/seed";
import type { NewSource } from "@/lib/repo";
import type { SourceKind } from "@/lib/types";

export interface ActionState {
  error?: string;
  ok?: boolean;
  message?: string;
}

const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address.");
const passwordSchema = z.string().min(8, "Use at least 8 characters.").max(200);

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({ email: emailSchema, password: z.string().min(1, "Enter your password.") })
    .safeParse({ email: formData.get("email"), password: formData.get("password") });

  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check your details." };

  const row = getDb()
    .prepare("SELECT id, password_hash FROM users WHERE email = ?")
    .get(parsed.data.email) as { id: string; password_hash: string } | undefined;

  if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
    return { error: "Email or password is not right." };
  }

  await startUserSession(row.id);
  redirect("/dashboard");
}

export async function signupAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      name: z.string().trim().min(1, "Tell us your name.").max(80),
      email: emailSchema,
      password: passwordSchema,
    })
    .safeParse({
      name: formData.get("name"),
      email: formData.get("email"),
      password: formData.get("password"),
    });

  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check your details." };

  const db = getDb();
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(parsed.data.email);
  if (existing) return { error: "An account with that email already exists. Sign in instead." };

  const id = crypto.randomUUID();
  db.prepare("INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)").run(
    id,
    parsed.data.email,
    parsed.data.name,
    hashPassword(parsed.data.password),
    new Date().toISOString(),
  );

  await startUserSession(id);
  redirect("/dashboard");
}

export async function logoutAction(): Promise<void> {
  const user = await getCurrentUser();
  await endUserSession(user?.tokenHash ?? null);
  redirect("/");
}

export async function demoLoginAction(): Promise<void> {
  const row = getDb().prepare("SELECT id, password_hash FROM users WHERE email = ?").get(DEMO_CREDENTIALS.email) as
    | { id: string; password_hash: string }
    | undefined;
  if (!row || !verifyPassword(DEMO_CREDENTIALS.password, row.password_hash)) {
    redirect("/login?error=demo-unavailable");
  }
  await startUserSession(row.id);
  redirect("/dashboard");
}

const sourceSchema = z.object({
  kind: z.enum(["linkedin", "x", "essay", "transcript", "other"]),
  title: z.string().trim().max(180).default(""),
  url: z.string().trim().max(2000).optional().nullable(),
  content: z.string().trim().min(40, "Each source needs at least a few sentences.").max(60_000),
});

const stringList = (max: number) => z.array(z.string().trim().max(600)).max(max).default([]);

const draftSchema = z.object({
  name: z.string().trim().min(1, "Give the persona a name.").max(120),
  headline: z.string().trim().max(180).default(""),
  role: z.string().trim().max(120).default(""),
  org: z.string().trim().max(120).default(""),
  location: z.string().trim().max(120).default(""),
  oneLiner: z.string().trim().max(220).default(""),
  summary: z.string().trim().max(2400).default(""),
  domains: stringList(8),
  voice: z.object({
    tone: z.string().trim().max(400).default(""),
    rhythm: z.string().trim().max(400).default(""),
    vocabulary: stringList(12),
    moves: stringList(8),
  }),
  worldview: z.object({
    beliefs: stringList(8),
    heuristics: stringList(8),
    avoids: stringList(6),
  }),
  positions: z
    .array(
      z.object({
        claim: z.string().trim().max(800),
        stance: z.string().trim().max(800).default(""),
        source_ids: z.array(z.string()).default([]),
      }),
    )
    .max(10)
    .default([]),
  quotes: z
    .array(z.object({ text: z.string().trim().max(800), source_id: z.string().default("") }))
    .max(8)
    .default([]),
  blindSpots: stringList(6),
  style: z.string().trim().max(600).default(""),
});

export async function createPersonaAction(input: {
  draft: unknown;
  sources: unknown;
}): Promise<{ id?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in first." };

  const draftParsed = draftSchema.safeParse(input.draft);
  if (!draftParsed.success) return { error: draftParsed.error.issues[0]?.message ?? "The persona draft is incomplete." };

  const sourcesParsed = z.array(sourceSchema).min(1, "Add at least one source.").max(12).safeParse(input.sources);
  if (!sourcesParsed.success) return { error: sourcesParsed.error.issues[0]?.message ?? "Check the sources." };

  const sources: NewSource[] = sourcesParsed.data.map((source) => ({
    kind: source.kind as SourceKind,
    title: source.title || "Untitled source",
    url: source.url || null,
    content: source.content,
  }));

  const persona = createPersona(user.id, draftParsed.data, sources);
  revalidatePath("/personas");
  revalidatePath("/dashboard");
  return { id: persona.id };
}

export async function createCouncilAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in first." };

  const parsed = z
    .object({
      name: z.string().trim().min(1, "Name the council.").max(120),
      description: z.string().trim().max(400).default(""),
      personaIds: z.array(z.string()).min(3, "Seat at least three people.").max(6, "Six seats is the limit."),
    })
    .safeParse({
      name: formData.get("name"),
      description: formData.get("description") ?? "",
      personaIds: formData.getAll("personaIds").map(String),
    });

  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the council details." };

  const council = createCouncil(user.id, parsed.data);
  revalidatePath("/councils");
  revalidatePath("/dashboard");
  redirect(`/councils/${council.id}`);
}

function titleFromQuestion(question: string): string {
  const clean = question.replace(/\s+/g, " ").trim();
  if (clean.length <= 78) return clean;
  const firstSentence = clean.match(/^(.{24,78}?[.!?])(?:\s|$)/)?.[1];
  if (firstSentence) return firstSentence;
  return `${clean.slice(0, 75).replace(/\s+\S*$/, "")}…`;
}

export async function startSessionAction(
  councilId: string,
  question: string,
  context: string,
): Promise<{ sessionId?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in first." };
  const council = getCouncilForUser(councilId, user.id);
  if (!council) return { error: "That council does not exist." };

  const cleanQuestion = question.trim();
  if (cleanQuestion.length < 8) return { error: "Ask a real question — at least a sentence." };
  if (cleanQuestion.length > 4000) return { error: "That question is too long." };

  const session = createSessionRecord(council.id, user.id, titleFromQuestion(cleanQuestion));
  createTurn(session.id, cleanQuestion, context.trim().slice(0, 4000));
  revalidatePath(`/councils/${council.id}`);
  return { sessionId: session.id };
}

export async function askFollowUpAction(
  sessionId: string,
  question: string,
  context: string,
): Promise<{ turnId?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in first." };
  const session = getSessionForUser(sessionId, user.id);
  if (!session) return { error: "That session does not exist." };

  const cleanQuestion = question.trim();
  if (cleanQuestion.length < 3) return { error: "Ask a question." };
  if (cleanQuestion.length > 4000) return { error: "That question is too long." };

  const turn = createTurn(session.id, cleanQuestion, context.trim().slice(0, 4000));
  return { turnId: turn.id };
}

export async function setShareAction(sessionId: string, isPublic: boolean): Promise<{ shareId?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in first." };
  const session = getSessionForUser(sessionId, user.id);
  if (!session) return { error: "That session does not exist." };

  setSessionPublic(sessionId, user.id, isPublic);
  revalidatePath(`/sessions/${sessionId}`);
  return { shareId: session.shareId ?? undefined };
}

export async function saveSettingsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in first." };

  const parsed = z
    .object({
      provider: z.enum(["anthropic", "openai", "openrouter", "ollama", "mock"]),
      model: z.string().trim().max(160).default(""),
      baseUrl: z.string().trim().max(400).default(""),
      apiKey: z.string().trim().max(400).default(""),
    })
    .safeParse({
      provider: formData.get("provider"),
      model: formData.get("model") ?? "",
      baseUrl: formData.get("baseUrl") ?? "",
      apiKey: formData.get("apiKey") ?? "",
    });

  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the settings." };
  if (parsed.data.provider !== "ollama" && parsed.data.provider !== "mock" && !parsed.data.model) {
    return { error: "Add a model name." };
  }

  saveLlmSettings({
    provider: parsed.data.provider as Provider,
    model: parsed.data.model || "demo",
    baseUrl: parsed.data.baseUrl,
    apiKey: parsed.data.apiKey,
  });

  revalidatePath("/settings");
  return { ok: true, message: `Saved. Councils will use ${providerLabel(parsed.data.provider as Provider)}.` };
}

export async function testLlmAction(): Promise<{ ok: boolean; message: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Sign in first." };
  return testLlmConnection();
}

export async function llmStateAction(): Promise<ReturnType<typeof getLlmPublicState>> {
  return getLlmPublicState();
}

export async function currentLlmConfigAction() {
  const config = getLlmConfig();
  return { provider: config.provider, model: config.model, hasKey: Boolean(config.apiKey) };
}
