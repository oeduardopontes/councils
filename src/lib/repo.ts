import crypto from "node:crypto";
import { getDb } from "./db";
import type {
  Accent,
  Council,
  CouncilWithMembers,
  Persona,
  PersonaDraft,
  Reply,
  Session,
  SessionWithTurns,
  Source,
  SourceKind,
  Synthesis,
  Turn,
} from "./types";
import { accentFor } from "./types";

interface PersonaRow {
  id: string;
  user_id: string | null;
  name: string;
  headline: string;
  role: string;
  org: string;
  location: string;
  accent: string;
  summary: string;
  one_liner: string;
  domains_json: string;
  voice_json: string;
  worldview_json: string;
  positions_json: string;
  quotes_json: string;
  blind_spots_json: string;
  style: string;
  status: string;
  is_starter: number;
  created_at: string;
  updated_at: string;
}

interface SourceRow {
  id: string;
  persona_id: string;
  kind: string;
  title: string;
  url: string | null;
  content: string;
  word_count: number;
  created_at: string;
}

function parseJson<T>(value: string, fallback: T): T {
  try {
    const parsed = JSON.parse(value);
    return (parsed ?? fallback) as T;
  } catch {
    return fallback;
  }
}

function toPersona(row: PersonaRow): Persona {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    headline: row.headline,
    role: row.role,
    org: row.org,
    location: row.location,
    accent: (row.accent as Accent) || accentFor(row.name),
    summary: row.summary,
    oneLiner: row.one_liner,
    domains: parseJson<string[]>(row.domains_json, []),
    voice: parseJson(row.voice_json, { tone: "", rhythm: "", vocabulary: [], moves: [] }),
    worldview: parseJson(row.worldview_json, { beliefs: [], heuristics: [], avoids: [] }),
    positions: parseJson(row.positions_json, []),
    quotes: parseJson(row.quotes_json, []),
    blindSpots: parseJson<string[]>(row.blind_spots_json, []),
    style: row.style,
    status: (row.status as Persona["status"]) || "ready",
    isStarter: row.is_starter === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toSource(row: SourceRow): Source {
  return {
    id: row.id,
    personaId: row.persona_id,
    kind: row.kind as SourceKind,
    title: row.title,
    url: row.url,
    content: row.content,
    wordCount: row.word_count,
    createdAt: row.created_at,
  };
}

const PERSONA_COLUMNS = [
  "id",
  "user_id",
  "name",
  "headline",
  "role",
  "org",
  "location",
  "accent",
  "summary",
  "one_liner",
  "domains_json",
  "voice_json",
  "worldview_json",
  "positions_json",
  "quotes_json",
  "blind_spots_json",
  "style",
  "status",
  "is_starter",
  "created_at",
  "updated_at",
].join(", ");

export function listPersonas(userId: string): Persona[] {
  const rows = getDb()
    .prepare(`SELECT ${PERSONA_COLUMNS} FROM personas WHERE is_starter = 1 OR user_id = ? ORDER BY is_starter DESC, created_at ASC`)
    .all(userId) as unknown as PersonaRow[];
  return rows.map(toPersona);
}

export function listStarterPersonas(): Persona[] {
  const rows = getDb()
    .prepare(`SELECT ${PERSONA_COLUMNS} FROM personas WHERE is_starter = 1 ORDER BY created_at ASC`)
    .all() as unknown as PersonaRow[];
  return rows.map(toPersona);
}

export function getPersonaForUser(id: string, userId: string): Persona | null {
  const row = getDb()
    .prepare(`SELECT ${PERSONA_COLUMNS} FROM personas WHERE id = ? AND (is_starter = 1 OR user_id = ?)`)
    .get(id, userId) as unknown as PersonaRow | undefined;
  return row ? toPersona(row) : null;
}

export function getPersonaById(id: string): Persona | null {
  const row = getDb()
    .prepare(`SELECT ${PERSONA_COLUMNS} FROM personas WHERE id = ?`)
    .get(id) as unknown as PersonaRow | undefined;
  return row ? toPersona(row) : null;
}

export function getPersonasByIds(ids: string[]): Persona[] {
  if (ids.length === 0) return [];
  const placeholders = ids.map(() => "?").join(",");
  const rows = getDb()
    .prepare(`SELECT ${PERSONA_COLUMNS} FROM personas WHERE id IN (${placeholders})`)
    .all(...ids) as unknown as PersonaRow[];
  return rows.map(toPersona);
}

export function listSources(personaId: string): Source[] {
  const rows = getDb()
    .prepare("SELECT * FROM sources WHERE persona_id = ? ORDER BY created_at ASC")
    .all(personaId) as unknown as SourceRow[];
  return rows.map(toSource);
}

export interface NewSource {
  kind: SourceKind;
  title: string;
  url?: string | null;
  content: string;
}

export function createPersona(
  userId: string,
  draft: PersonaDraft,
  sources: NewSource[],
  accent?: Accent,
): Persona {
  const db = getDb();
  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  const sourceIds = sources.map(() => crypto.randomUUID());
  const idMap = new Map<string, string>();
  sourceIds.forEach((real, index) => idMap.set(`s${index + 1}`, real));

  const remap = (draftIds: string[]) => draftIds.map((sid) => idMap.get(sid) ?? sid);
  const positions = draft.positions.map((p) => ({ ...p, source_ids: remap(p.source_ids || []) }));
  const quotes = draft.quotes.map((q) => ({ ...q, source_id: idMap.get(q.source_id) ?? q.source_id }));

  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO personas (id, user_id, name, headline, role, org, location, accent, summary, one_liner,
        domains_json, voice_json, worldview_json, positions_json, quotes_json, blind_spots_json,
        style, status, is_starter, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready', 0, ?, ?)`,
    ).run(
      id,
      userId,
      draft.name.trim(),
      draft.headline.trim(),
      draft.role.trim(),
      draft.org.trim(),
      draft.location.trim(),
      accent ?? accentFor(draft.name),
      draft.summary.trim(),
      draft.oneLiner.trim(),
      JSON.stringify(draft.domains),
      JSON.stringify(draft.voice),
      JSON.stringify(draft.worldview),
      JSON.stringify(positions),
      JSON.stringify(quotes),
      JSON.stringify(draft.blindSpots),
      draft.style,
      now,
      now,
    );

    const insertSource = db.prepare(
      "INSERT INTO sources (id, persona_id, kind, title, url, content, word_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    );
    sources.forEach((source, index) => {
      insertSource.run(
        sourceIds[index],
        id,
        source.kind,
        source.title,
        source.url ?? null,
        source.content,
        countWords(source.content),
        now,
      );
    });

    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }

  return getPersonaById(id)!;
}

export function updatePersona(id: string, userId: string, draft: PersonaDraft): void {
  getDb()
    .prepare(
      `UPDATE personas SET name = ?, headline = ?, role = ?, org = ?, location = ?, summary = ?, one_liner = ?,
        domains_json = ?, voice_json = ?, worldview_json = ?, positions_json = ?, quotes_json = ?,
        blind_spots_json = ?, style = ?, updated_at = ?
       WHERE id = ? AND user_id = ? AND is_starter = 0`,
    )
    .run(
      draft.name.trim(),
      draft.headline.trim(),
      draft.role.trim(),
      draft.org.trim(),
      draft.location.trim(),
      draft.summary.trim(),
      draft.oneLiner.trim(),
      JSON.stringify(draft.domains),
      JSON.stringify(draft.voice),
      JSON.stringify(draft.worldview),
      JSON.stringify(draft.positions),
      JSON.stringify(draft.quotes),
      JSON.stringify(draft.blindSpots),
      draft.style,
      new Date().toISOString(),
      id,
      userId,
    );
}

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function councilMembers(councilId: string): Persona[] {
  const rows = getDb()
    .prepare(
      `SELECT ${PERSONA_COLUMNS
        .split(", ")
        .map((c) => `p.${c}`)
        .join(", ")}
       FROM council_members cm JOIN personas p ON p.id = cm.persona_id
       WHERE cm.council_id = ? ORDER BY cm.position ASC`,
    )
    .all(councilId) as unknown as PersonaRow[];
  return rows.map(toPersona);
}

function toCouncil(row: { id: string; user_id: string; name: string; description: string; chair_persona_id: string | null; created_at: string }): CouncilWithMembers {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    description: row.description,
    chairPersonaId: row.chair_persona_id,
    createdAt: row.created_at,
    members: councilMembers(row.id).map((persona, position) => ({ persona, position })),
  };
}

