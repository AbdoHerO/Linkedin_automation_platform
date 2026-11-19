import "server-only";

import { randomUUID } from "node:crypto";
import dns from "node:dns";
import net from "node:net";

import type { ContentCategory, ContentLanguage, IdeaStatus } from "@/generated/prisma/enums";
import { MAX_PDF_BYTES } from "@/lib/ai/anthropic-client";
import { audit } from "@/lib/audit";
import { countWords, normalizeSlides, type SlideCopy } from "@/lib/carousel/rules";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { hookById } from "@/lib/skills-data/hooks";
import { readAssetData } from "@/lib/storage";
import {
  EXTRACT_ID_PREFIX,
  EXTRACT_KINDS,
  type ExtractKind,
  type PostFormatKind,
  type PostRole,
  type RepurposeOutput,
} from "@/prompts/repurposer";

/**
 * Content Repurposer (Module 14) — li-repurpose + linkedin-skills/linkedin-repurposer.
 *
 * Sources come only from the owner: pasted text, uploaded text/subtitle/PDF files, or an article URL
 * fetched server-side behind an SSRF guard (http(s) only, public addresses only, 15 s, 2 MB, no
 * cookies). YouTube transcripts are NOT fetched: captions are only available to the video owner via
 * the YouTube Data API with their own OAuth, so the owner pastes or uploads them.
 *
 * Persistence: there is no dedicated session model, so each planned post is a ContentIdea row
 * (source REPURPOSE). `notes` holds JSON: the session id, slot/order/day, the extract ids it uses and,
 * on the session's first ("anchor") row only, the session data (source metadata, extraction, warnings,
 * carousel outline, analysed text). The rows stay useful to the rest of the app as ordinary ideas.
 */

// ---------------------------------------------------------------------------------------------
// Source types
// ---------------------------------------------------------------------------------------------

export const SOURCE_TYPES = ["TEXT", "TRANSCRIPT", "NEWSLETTER", "ARTICLE", "ARTICLE_URL", "YOUTUBE_TRANSCRIPT", "FILE", "SUBTITLES", "PDF"] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  TEXT: "Pasted text",
  TRANSCRIPT: "Transcript",
  NEWSLETTER: "Newsletter",
  ARTICLE: "Article or blog post",
  ARTICLE_URL: "Article fetched from a URL",
  YOUTUBE_TRANSCRIPT: "YouTube video transcript supplied by the owner",
  FILE: "Uploaded text file",
  SUBTITLES: "Subtitle file (.srt/.vtt)",
  PDF: "Uploaded PDF document",
};

/** Same cap as the Post Writer's source material, so every analysed source can be drafted from. */
export const SOURCE_MAX_CHARS = 60_000;
export const SOURCE_MIN_CHARS = 200;

export const FETCH_TIMEOUT_MS = 15_000;
export const FETCH_MAX_BYTES = 2 * 1024 * 1024;
export const MAX_REDIRECTS = 5;

export const YOUTUBE_EXPLANATION =
  "YouTube transcripts can't be fetched here. The YouTube Data API only releases caption files to the video's owner, through their own OAuth authorization, and this app does not scrape YouTube. If it is your video, download the captions in YouTube Studio (Subtitles, then Download as .srt or .vtt) and upload the file, or paste the transcript.";

// ---------------------------------------------------------------------------------------------
// SSRF guard
// ---------------------------------------------------------------------------------------------

export function parseIPv4(value: string): number[] | null {
  const parts = value.split(".");
  if (parts.length !== 4) return null;
  const octets = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  return octets.every((n) => Number.isInteger(n) && n >= 0 && n <= 255) ? octets : null;
}

/** Expands an IPv6 address (zone ids, brackets and an embedded IPv4 tail allowed) into 8 groups. */
export function parseIPv6(value: string): number[] | null {
  let ip = value.trim().toLowerCase();
  if (ip.startsWith("[") && ip.endsWith("]")) ip = ip.slice(1, -1);
  const zone = ip.indexOf("%");
  if (zone >= 0) ip = ip.slice(0, zone);
  if (!ip.includes(":")) return null;
  if (ip.includes(".")) {
    const idx = ip.lastIndexOf(":");
    const v4 = parseIPv4(ip.slice(idx + 1));
    if (!v4) return null;
    ip = `${ip.slice(0, idx + 1)}${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`;
  }
  const halves = ip.split("::");
  if (halves.length > 2) return null;
  const split = (s: string) => (s ? s.split(":") : []);
  const head = split(halves[0]);
  const tail = halves.length === 2 ? split(halves[1]) : [];
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
  if (halves.length === 2 && fill < 1) return null;
  const groups = [...head, ...Array<string>(Math.max(0, fill)).fill("0"), ...tail];
  if (groups.length !== 8) return null;
  const numbers = groups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return numbers.every((n) => Number.isInteger(n)) ? numbers : null;
}

function isPrivateIPv4([a, b, c]: number[]): boolean {
  if (a === 0 || a === 10 || a === 127) return true; // "this" network, private, loopback
  if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
  if (a === 169 && b === 254) return true; // link-local, cloud metadata (169.254.169.254)
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF assignments, TEST-NET-1
  if (a === 192 && b === 88 && c === 99) return true; // 6to4 relay anycast
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  return a >= 224; // multicast, reserved, broadcast
}

