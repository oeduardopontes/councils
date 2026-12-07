import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { runCouncilTurn } from "@/lib/council";
import { getCouncilById, getTurnWithSession } from "@/lib/repo";

export const maxDuration = 300;

export async function POST(_request: Request, { params }: { params: Promise<{ turnId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const { turnId } = await params;
  const record = getTurnWithSession(turnId);
  if (!record || record.session.userId !== user.id) {
    return NextResponse.json({ error: "That turn does not exist." }, { status: 404 });
  }

  const council = getCouncilById(record.session.councilId);
  if (!council) return NextResponse.json({ error: "That council was deleted." }, { status: 404 });
  const personas = council.members.map((member) => member.persona);
  if (personas.length === 0) return NextResponse.json({ error: "This council has no seats." }, { status: 400 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (value: unknown) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
      };
      try {
        for await (const event of runCouncilTurn({
          personas,
          question: record.turn.question,
          context: record.turn.context,
          history: record.history,
          sessionId: record.session.id,
          turnId: record.turn.id,
        })) {
          send(event);
        }
      } catch (error) {
        send({
          type: "synthesis_error",
          message: error instanceof Error ? error.message.slice(0, 300) : "The council stopped.",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