export function listCouncils(userId: string): CouncilWithMembers[] {
  const rows = getDb()
    .prepare("SELECT * FROM councils WHERE user_id = ? ORDER BY created_at DESC")
    .all(userId) as unknown as Array<{
    id: string;
    user_id: string;
    name: string;
    description: string;
    chair_persona_id: string | null;
    created_at: string;
  }>;
  return rows.map(toCouncil);
}

export function getCouncilForUser(id: string, userId: string): CouncilWithMembers | null {
  const row = getDb()
    .prepare("SELECT * FROM councils WHERE id = ? AND user_id = ?")
    .get(id, userId) as
    | { id: string; user_id: string; name: string; description: string; chair_persona_id: string | null; created_at: string }
    | undefined;
  return row ? toCouncil(row) : null;
}

export function getCouncilById(id: string): CouncilWithMembers | null {
  const row = getDb()
    .prepare("SELECT * FROM councils WHERE id = ?")
    .get(id) as
    | { id: string; user_id: string; name: string; description: string; chair_persona_id: string | null; created_at: string }
    | undefined;
  return row ? toCouncil(row) : null;
}

export function createCouncil(
  userId: string,
  input: { name: string; description?: string; personaIds: string[]; chairPersonaId?: string | null },
): Council {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const unique = [...new Set(input.personaIds)];
  if (unique.length === 0) throw new Error("A council needs at least one persona.");

  db.exec("BEGIN");
  try {
    db.prepare("INSERT INTO councils (id, user_id, name, description, chair_persona_id, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(
      id,
      userId,
      input.name.trim() || "Untitled council",
      (input.description ?? "").trim(),
      input.chairPersonaId ?? null,
      now,
    );
    const insert = db.prepare("INSERT INTO council_members (council_id, persona_id, position) VALUES (?, ?, ?)");
    unique.forEach((personaId, index) => insert.run(id, personaId, index));
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }

  return {
    id,
    userId,
    name: input.name.trim() || "Untitled council",
    description: input.description ?? "",
    chairPersonaId: input.chairPersonaId ?? null,
    createdAt: now,
  };
}