function isPrivateIPv6(g: number[]): boolean {
  const zeros = (n: number) => g.slice(0, n).every((x) => x === 0);
  const embedded = (hi: number, lo: number) => [hi >> 8, hi & 255, lo >> 8, lo & 255];
  if (zeros(8)) return true; // ::
  if (zeros(7) && g[7] === 1) return true; // ::1
  if (zeros(5) && g[5] === 0xffff) return isPrivateIPv4(embedded(g[6], g[7])); // IPv4-mapped
  if (zeros(6)) return isPrivateIPv4(embedded(g[6], g[7])); // IPv4-compatible (deprecated)
  if (g[0] === 0x64 && g[1] === 0xff9b && g[2] === 1) return true; // local-use NAT64
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) return isPrivateIPv4(embedded(g[6], g[7])); // NAT64
  if (g[0] === 0x0100 && g.slice(1, 4).every((x) => x === 0)) return true; // discard-only
  if (g[0] === 0x2001 && (g[1] === 0x0db8 || g[1] === 0x0000)) return true; // documentation, Teredo
  if (g[0] === 0x2002) return isPrivateIPv4(embedded(g[1], g[2])); // 6to4
  if ((g[0] & 0xfe00) === 0xfc00) return true; // unique local
  if ((g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xffc0) === 0xfec0) return true; // link-local, site-local
  return (g[0] & 0xff00) === 0xff00; // multicast
}

/** True for loopback, private, link-local, reserved, multicast and unparseable addresses. */
export function isPrivateAddress(address: string): boolean {
  const v4 = parseIPv4(address.trim());
  if (v4) return isPrivateIPv4(v4);
  const v6 = parseIPv6(address);
  if (v6) return isPrivateIPv6(v6);
  return true;
}

const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".home.arpa", ".lan", ".intranet", ".corp"];

function blockedAddress() {
  return new AppError("VALIDATION", "That link points to a private, local or reserved address and cannot be fetched.");
}

function bareHost(url: URL): string {
  return url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
}

/** Static checks: http(s) only, no credentials, standard ports, no local/private host names or IPs. */
export function parsePublicHttpUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new AppError("VALIDATION", "Enter a full link starting with https://");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new AppError("VALIDATION", "Only http(s) links can be fetched.");
  if (url.username || url.password) throw new AppError("VALIDATION", "Links with embedded credentials are not allowed.");
  if (url.port && url.port !== "80" && url.port !== "443") throw new AppError("VALIDATION", "Only standard web ports (80 and 443) can be fetched.");
  const host = bareHost(url);
  if (!host) throw new AppError("VALIDATION", "That link has no host.");
  if (net.isIP(host)) {
    if (isPrivateAddress(host)) throw blockedAddress();
    return url;
  }
  if (host === "localhost" || !host.includes(".") || BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) throw blockedAddress();
  return url;
}

export type LookupFn = (hostname: string) => Promise<Array<{ address: string; family: number }>>;

const systemLookup: LookupFn = (hostname) => dns.promises.lookup(hostname, { all: true, verbatim: true });

/** DNS check: every address the host resolves to must be public (blocks names pointing at 127.0.0.1 etc.). */
export async function assertPublicHost(url: URL, lookup: LookupFn = systemLookup): Promise<void> {
  const host = bareHost(url);
  if (net.isIP(host)) {
    if (isPrivateAddress(host)) throw blockedAddress();
    return;
  }
  let addresses: Array<{ address: string }>;
  try {
    addresses = await lookup(host);
  } catch {
    throw new AppError("VALIDATION", `Could not resolve ${host}. Check the link.`);
  }
  if (!addresses.length) throw new AppError("VALIDATION", `Could not resolve ${host}. Check the link.`);
  if (addresses.some((a) => isPrivateAddress(a.address))) throw blockedAddress();
}

export function isYouTubeUrl(value: string | URL): boolean {
  let url: URL;
  try {
    url = typeof value === "string" ? new URL(value.trim()) : value;
  } catch {
    return false;
  }
  const host = bareHost(url);
  return ["youtube.com", "youtu.be", "youtube-nocookie.com"].some((h) => host === h || host.endsWith(`.${h}`));
}

// ---------------------------------------------------------------------------------------------
// HTML -> readable text
// ---------------------------------------------------------------------------------------------

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ensp: " ", emsp: " ", thinsp: " ",
  ndash: "–", mdash: "—", hellip: "…", lsquo: "‘", rsquo: "’", sbquo: "‚", ldquo: "“", rdquo: "”", bdquo: "„",
  laquo: "«", raquo: "»", copy: "©", reg: "®", trade: "™", euro: "€", pound: "£", yen: "¥", cent: "¢",
  deg: "°", middot: "·", bull: "•", times: "×", divide: "÷", plusmn: "±", frac12: "½", frac14: "¼", frac34: "¾",
  eacute: "é", egrave: "è", ecirc: "ê", euml: "ë", agrave: "à", aacute: "á", acirc: "â", auml: "ä", ccedil: "ç",
  icirc: "î", iuml: "ï", iacute: "í", ocirc: "ô", ouml: "ö", oacute: "ó", ucirc: "û", ugrave: "ù", uuml: "ü", uacute: "ú",
  ntilde: "ñ", oelig: "œ", aelig: "æ", szlig: "ß",
  Eacute: "É", Egrave: "È", Ecirc: "Ê", Agrave: "À", Acirc: "Â", Ccedil: "Ç", Ocirc: "Ô", Uuml: "Ü", Ouml: "Ö", Auml: "Ä",
  rarr: "→", larr: "←", zwj: "", zwnj: "", shy: "", lrm: "", rlm: "",
};

