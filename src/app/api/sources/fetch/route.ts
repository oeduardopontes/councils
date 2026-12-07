import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { fetchSourceFromUrl } from "@/lib/url-source";

const bodySchema = z.object({ url: z.string().trim().min(3).max(2000) });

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
  if (!parsed.success) return NextResponse.json({ error: "Enter a link." }, { status: 400 });

  try {
    const source = await fetchSourceFromUrl(parsed.data.url);
    return NextResponse.json({ source });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not fetch that page.";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
