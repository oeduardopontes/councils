import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { isDemoMode } from "@/lib/llm";
import { extractPersona, heuristicPersona } from "@/lib/persona";

const sourceSchema = z.object({
  id: z.string(),
  kind: z.enum(["linkedin", "x", "essay", "transcript", "other"]),
  title: z.string().max(180).default(""),
  content: z.string().min(40).max(60_000),
});

const bodySchema = z.object({
  name: z.string().trim().min(1).max(120),
  headline: z.string().max(180).optional().default(""),
  role: z.string().max(120).optional().default(""),
  org: z.string().max(120).optional().default(""),
  location: z.string().max(120).optional().default(""),
  sources: z.array(sourceSchema).min(1).max(12),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Could not read that request." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the sources." }, { status: 400 });
  }

  const demo = isDemoMode();
  try {
    const draft = demo
      ? heuristicPersona(parsed.data)
      : await extractPersona({
          name: parsed.data.name,
          headline: parsed.data.headline,
          role: parsed.data.role,
          org: parsed.data.org,
          location: parsed.data.location,
          sources: parsed.data.sources,
        });

    draft.name = draft.name || parsed.data.name;
    draft.role = parsed.data.role;
    draft.org = parsed.data.org;
    draft.location = parsed.data.location;
    if (!draft.headline) draft.headline = parsed.data.headline;

    return NextResponse.json({ draft, demo });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The reading failed.";
    return NextResponse.json({ error: message.slice(0, 400) }, { status: 502 });
  }
}