const REPLACEMENT_CHARACTER = String.fromCharCode(0xfffd);

export function decodeEntities(text: string): string {
  return text.replace(/&(#[xX][0-9a-fA-F]{1,8}|#\d{1,9}|[a-zA-Z][a-zA-Z0-9]{0,31});/g, (match, code: string) => {
    if (code.startsWith("#")) {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      if (!Number.isFinite(n) || n <= 0 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) return REPLACEMENT_CHARACTER;
      return String.fromCodePoint(n);
    }
    return NAMED_ENTITIES[code] ?? NAMED_ENTITIES[code.toLowerCase()] ?? match;
  });
}

/** Tag stripping that cannot backtrack across the document (`[^<>]` stops at the next angle bracket). */
function inlineText(html: string): string {
  return decodeEntities(html.slice(0, 2000).replace(/<[^<>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

/** Elements whose content is never prose: skipped together with everything inside them. */
const SKIPPED = new Set(["nav", "footer", "aside", "button", "select", "dialog", "svg", "math", "object", "canvas", "audio", "video", "picture"]);
/** Raw-text elements: their content is not markup, so the parser jumps straight to the closing tag. */
const RAW_TEXT = new Set(["script", "style", "textarea", "title", "noscript", "template", "iframe", "xmp", "plaintext"]);
const BLOCKS = new Set([
  "p", "div", "section", "article", "main", "header", "ul", "ol", "blockquote", "pre", "table", "tr",
  "h1", "h2", "h3", "h4", "h5", "h6", "dl", "dd", "dt", "figure", "figcaption", "hr", "address", "details", "summary",
]);

/**
 * Turns an HTML page into readable plain text in ONE linear pass (the page is untrusted, up to 2 MB, so
 * no regex may backtrack across the document): drops scripts, styles, navigation, footers, asides,
 * buttons and comments; prefers the largest <article>, then <main>; keeps paragraph and list structure;
 * decodes entities. The title comes from og:title, then <title>.
 */
export function htmlToText(html: string): { title: string | null; text: string } {
  const lower = html.toLowerCase();
  const all: string[] = [];
  let article: string[] | null = null;
  let articleDepth = 0;
  let bestArticle = "";
  let main: string[] | null = null;
  let mainDepth = 0;
  let mainText = "";
  let skip: { name: string; depth: number } | null = null;
  let title: string | null = null;
  let ogTitle: string | null = null;

  const emit = (chunk: string) => {
    if (skip || !chunk) return;
    all.push(chunk);
    article?.push(chunk);
    main?.push(chunk);
  };
  const closeArticle = () => {
    const text = (article ?? []).join("");
    if (text.length > bestArticle.length) bestArticle = text;
    article = null;
  };
  const closeMain = () => {
    if (!mainText) mainText = (main ?? []).join("");
    main = null;
  };

  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt === -1) {
      emit(decodeEntities(html.slice(i)));
      break;
    }
    if (lt > i) emit(decodeEntities(html.slice(i, lt)));
    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 4);
      i = end === -1 ? html.length : end + 3;
      continue;
    }
    const gt = html.indexOf(">", lt + 1);
    if (gt === -1) {
      emit(decodeEntities(html.slice(lt)));
      break;
    }
    i = gt + 1;
    const tag = lower.slice(lt + 1, gt);
    const match = /^(\/?)([a-z][a-z0-9-]*)/.exec(tag);
    if (!match) {
      // "<!doctype ...>", "<?xml ...>" are dropped; anything else ("a < b > c") is literal text.
      if (!tag.startsWith("!") && !tag.startsWith("?")) emit(decodeEntities(html.slice(lt, gt + 1)));
      continue;
    }
    const closing = match[1] === "/";
    const name = match[2];
    const selfClosing = tag.endsWith("/");

    if (skip) {
      if (name === skip.name) {
        if (closing) skip.depth -= 1;
        else if (!selfClosing) skip.depth += 1;
        if (skip.depth === 0) skip = null;
      }
      continue;
    }
    if (!closing && RAW_TEXT.has(name)) {
      const close = lower.indexOf(`</${name}`, i);
      if (name === "title" && title === null) title = inlineText(html.slice(i, close === -1 ? html.length : close)) || null;
      const closeEnd = close === -1 ? -1 : html.indexOf(">", close);
      i = closeEnd === -1 ? html.length : closeEnd + 1;
      continue;
    }
    if (!closing && SKIPPED.has(name)) {
      if (!selfClosing) skip = { name, depth: 1 };
      continue;
    }
    if (name === "meta" && ogTitle === null && /property\s*=\s*["']og:title["']/.test(tag)) {
      const content = /content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i.exec(html.slice(lt + 1, gt));
      if (content) ogTitle = inlineText(content[1] ?? content[2] ?? "") || null;
      continue;
    }

    if (!closing && name === "article") {
      if (articleDepth === 0) article = [];
      articleDepth += 1;
    }
    if (!closing && name === "main") {
      if (mainDepth === 0) main = [];
      mainDepth += 1;
    }

    if (name === "br") emit("\n");
    else if (name === "li") emit(closing ? "\n" : "\n- ");
    else if (name === "td" || name === "th") emit(" ");
    else if (BLOCKS.has(name)) emit("\n\n");

    if (closing && name === "article" && articleDepth > 0) {
      articleDepth -= 1;
      if (articleDepth === 0) closeArticle();
    }
    if (closing && name === "main" && mainDepth > 0) {
      mainDepth -= 1;
      if (mainDepth === 0) closeMain();
    }
  }
  if (article) closeArticle();
  if (main) closeMain();

  const chosen = bestArticle.trim() ? bestArticle : mainText.trim() ? mainText : all.join("");
  const text = chosen
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "-")
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { title: ogTitle ?? title, text };
}

