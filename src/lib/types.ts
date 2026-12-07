export type Accent = "cobalt" | "moss" | "clay" | "brass" | "plum" | "slate";

export const ACCENTS: Accent[] = ["cobalt", "moss", "clay", "brass", "plum", "slate"];

export type SourceKind = "linkedin" | "x" | "essay" | "transcript" | "other";

export interface Source {
  id: string;
  personaId: string;
  kind: SourceKind;
  title: string;
  url: string | null;
  content: string;
  wordCount: number;
  createdAt: string;
}

export interface PersonaVoice {
  tone: string;
  rhythm: string;
  vocabulary: string[];
  moves: string[];
}

export interface PersonaWorldview {
  beliefs: string[];
  heuristics: string[];
  avoids: string[];
}

export interface PersonaPosition {
  claim: string;
  stance: string;
  source_ids: string[];
}

export interface PersonaQuote {
  text: string;
  source_id: string;
}

export interface Persona {
  id: string;
  userId: string | null;
  name: string;
  headline: string;
  role: string;
  org: string;
  location: string;
  accent: Accent;
  summary: string;
  oneLiner: string;
  domains: string[];
  voice: PersonaVoice;
  worldview: PersonaWorldview;
  positions: PersonaPosition[];
  quotes: PersonaQuote[];
  blindSpots: string[];
  style: string;
  status: "draft" | "ready" | "error";
  isStarter: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Council {
  id: string;
  userId: string;
  name: string;
  description: string;
  chairPersonaId: string | null;
  createdAt: string;
}

export interface CouncilMember {
  persona: Persona;
  position: number;
}

export interface CouncilWithMembers extends Council {
  members: CouncilMember[];
  chairPersonaId: string | null;
}

export interface Session {
  id: string;
  councilId: string;
  userId: string;
  title: string;
  shareId: string | null;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Reply {
  id: string;
  turnId: string;
  personaId: string;
  content: string;
  createdAt: string;
}

export interface Disagreement {
  issue: string;
  between: string[];
  positions: string;
}

export interface Synthesis {
  consensus: string[];
  disagreements: Disagreement[];
  movements: string[];
  sharpest_objection: string;
  recommendation: string;
  next_actions: string[];
  open_questions: string[];
  confidence: "low" | "medium" | "high";
}

export interface Turn {
  id: string;
  sessionId: string;
  indexNo: number;
  question: string;
  context: string;
  synthesis: Synthesis | null;
  replies: Reply[];
  rebuttals: Reply[];
  createdAt: string;
}

export interface SessionWithTurns extends Session {
  turns: Turn[];
}

export interface User {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

export interface PersonaDraft {
  name: string;
  headline: string;
  role: string;
  org: string;
  location: string;
  oneLiner: string;
  summary: string;
  domains: string[];
  voice: PersonaVoice;
  worldview: PersonaWorldview;
  positions: PersonaPosition[];
  quotes: PersonaQuote[];
  blindSpots: string[];
  style: string;
}

export function emptyDraft(): PersonaDraft {
  return {
    name: "",
    headline: "",
    role: "",
    org: "",
    location: "",
    oneLiner: "",
    summary: "",
    domains: [],
    voice: { tone: "", rhythm: "", vocabulary: [], moves: [] },
    worldview: { beliefs: [], heuristics: [], avoids: [] },
    positions: [],
    quotes: [],
    blindSpots: [],
    style: "",
  };
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function accentFor(seed: string): Accent {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return ACCENTS[Math.abs(hash) % ACCENTS.length];
}
