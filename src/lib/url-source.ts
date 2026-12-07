import type { SourceKind } from "./types";

export interface FetchedSource {
  title: string;
  text: string;
  url: string;
  kind: SourceKind;
}

const MAX_BYTES = 2_000_000;

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true;
  if (host === "0.0.0.0" || host === "::1" || host === "[::1]") return true;
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  if (host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80")) return true;
  return false;
}

function normalizeUrl(raw: string): URL {
  const trimmed = raw.trim();
  // Recognize any explicit scheme so file:, data:, mailto: etc. are rejected rather than
  // being silently turned into an https host.
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed);
  const withProtocol = hasScheme ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    throw new Error("That does not look like a valid URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Only http and https links are supported.");
  if (url.username || url.password) throw new Error("Links with embedded credentials are not allowed.");
  if (isPrivateHost(url.hostname)) throw new Error("Local and private addresses are not allowed.");
  return url;
}

function kindForUrl(url: URL): SourceKind {
  const host = url.hostname.replace(/^www\./, "");
  if (host.includes("linkedin.")) return "linkedin";
  if (host === "x.com" || host.includes("twitter.")) return "x";
  if (host.includes("youtube.") || host.includes("podcasts.") || host.includes("spotify.")) return "transcript";
  return "essay";
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
  ldquo: "“",
  rdquo: "”",
};

function decodeEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(Number(num)))
    .replace(/&([a-z]+);/gi, (match, name) => ENTITIES[name.toLowerCase()] ?? match);
}

export function htmlToText(html: string): string {
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, " ")
    .replace(/<(nav|footer|header|form|aside)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(br|hr)\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|section|article|li|h[1-6]|blockquote|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, " ");

  return decodeEntities(cleaned)
    .replace(/[ \t\f\v\u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function titleFromHtml(html: string): string {
  const og = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
  if (og) return decodeEntities(og[1]).trim();
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return title ? decodeEntities(title[1]).replace(/\s+/g, " ").trim() : "";
}

export async function fetchSourceFromUrl(rawUrl: string): Promise<FetchedSource> {
  const url = normalizeUrl(rawUrl);
  let response: Response;
  try {
    response = await fetch(url, {
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; CouncilsBot/0.1; +https://github.com/oeduardopontes/councils) AppleWebKit/537.36",
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.8",
      },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new Error("Could not reach that page. Check the URL, or paste the text instead.");
  }

  if (!response.ok) {
    const blocked = [999, 401, 403, 429].includes(response.status);
    throw new Error(
      blocked
        ? "That site blocks automated readers. Copy the text and paste it as a source instead."
        : `That page returned ${response.status}. Paste the text instead.`,
    );
  }

  const contentType = response.headers.get("content-type") ?? "";
  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES) throw new Error("That page is too large to import. Paste the relevant part instead.");

  const body = await response.text();
  if (body.length > MAX_BYTES) throw new Error("That page is too large to import. Paste the relevant part instead.");

  const isHtml = contentType.includes("text/html") || body.trimStart().startsWith("<");
  const text = isHtml ? htmlToText(body) : body.trim();
  const title = isHtml ? titleFromHtml(body) || url.hostname : url.pathname.split("/").filter(Boolean).pop() || url.hostname;

  if (text.length < 180) {
    throw new Error("That page did not return enough readable text. Paste the text instead.");
  }

  return {
    title: title.slice(0, 160) || url.hostname,
    text: text.slice(0, 60_000),
    url: url.toString(),
    kind: kindForUrl(url),
  };
}