// ---------------------------------------------------------------------------------------------
// Subtitles (.srt / .vtt) -> transcript text
// ---------------------------------------------------------------------------------------------

const CUE_TIMING = /^\s*(?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3}\s*-->\s*(?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3}/;

export function looksLikeSubtitles(text: string): boolean {
  if (/^\s*WEBVTT/.test(text)) return true;
  return (text.match(new RegExp(CUE_TIMING.source, "gm")) ?? []).length >= 2;
}

function toParagraphs(text: string): string {
  const sentences = text.split(/(?<=[.!?؟…])\s+/).filter(Boolean);
  if (sentences.length > 1) {
    const paragraphs: string[] = [];
    for (let i = 0; i < sentences.length; i += 4) paragraphs.push(sentences.slice(i, i + 4).join(" "));
    return paragraphs.join("\n\n");
  }
  const words = text.split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += 60) chunks.push(words.slice(i, i + 60).join(" "));
  return chunks.join("\n\n");
}

/** Strips cue numbers, timings, headers, NOTE/STYLE blocks and markup; removes rolling caption repeats. */
export function cleanSubtitles(raw: string): string {
  // trim() also removes a byte-order mark at the start of the first line.
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const kept: string[] = [];
  let skipBlock = false;
  let last = "";
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      skipBlock = false;
      continue;
    }
    if (skipBlock) continue;
    if (/^WEBVTT\b/.test(line) || /^(NOTE|STYLE|REGION)\b/.test(line)) {
      skipBlock = true;
      continue;
    }
    if (CUE_TIMING.test(line)) continue;
    if (CUE_TIMING.test(lines[i + 1] ?? "")) continue; // cue number (SRT) or cue identifier (VTT)
    const text = decodeEntities(line.replace(/<[^<>]*>/g, "").replace(/\{\[^{}]*\}/g, ""))
      .replace(/\s+/g, " ")
      .trim();
    if (!text || text === last) continue;
    kept.push(text);
    last = text;
  }
  return toParagraphs(kept.join(" "));
}

/** Normalises pasted or uploaded text; subtitle files become plain transcript text. */
export function prepareSourceText(text: string, sourceType: SourceType): string {
  const normalized = text.replace(/\r\n?/g, "\n").replace(/^\s+/, "");
  const cleaned = sourceType === "SUBTITLES" || looksLikeSubtitles(normalized) ? cleanSubtitles(normalized) : normalized;
  return cleaned.replace(/[ \t]+\n/g, "\n").replace(/\n{4,}/g, "\n\n\n").trim();
}

// ---------------------------------------------------------------------------------------------
// Article fetching
// ---------------------------------------------------------------------------------------------

export interface FetchedArticle {
  requestedUrl: string;
  finalUrl: string;
  title: string | null;
  text: string;
  words: number;
  chars: number;
  truncated: boolean;
  contentType: string;
  bytes: number;
}

export interface FetchDeps {
  fetch?: typeof fetch;
  lookup?: LookupFn;
}

function tooLarge() {
  return new AppError("VALIDATION", "The page is larger than 2 MB. Paste the article text instead.");
}