export function createSessionRecord(councilId: string, userId: string, title: string, shareId = crypto.randomBytes(8).toString("base64url")): Session {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    "INSERT INTO sessions (id, council_id, user_id, title, share_id, is_public, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)",
  ).run(id, councilId, userId, title, shareId, now, now);
  return {
    id,
    councilId,
    userId,
    title,
    shareId,
    isPublic: false,
    createdAt: now,
    updatedAt: now,
  };
}

function toSession(row: {
  id: string;
  council_id: string;
  user_id: string;
  title: string;
  share_id: string | null;
  is_public: number;
  created_at: string;
  updated_at: string;
}): Session {
  return {
    id: row.id,
    councilId: row.council_id,
    userId: row.user_id,
    title: row.title,
    shareId: row.share_id,
    isPublic: row.is_public === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getSessionForUser(id: string, userId: string): Session | null {
  const row = getDb().prepare("SELECT * FROM sessions WHERE id = ? AND user_id = ?").get(id, userId) as
    | Parameters<typeof toSession>[0]
    | undefined;
  return row ? toSession(row) : null;
}

export function listSessionsForCouncil(councilId: string): Session[] {
  const rows = getDb()
    .prepare("SELECT * FROM sessions WHERE council_id = ? ORDER BY created_at DESC")
    .all(councilId) as unknown as Array<Parameters<typeof toSession>[0]>;
  return rows.map(toSession);
}

export function listSessionsForUser(userId: string, limit = 8): Array<Session & { councilName: string }> {
  const rows = getDb()
    .prepare(
      `SELECT s.*, c.name AS council_name FROM sessions s JOIN councils c ON c.id = s.council_id
       WHERE s.user_id = ? ORDER BY s.updated_at DESC LIMIT ?`,
    )
    .all(userId, limit) as unknown as Array<Parameters<typeof toSession>[0] & { council_name: string }>;
  return rows.map((row) => ({ ...toSession(row), councilName: row.council_name }));
}

export function getSessionByShareId(shareId: string): Session | null {
  const row = getDb()
    .prepare("SELECT * FROM sessions WHERE share_id = ? AND is_public = 1")
    .get(shareId) as Parameters<typeof toSession>[0] | undefined;
  return row ? toSession(row) : null;
}

export function setSessionPublic(sessionId: string, userId: string, isPublic: boolean): void {
  getDb()
    .prepare("UPDATE sessions SET is_public = ?, updated_at = ? WHERE id = ? AND user_id = ?")
    .run(isPublic ? 1 : 0, new Date().toISOString(), sessionId, userId);
}

export function touchSession(sessionId: string): void {
  getDb().prepare("UPDATE sessions SET updated_at = ? WHERE id = ?").run(new Date().toISOString(), sessionId);
}

export function createTurn(sessionId: string, question: string, context: string): Turn {
  const db = getDb();
  const indexRow = db
    .prepare("SELECT COALESCE(MAX(index_no), -1) AS max_index FROM turns WHERE session_id = ?")
    .get(sessionId) as { max_index: number };
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare("INSERT INTO turns (id, session_id, index_no, question, context, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(
    id,
    sessionId,
    indexRow.max_index + 1,
    question,
    context,
    now,
  );
  touchSession(sessionId);
  return {
    id,
    sessionId,
    indexNo: indexRow.max_index + 1,
    question,
    context,
    synthesis: null,
    replies: [],
    rebuttals: [],
    createdAt: now,
  };
}

export function saveReply(turnId: string, personaId: string, content: string): void {
  const db = getDb();
  const existing = db.prepare("SELECT id FROM replies WHERE turn_id = ? AND persona_id = ?").get(turnId, personaId) as
    | { id: string }
    | undefined;
  if (existing) {
    db.prepare("UPDATE replies SET content = ? WHERE id = ?").run(content, existing.id);
    return;
  }
  db.prepare("INSERT INTO replies (id, turn_id, persona_id, content, created_at) VALUES (?, ?, ?, ?, ?)").run(
    crypto.randomUUID(),
    turnId,
    personaId,
    content,
    new Date().toISOString(),
  );
}

export function saveRebuttal(turnId: string, personaId: string, content: string): void {
  const db = getDb();
  const existing = db.prepare("SELECT id FROM rebuttals WHERE turn_id = ? AND persona_id = ?").get(turnId, personaId) as
    | { id: string }
    | undefined;
  if (existing) {
    db.prepare("UPDATE rebuttals SET content = ? WHERE id = ?").run(content, existing.id);
    return;
  }
  db.prepare("INSERT INTO rebuttals (id, turn_id, persona_id, content, created_at) VALUES (?, ?, ?, ?, ?)").run(
    crypto.randomUUID(),
    turnId,
    personaId,
    content,
    new Date().toISOString(),
  );
}

export function saveSynthesis(turnId: string, synthesis: Synthesis): void {
  getDb().prepare("UPDATE turns SET synthesis_json = ? WHERE id = ?").run(JSON.stringify(synthesis), turnId);
}

function normalizeSynthesis(synthesis: Synthesis | null): Synthesis | null {
  if (!synthesis) return null;
  return { ...synthesis, movements: Array.isArray(synthesis.movements) ? synthesis.movements : [] };
}

export function getTurns(sessionId: string): Turn[] {
  const db = getDb();
  const turnRows = db
    .prepare("SELECT * FROM turns WHERE session_id = ? ORDER BY index_no ASC")
    .all(sessionId) as unknown as Array<{
    id: string;
    session_id: string;
    index_no: number;
    question: string;
    context: string;
    synthesis_json: string | null;
    created_at: string;
  }>;
  if (turnRows.length === 0) return [];

  const placeholders = turnRows.map(() => "?").join(",");
  const replyRows = db
    .prepare(`SELECT * FROM replies WHERE turn_id IN (${placeholders}) ORDER BY created_at ASC`)
    .all(...turnRows.map((t) => t.id)) as unknown as Array<{
    id: string;
    turn_id: string;
    persona_id: string;
    content: string;
    created_at: string;
  }>;

  const byTurn = new Map<string, Reply[]>();
  for (const row of replyRows) {
    const list = byTurn.get(row.turn_id) ?? [];
    list.push({
      id: row.id,
      turnId: row.turn_id,
      personaId: row.persona_id,
      content: row.content,
      createdAt: row.created_at,
    });
    byTurn.set(row.turn_id, list);
  }

  const rebuttalRows = db
    .prepare(`SELECT * FROM rebuttals WHERE turn_id IN (${placeholders}) ORDER BY created_at ASC`)
    .all(...turnRows.map((t) => t.id)) as unknown as Array<{
    id: string;
    turn_id: string;
    persona_id: string;
    content: string;
    created_at: string;
  }>;

  const rebuttalsByTurn = new Map<string, Reply[]>();
  for (const row of rebuttalRows) {
    const list = rebuttalsByTurn.get(row.turn_id) ?? [];
    list.push({
      id: row.id,
      turnId: row.turn_id,
      personaId: row.persona_id,
      content: row.content,
      createdAt: row.created_at,
    });
    rebuttalsByTurn.set(row.turn_id, list);
  }

  return turnRows.map((row) => ({
    id: row.id,
    sessionId: row.session_id,
    indexNo: row.index_no,
    question: row.question,
    context: row.context,
    synthesis: normalizeSynthesis(row.synthesis_json ? parseJson<Synthesis | null>(row.synthesis_json, null) : null),
    replies: byTurn.get(row.id) ?? [],
    rebuttals: rebuttalsByTurn.get(row.id) ?? [],
    createdAt: row.created_at,
  }));
}

export function getSessionWithTurns(sessionId: string): SessionWithTurns | null {
  const row = getDb().prepare("SELECT * FROM sessions WHERE id = ?").get(sessionId) as
    | Parameters<typeof toSession>[0]
    | undefined;
  if (!row) return null;
  const session = toSession(row);
  return { ...session, turns: getTurns(sessionId) };
}

export function shareUrlFor(session: Session): string | null {
  return session.isPublic && session.shareId ? `/s/${session.shareId}` : null;
}

export function countSessionsForCouncil(councilId: string): number {
  const row = getDb().prepare("SELECT COUNT(*) AS n FROM sessions WHERE council_id = ?").get(councilId) as { n: number };
  return row.n;
}

export function countSessionsForUser(userId: string): number {
  const row = getDb().prepare("SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?").get(userId) as { n: number };
  return row.n;
}

export function countPersonasForUser(userId: string): number {
  const row = getDb().prepare("SELECT COUNT(*) AS n FROM personas WHERE user_id = ?").get(userId) as { n: number };
  return row.n;
}

export function getTurnWithSession(turnId: string): { turn: Turn; session: Session; history: Turn[] } | null {
  const row = getDb()
    .prepare("SELECT session_id FROM turns WHERE id = ?")
    .get(turnId) as { session_id: string } | undefined;
  if (!row) return null;
  const session = getSessionWithTurns(row.session_id);
  if (!session) return null;
  const turn = session.turns.find((item) => item.id === turnId);
  if (!turn) return null;
  return {
    turn,
    session: session,
    history: session.turns.filter((item) => item.indexNo < turn.indexNo),
  };
}