async function readBodyLimited(response: Response, max: number): Promise<Uint8Array> {
  if (!response.body) {
    const buffer = new Uint8Array(await response.arrayBuffer());
    if (buffer.byteLength > max) throw tooLarge();
    return buffer;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => {});
      throw tooLarge();
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function decodeBody(bytes: Uint8Array, contentType: string): string {
  let charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1];
  if (!charset) {
    const head = new TextDecoder("latin1").decode(bytes.subarray(0, 4096));
    charset = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1];
  }
  try {
    return new TextDecoder(charset ?? "utf-8").decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

const TEXTUAL = /^(text\/html|application\/xhtml\+xml|text\/plain|text\/markdown)\b/;

/**
 * Fetches a public article for repurposing. Every hop (redirects are followed manually) is re-checked
 * against the SSRF guard; the whole operation is limited to 15 seconds and 2 MB; no cookies or
 * credentials are sent. The residual DNS-rebinding window between the check and the connection is
 * accepted (global fetch exposes no connect hook); private targets are still refused by hostname and IP.
 */
export async function fetchArticle(rawUrl: string, deps: FetchDeps = {}): Promise<FetchedArticle> {
  const fetchFn = deps.fetch ?? globalThis.fetch;
  const lookup = deps.lookup ?? systemLookup;
  let url = parsePublicHttpUrl(rawUrl);
  if (isYouTubeUrl(url)) throw new AppError("UNSUPPORTED", YOUTUBE_EXPLANATION);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertPublicHost(url, lookup);
      const response = await fetchFn(url.toString(), {
        method: "GET",
        redirect: "manual",
        credentials: "omit",
        cache: "no-store",
        signal: controller.signal,
        headers: {
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.1",
          "User-Agent": "Mozilla/5.0 (compatible; LinkedInAssistant/1.0; article import requested by the account owner)",
        },
      });
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel().catch(() => {});
        url = parsePublicHttpUrl(new URL(location, url).toString());
        if (isYouTubeUrl(url)) throw new AppError("UNSUPPORTED", YOUTUBE_EXPLANATION);
        continue;
      }
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        throw new AppError("PROVIDER_ERROR", `The page answered with HTTP ${response.status}. Paste the text instead.`);
      }
      const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
      if (!TEXTUAL.test(contentType)) {
        await response.body?.cancel().catch(() => {});
        throw new AppError(
          "UNSUPPORTED",
          contentType.includes("pdf")
            ? "That link serves a PDF. Download it and upload the file instead."
            : `That link does not serve a readable page (${contentType || "unknown type"}). Paste the text instead.`,
        );
      }
      const declared = Number(response.headers.get("content-length") ?? "0");
      if (declared > FETCH_MAX_BYTES) {
        await response.body?.cancel().catch(() => {});
        throw tooLarge();
      }
      const bytes = await readBodyLimited(response, FETCH_MAX_BYTES);
      const decoded = decodeBody(bytes, contentType);
      const extracted = contentType.includes("html") ? htmlToText(decoded) : { title: null, text: prepareSourceText(decoded, "TEXT") };
      if (extracted.text.length < 50) throw new AppError("VALIDATION", "No readable article text was found on that page. Paste the text instead.");
      const truncated = extracted.text.length > SOURCE_MAX_CHARS;
      const text = truncated ? extracted.text.slice(0, SOURCE_MAX_CHARS) : extracted.text;
      return {
        requestedUrl: rawUrl.trim(),
        finalUrl: url.toString(),
        title: extracted.title,
        text,
        words: countWords(text),
        chars: text.length,
        truncated,
        contentType: contentType.split(";")[0],
        bytes: bytes.byteLength,
      };
    }
    throw new AppError("VALIDATION", "Too many redirects.");
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (controller.signal.aborted) throw new AppError("PROVIDER_UNAVAILABLE", "The page took longer than 15 seconds to respond. Paste the text instead.");
    throw new AppError("PROVIDER_ERROR", "Could not fetch that page. Check the link or paste the text instead.");
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------------------------
// Extraction and week plan (pure)
// ---------------------------------------------------------------------------------------------

export interface ExtractItem {
  id: string;
  text: string;
  quote: string | null;
}
export type Extract = Record<ExtractKind, ExtractItem[]>;

export const THIN_THRESHOLD = 4;

export const EXTRACT_LABELS: Record<ExtractKind, [string, string]> = {
  claims: ["claim", "claims"],
  numbers: ["number", "numbers"],
  stories: ["story", "stories"],
  mechanisms: ["mechanism", "mechanisms"],
  mistakes: ["mistake", "mistakes"],
  lines: ["quotable line", "quotable lines"],
};

/** Re-keys item ids deterministically (C1, N1, ...), drops empty and duplicate items, maps old ids. */
export function normalizeExtract(raw: RepurposeOutput["extract"]): { extract: Extract; idMap: Map<string, string> } {
  const idMap = new Map<string, string>();
  const extract = {} as Extract;
  for (const kind of EXTRACT_KINDS) {
    const seen = new Set<string>();
    const items: ExtractItem[] = [];
    for (const item of raw[kind] ?? []) {
      const text = item.text?.trim();
      if (!text) continue;
      const key = text.toLowerCase().replace(/\s+/g, " ");
      if (seen.has(key)) continue;
      seen.add(key);
      const id = `${EXTRACT_ID_PREFIX[kind]}${items.length + 1}`;
      const original = item.id?.trim().toUpperCase();
      if (original && !idMap.has(original)) idMap.set(original, id);
      items.push({ id, text, quote: item.quote?.trim() || null });
    }
    extract[kind] = items;
  }
  return { extract, idMap };
}

export function countExtract(extract: Extract) {
  const counts = Object.fromEntries(EXTRACT_KINDS.map((kind) => [kind, extract[kind]?.length ?? 0])) as Record<ExtractKind, number>;
  const total = EXTRACT_KINDS.reduce((sum, kind) => sum + counts[kind], 0);
  return { counts, total, thin: total < THIN_THRESHOLD };
}

/** "FOUND 4 claims, 6 numbers, 2 stories, 3 mechanisms, 1 mistake, 5 quotable lines". */
export function formatFound(counts: Record<ExtractKind, number>): string {
  return EXTRACT_KINDS.map((kind) => `${counts[kind]} ${counts[kind] === 1 ? EXTRACT_LABELS[kind][0] : EXTRACT_LABELS[kind][1]}`).join(", ");
}

export interface PlannedPost {
  title: string;
  angle: string;
  role: PostRole;
  format: PostFormatKind;
  category: ContentCategory;
  hookFormulaId: number | null;
  hookName: string | null;
  hookLine: string;
  extractIds: string[];
  standAlone: string;
}

export function normalizePlan(posts: RepurposeOutput["week"], idMap: Map<string, string>): PlannedPost[] {
  return posts
    .filter((p) => p.title?.trim() && p.angle?.trim())
    .map((p) => {
      const hook = hookById(p.hookFormulaId);
      const ids = [...new Set(p.extractIds.map((id) => idMap.get(id.trim().toUpperCase())).filter((id): id is string => Boolean(id)))];
      return {
        title: p.title.trim().slice(0, 200),
        angle: p.angle.trim().slice(0, 1500),
        role: p.role,
        format: p.format,
        category: p.category as ContentCategory,
        hookFormulaId: hook ? hook.id : null,
        hookName: hook ? hook.name : null,
        hookLine: p.hookLine.trim().slice(0, 400),
        extractIds: ids,
        standAlone: p.standAlone?.trim() ?? "",
      };
    });
}

/**
 * li-repurpose ordering: the strongest claim goes first, the story midweek, the mechanism last
 * (when people who liked the earlier posts are watching for it). Other posts keep the model's order.
 */
export function orderWeek<T extends { role: string }>(posts: ReadonlyArray<T>): T[] {
  const n = posts.length;
  if (n <= 1) return [...posts];
  const pool = [...posts];
  const take = (role: string) => {
    const index = pool.findIndex((p) => p.role === role);
    return index >= 0 ? pool.splice(index, 1)[0] : undefined;
  };
  const slots: Array<T | undefined> = new Array(n).fill(undefined);
  const first = take("STRONGEST_CLAIM");
  const last = take("MECHANISM");
  const story = n >= 3 ? take("STORY") : undefined;
  if (first) slots[0] = first;
  if (last) slots[n - 1] = last;
  if (story) slots[Math.min(n - 2, Math.max(1, Math.floor(n / 2)))] = story;
  for (let i = 0; i < n; i++) if (!slots[i]) slots[i] = pool.shift();
  return slots as T[];
}

const DAY_SEQUENCES: Record<number, string[]> = {
  1: ["TUE"],
  2: ["TUE", "THU"],
  3: ["TUE", "WED", "THU"],
  4: ["TUE", "WED", "THU", "FRI"],
  5: ["MON", "TUE", "WED", "THU", "FRI"],
  6: ["MON", "TUE", "WED", "THU", "FRI", "SAT"],
};

export function daysForWeek(count: number): string[] {
  return DAY_SEQUENCES[Math.min(6, Math.max(1, count))] ?? [];
}

/** Hook formulas must vary across the week; returns a warning per repeated formula. */
export function hookWarnings(posts: ReadonlyArray<PlannedPost>): string[] {
  const seen = new Map<number, number>();
  for (const p of posts) if (p.hookFormulaId) seen.set(p.hookFormulaId, (seen.get(p.hookFormulaId) ?? 0) + 1);
  const warnings = [...seen.entries()]
    .filter(([, count]) => count > 1)
    .map(([id, count]) => `Hook formula #${id} (${hookById(id)?.name ?? "unknown"}) is used ${count} times this week; vary it so the week does not read as a content mill.`);
  if (posts.some((p) => !p.hookFormulaId)) warnings.push("One or more posts have no valid hook formula; pick one before drafting.");
  return warnings;
}

// ---------------------------------------------------------------------------------------------
// Sessions (ContentIdea rows)
// ---------------------------------------------------------------------------------------------

export interface RepurposeSource {
  type: SourceType;
  typeLabel: string;
  ref: string | null;
  title: string;
  about: string;
  words: number | null;
  chars: number | null;
  truncated: boolean;
  assetId: string | null;
  fileName: string | null;
  ownership: "OWN" | "THIRD_PARTY";
  author: string | null;
  language: ContentLanguage;
  audience: string | null;
  excerpt: string;
}

export interface CarouselOutline {
  suitable: boolean;
  reason: string;
  topic: string;
  slides: SlideCopy[];
}

export interface RepurposeSessionData {
  createdAt: string;
  source: RepurposeSource;
  extract: Extract;
  counts: Record<ExtractKind, number>;
  total: number;
  thin: boolean;
  warnings: string[];
  carousel: CarouselOutline;
  /** The analysed text (null for PDFs, which Claude read directly); used when drafting. */
  sourceText: string | null;
  meta?: Record<string, unknown>;
}

export interface RepurposeIdeaNotes {
  kind: "repurpose";
  v: 1;
  sessionId: string;
  slot: "WEEK" | "ALTERNATIVE";
  order: number;
  day: string | null;
  role: PostRole;
  format: PostFormatKind;
  hookName: string | null;
  hookLine: string;
  extractIds: string[];
  standAlone: string;
  postId: string | null;
  session?: RepurposeSessionData;
}

export function parseIdeaNotes(notes: string | null): RepurposeIdeaNotes | null {
  if (!notes) return null;
  try {
    const parsed = JSON.parse(notes) as RepurposeIdeaNotes;
    return parsed && parsed.kind === "repurpose" && parsed.v === 1 && typeof parsed.sessionId === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export interface RepurposeIdeaView {
  id: string;
  title: string;
  angle: string;
  category: string | null;
  hookFormulaId: number | null;
  hookName: string | null;
  hookLine: string;
  role: PostRole;
  format: PostFormatKind;
  day: string | null;
  order: number;
  status: IdeaStatus;
  postId: string | null;
  extractIds: string[];
  standAlone: string;
}

export interface RepurposeSessionView {
  sessionId: string;
  anchorIdeaId: string | null;
  createdAt: string;
  source: RepurposeSource;
  extract: Extract;
  counts: Record<ExtractKind, number>;
  found: string;
  total: number;
  thin: boolean;
  warnings: string[];
  carousel: CarouselOutline;
  week: RepurposeIdeaView[];
  alternatives: RepurposeIdeaView[];
}

export function sessionView(
  sessionId: string,
  session: RepurposeSessionData,
  rows: Array<{ id: string; title: string; angle: string | null; category: string | null; hookFormulaId: number | null; status: IdeaStatus; notes: RepurposeIdeaNotes }>,
): RepurposeSessionView {
  const views = rows.map((row) => ({
    id: row.id,
    title: row.title,
    angle: row.angle ?? "",
    category: row.category,
    hookFormulaId: row.hookFormulaId,
    hookName: row.notes.hookName,
    hookLine: row.notes.hookLine,
    role: row.notes.role,
    format: row.notes.format,
    day: row.notes.day,
    order: row.notes.order,
    status: row.status,
    postId: row.notes.postId,
    extractIds: row.notes.extractIds,
    standAlone: row.notes.standAlone,
    slot: row.notes.slot,
  }));
  const bySlot = (slot: "WEEK" | "ALTERNATIVE") =>
    views
      .filter((v) => v.slot === slot)
      .sort((a, b) => a.order - b.order)
      .map(({ slot: _slot, ...rest }) => rest);
  return {
    sessionId,
    anchorIdeaId: rows.find((r) => r.notes.session)?.id ?? null,
    createdAt: session.createdAt,
    source: session.source,
    extract: session.extract,
    counts: session.counts,
    found: formatFound(session.counts),
    total: session.total,
    thin: session.thin,
    warnings: session.warnings,
    carousel: session.carousel,
    week: bySlot("WEEK"),
    alternatives: bySlot("ALTERNATIVE"),
  };
}

export async function saveRepurposeSession(
  userId: string,
  input: { session: RepurposeSessionData; week: PlannedPost[]; alternatives: PlannedPost[] },
): Promise<{ sessionId: string; ideaIds: string[] }> {
  const sessionId = randomUUID();
  const days = daysForWeek(input.week.length);
  const planned = [
    ...input.week.map((post, i) => ({ post, slot: "WEEK" as const, order: i + 1, day: days[i] ?? null })),
    ...input.alternatives.map((post, i) => ({ post, slot: "ALTERNATIVE" as const, order: i + 1, day: null })),
  ];
  if (!planned.length) throw new AppError("VALIDATION", "Nothing to save: the source produced no post angles.");
  const ideaIds = await db.$transaction(async (tx) => {
    const ids: string[] = [];
    for (const [index, item] of planned.entries()) {
      const notes: RepurposeIdeaNotes = {
        kind: "repurpose",
        v: 1,
        sessionId,
        slot: item.slot,
        order: item.order,
        day: item.day,
        role: item.post.role,
        format: item.post.format,
        hookName: item.post.hookName,
        hookLine: item.post.hookLine,
        extractIds: item.post.extractIds,
        standAlone: item.post.standAlone,
        postId: null,
        ...(index === 0 ? { session: input.session } : {}),
      };
      const row = await tx.contentIdea.create({
        data: {
          userId,
          title: item.post.title,
          angle: item.post.angle,
          theme: input.session.source.title.slice(0, 120),
          category: item.post.category,
          hookFormulaId: item.post.hookFormulaId,
          source: "REPURPOSE",
          status: item.slot === "WEEK" ? "PLANNED" : "NEW",
          notes: JSON.stringify(notes),
        },
        select: { id: true },
      });
      ids.push(row.id);
    }
    await audit(
      {
        userId,
        action: "repurpose.session_saved",
        entityType: "ContentIdea",
        entityId: ids[0],
        metadata: { sessionId, sourceType: input.session.source.type, ideas: ids.length, items: input.session.total, thin: input.session.thin },
      },
      tx,
    );
    return ids;
  });
  return { sessionId, ideaIds };
}

type IdeaRow = { id: string; title: string; angle: string | null; category: string | null; hookFormulaId: number | null; status: IdeaStatus; notes: string | null; createdAt: Date };

function groupSessions(rows: IdeaRow[]): RepurposeSessionView[] {
  const groups = new Map<string, Array<IdeaRow & { parsed: RepurposeIdeaNotes }>>();
  for (const row of rows) {
    const parsed = parseIdeaNotes(row.notes);
    if (!parsed) continue;
    const list = groups.get(parsed.sessionId) ?? [];
    list.push({ ...row, parsed });
    groups.set(parsed.sessionId, list);
  }
  const sessions: RepurposeSessionView[] = [];
  for (const [sessionId, list] of groups) {
    const anchor = list.find((r) => r.parsed.session);
    if (!anchor?.parsed.session) continue;
    sessions.push(sessionView(sessionId, anchor.parsed.session, list.map((r) => ({ ...r, notes: r.parsed }))));
  }
  return sessions.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Recent sessions, newest first (the analysed text itself is not sent to the page). */
export async function listRepurposeSessions(userId: string, limit = 10): Promise<RepurposeSessionView[]> {
  const rows = await db.contentIdea.findMany({
    where: { userId, source: "REPURPOSE", deletedAt: null },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, title: true, angle: true, category: true, hookFormulaId: true, status: true, notes: true, createdAt: true },
  });
  return groupSessions(rows).slice(0, limit);
}

/** One planned idea plus its session (loaded from the session's anchor row). */
export async function getRepurposeIdea(userId: string, ideaId: string) {
  const idea = await db.contentIdea.findFirst({ where: { id: ideaId, userId, source: "REPURPOSE", deletedAt: null } });
  const notes = parseIdeaNotes(idea?.notes ?? null);
  if (!idea || !notes) throw notFound("Repurposed idea");
  let session = notes.session ?? null;
  if (!session) {
    const siblings = await db.contentIdea.findMany({
      where: { userId, source: "REPURPOSE", notes: { contains: notes.sessionId } },
      select: { notes: true },
    });
    session = siblings.map((s) => parseIdeaNotes(s.notes)).find((n) => n?.sessionId === notes.sessionId && n.session)?.session ?? null;
  }
  if (!session) throw new AppError("NOT_FOUND", "The analysis for this idea is no longer available. Analyse the source again.");
  return { idea, notes, session };
}

export async function markIdeaDrafted(userId: string, ideaId: string, postId: string) {
  const { idea, notes } = await getRepurposeIdea(userId, ideaId);
  await db.contentIdea.update({
    where: { id: idea.id },
    data: { status: "DRAFTED", notes: JSON.stringify({ ...notes, postId }) },
  });
}

export async function deleteRepurposeSession(userId: string, sessionId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) throw new AppError("VALIDATION", "Invalid session.");
  const result = await db.contentIdea.updateMany({
    where: { userId, source: "REPURPOSE", deletedAt: null, notes: { contains: sessionId } },
    data: { deletedAt: new Date() },
  });
  if (!result.count) throw notFound("Session");
  await audit({ userId, action: "repurpose.session_deleted", entityType: "ContentIdea", metadata: { sessionId, ideas: result.count } });
  return { deleted: result.count };
}

/** A PDF the owner uploaded through /api/assets, read for Claude as a document attachment. */
export async function loadPdfSource(userId: string, assetId: string) {
  const asset = await db.postAsset.findFirst({ where: { id: assetId, userId, kind: "DOCUMENT", deletedAt: null } });
  if (!asset || asset.mimeType !== "application/pdf") throw new AppError("VALIDATION", "PDF not found. Upload it again.");
  if (asset.sizeBytes > MAX_PDF_BYTES) throw new AppError("VALIDATION", "PDFs up to 24 MB can be analysed. Split the document or paste the relevant part.");
  const data = await readAssetData(asset);
  if (data.byteLength > MAX_PDF_BYTES) throw new AppError("VALIDATION", "PDFs up to 24 MB can be analysed.");
  return { assetId: asset.id, fileName: asset.fileName, sizeBytes: data.byteLength, base64: data.toString("base64") };
}

/** The carousel outline of a session, formatted as a Carousel Studio prefill. */
export async function getCarouselPrefill(userId: string, ideaId: string) {
  const { session } = await getRepurposeIdea(userId, ideaId);
  const outline = session.carousel;
  if (!outline.suitable || !outline.slides.length) return null;
  const facts = [...session.extract.numbers, ...session.extract.mechanisms, ...session.extract.claims].slice(0, 12);
  const sourceLine =
    session.source.ownership === "THIRD_PARTY"
      ? `Source: "${session.source.title}" by ${session.source.author ?? "a third party"}${session.source.ref ? ` (${session.source.ref})` : ""}. Credit it; its results are not the owner's.`
      : `Source: the owner's own ${session.source.typeLabel.toLowerCase()} "${session.source.title}".`;
  const material = [
    sourceLine,
    "Outline from the Repurposer:",
    ...normalizeSlides(outline.slides).map((s, i) => `${i + 1}. [${s.kind}] ${s.headline}${s.body ? ` | ${s.body.replace(/\n/g, " / ")}` : ""}`),
    facts.length ? "Facts from the source (use only these; keep numbers exact):" : "",
    ...facts.map((f) => `- ${f.text}${f.quote ? ` ("${f.quote}")` : ""}`),
  ]
    .filter(Boolean)
    .join("\n");
  return {
    topic: outline.topic || session.source.title,
    language: session.source.language,
    audience: session.source.audience,
    slideTarget: Math.min(12, Math.max(8, outline.slides.length)),
    sourceMaterial: material.slice(0, 20_000),
  };
}
