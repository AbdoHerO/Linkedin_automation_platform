/**
 * Pure, dependency-free helpers shared by the engagement client components (live preview, "parse
 * into rows") and the Server Actions (authoritative parsing). No React, no server-only imports.
 *
 * Paste formats (documented in the UI):
 * - Comments under your post (li-reply): blocks separated by blank lines (or `---` lines); the
 *   first line of a block is "Name — Role", the rest is the comment.
 * - Batch of posts to comment on (li-comment batch mode): posts separated by `---` lines; optional
 *   header lines "Author: Name — Role" and "URL: https://www.linkedin.com/…".
 * - Conversations (li-inbox): conversations separated by lines starting with `===` (optionally
 *   "=== Name — Role"); messages as "Name: text" lines, optionally prefixed "[2026-11-17 09:12]".
 */

export const INVITE_NOTE_LIMIT = 200;

/** Deterministic UTC timestamp for server + client rendering (no locale/timezone hydration drift). */
export function formatUtc(iso: string | null | undefined, withTime = true): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const s = d.toISOString();
  return withTime ? `${s.slice(0, 10)} ${s.slice(11, 16)} UTC` : s.slice(0, 10);
}

/** Text direction for content in a given language (Arabic and Darija are right-to-left). */
export function textDir(language: string | null | undefined): "rtl" | "ltr" {
  return language === "AR" || language === "DARIJA" ? "rtl" : "ltr";
}
export const MAX_COMMENTS_PER_BATCH = 60;
export const MAX_POSTS_PER_COMMENT_BATCH = 10;
export const MAX_CONVERSATIONS_PER_IMPORT = 40;

export const COMMENT_TYPE_INFO = {
  ADD_DATUM: { n: 1, label: "Add a datum", hint: "Support a claim with a number" },
  ADD_MISSING_CASE: { n: 2, label: "Add the missing case", hint: "Right but incomplete" },
  RESPECTFUL_DISAGREE: { n: 3, label: "Respectful disagree", hint: "Agreement first, then the fork" },
  EXTEND_ONE_LINE: { n: 4, label: "Extend one line", hint: "Quote the good line, build on it" },
  ASK_REAL_QUESTION: { n: 5, label: "Ask the real question", hint: "One specific question" },
  RECEIPT: { n: 6, label: "The receipt", hint: "You did the thing, two sentences" },
  CORRECTION: { n: 7, label: "The correction", hint: "Right, brief, kind, sure" },
  REFRAME: { n: 8, label: "The reframe", hint: "Right facts, wrong frame" },
  ONE_LINER: { n: 9, label: "The one-liner", hint: "Under 12 words, funny or true" },
} as const;

export type CommentTypeKey = keyof typeof COMMENT_TYPE_INFO;

export function commentTypeLabel(type: string | null | undefined): string {
  const info = type ? COMMENT_TYPE_INFO[type as CommentTypeKey] : undefined;
  return info ? `${info.n} · ${info.label}` : "Comment";
}

export const REPLY_BUCKET_ORDER = ["LEAD", "SUBSTANCE", "PEER", "SUPPORT", "NOISE"] as const;
export const INBOX_BUCKET_ORDER = ["LEAD", "RECRUITER", "PEER", "ASK", "SPAM"] as const;

/** Purposes offered in the form. "sales" is still accepted by the server for older drafts, but not offered: this is a career assistant. */
export const DM_PURPOSES = [
  { value: "networking", label: "Networking" },
  { value: "job", label: "Job" },
  { value: "referral", label: "Referral" },
  { value: "other", label: "Other" },
] as const;

/** "Sarah Chen — VP Sales at Acme" → { name, role }. Also accepts " – ", " - ", " | ", " · " and "Name (Role)". */
export function splitNameRole(header: string): { name: string; role: string | null } {
  const cleaned = header
    .replace(/\s*[•·]\s*(?:1st|2nd|3rd\+?)\b/gi, "")
    .replace(/\s*\((?:he|she|they)\/\w+\)/gi, "")
    .trim();
  const parts = cleaned.split(/\s+[—–]\s+|\s+-\s+|\s*\|\s*|\s+[·•]\s+/);
  let name = parts[0] ?? "";
  let role: string | null = parts.length > 1 ? parts.slice(1).join(" — ").trim() : null;
  if (!role) {
    const paren = cleaned.match(/^(.+?)\s*\((.+)\)\s*$/);
    if (paren) {
      name = paren[1];
      role = paren[2].trim();
    }
  }
  name = name.replace(/^@+/, "").replace(/[:\s]+$/, "").trim();
  return { name: name.slice(0, 120), role: role ? role.slice(0, 200) : null };
}

const DELIMITER_LINE = /^\s*-{3,}\s*$/m;
const DELIMITER_SPLIT = /^\s*-{3,}\s*$/gm;

export interface PastedComment {
  name: string;
  role: string | null;
  text: string;
}

/** li-reply paste format. Returns the parsed comments plus human-readable warnings for skipped blocks. */
export function parsePastedComments(raw: string): { comments: PastedComment[]; warnings: string[] } {
  const text = raw.replace(/\r\n?/g, "\n").trim();
  const warnings: string[] = [];
  if (!text) return { comments: [], warnings };
  const blocks = DELIMITER_LINE.test(text) ? text.split(DELIMITER_SPLIT) : text.split(/\n[ \t]*\n+/);
  const comments: PastedComment[] = [];
  blocks.forEach((block, i) => {
    const lines = block.split("\n").map((l) => l.trim());
    const first = lines.findIndex(Boolean);
    if (first === -1) return;
    const header = lines[first];
    // Keep paragraph breaks inside a comment (possible with `---` separators).
    const body = lines
      .slice(first + 1)
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (!body) {
      warnings.push(`Block ${i + 1} skipped: the first line must be "Name — Role" and the comment must follow on the next line.`);
      return;
    }
    if (header.length > 160) {
      warnings.push(`Block ${i + 1} skipped: the first line is too long to be "Name — Role".`);
      return;
    }
    const { name, role } = splitNameRole(header);
    if (!name) {
      warnings.push(`Block ${i + 1} skipped: no commenter name.`);
      return;
    }
    comments.push({ name, role, text: body.slice(0, 3000) });
  });
  return { comments, warnings };
}

export interface PastedPost {
  postText: string;
  authorName: string | null;
  authorRole: string | null;
  postUrl: string | null;
}

/** li-comment batch mode paste format. */
export function parseBatchPosts(raw: string): { posts: PastedPost[]; warnings: string[] } {
  const text = raw.replace(/\r\n?/g, "\n").trim();
  const warnings: string[] = [];
  if (!text) return { posts: [], warnings };
  const blocks = text.split(DELIMITER_SPLIT);
  const posts: PastedPost[] = [];
  blocks.forEach((block, i) => {
    const lines = block.split("\n");
    let authorName: string | null = null;
    let authorRole: string | null = null;
    let postUrl: string | null = null;
    let start = 0;
    for (; start < lines.length; start++) {
      const line = lines[start].trim();
      if (!line) continue;
      const author = line.match(/^(?:author|by)\s*:\s*(.+)$/i);
      const url = line.match(/^(?:url|link)\s*:\s*(\S+)\s*$/i) ?? line.match(/^(https?:\/\/\S+)$/i);
      if (author) {
        const parsed = splitNameRole(author[1]);
        authorName = parsed.name || null;
        authorRole = parsed.role;
      } else if (url && !postUrl) {
        postUrl = url[1];
      } else {
        break;
      }
    }
    const postText = lines.slice(start).join("\n").trim();
    if (!postText) {
      if (authorName || postUrl) warnings.push(`Post ${i + 1} skipped: paste the post text under its Author/URL lines.`);
      return;
    }
    if (postText.length < 20) {
      warnings.push(`Post ${i + 1} skipped: the text is too short to comment on.`);
      return;
    }
    posts.push({ postText: postText.slice(0, 6000), authorName, authorRole, postUrl });
  });
  return { posts, warnings };
}

export interface ParsedMessage {
  speaker: string;
  text: string;
  /** Raw timestamp as written, e.g. "2026-11-17 09:12". */
  at: string | null;
}

export interface ParsedConversation {
  participantName: string;
  participantRole: string | null;
  rawText: string;
  messages: ParsedMessage[];
}

const OWN_SPEAKERS = new Set(["me", "you", "i", "moi", "owner", "myself"]);

export function isOwnSpeaker(speaker: string, ownerName?: string | null): boolean {
  const s = speaker.trim().toLowerCase();
  if (OWN_SPEAKERS.has(s)) return true;
  return Boolean(ownerName && s === ownerName.trim().toLowerCase());
}

const MESSAGE_LINE = /^\s*(?:\[([^\]]{4,40})\]\s*)?([^:\n[\]]{1,80}?)\s*:\s+(.+)$/;

/** li-inbox paste format: one or many conversations. */
export function parseConversations(raw: string, ownerName?: string | null): { conversations: ParsedConversation[]; warnings: string[] } {
  const text = raw.replace(/\r\n?/g, "\n").trim();
  const warnings: string[] = [];
  if (!text) return { conversations: [], warnings };

  const chunks: Array<{ header: string | null; body: string }> = [];
  if (/^\s*={3,}/m.test(text)) {
    let current: { header: string | null; body: string[] } | null = null;
    for (const line of text.split("\n")) {
      const m = line.match(/^\s*={3,}\s*(.*)$/);
      if (m) {
        if (current) chunks.push({ header: current.header, body: current.body.join("\n") });
        const header = m[1].replace(/={3,}\s*$/, "").replace(/^conversation(?:\s+with)?\s*:?\s*/i, "").trim();
        current = { header: header || null, body: [] };
      } else {
        if (!current) current = { header: null, body: [] };
        current.body.push(line);
      }
    }
    if (current) chunks.push({ header: current.header, body: current.body.join("\n") });
  } else {
    chunks.push({ header: null, body: text });
  }

  const conversations: ParsedConversation[] = [];
  chunks.forEach((chunk, i) => {
    const body = chunk.body.trim();
    if (!body) {
      if (chunk.header) warnings.push(`Conversation ${i + 1} (${chunk.header}) skipped: no messages under the header.`);
      return;
    }
    const messages: ParsedMessage[] = [];
    for (const line of body.split("\n")) {
      if (!line.trim()) continue;
      const m = line.match(MESSAGE_LINE);
      if (m && !/^https?$/i.test(m[2].trim())) {
        messages.push({ at: m[1]?.trim() ?? null, speaker: m[2].trim(), text: m[3].trim() });
      } else if (messages.length) {
        messages[messages.length - 1].text += `\n${line.trim()}`;
      } else {
        messages.push({ at: null, speaker: "Unknown", text: line.trim() });
      }
    }
    const fromHeader = chunk.header ? splitNameRole(chunk.header) : null;
    const otherSpeaker = messages.find((msg) => !isOwnSpeaker(msg.speaker, ownerName) && msg.speaker !== "Unknown")?.speaker;
    const participantName = (fromHeader?.name || otherSpeaker || "Unknown sender").slice(0, 120);
    if (!fromHeader?.name && !otherSpeaker) {
      warnings.push(`Conversation ${i + 1}: no sender name found. Start lines with "Name: message" or add "=== Name — Role" above it.`);
    }
    conversations.push({ participantName, participantRole: fromHeader?.role ?? null, rawText: body.slice(0, 8000), messages });
  });
  return { conversations, warnings };
}

/** Build conversation text from the per-message form. */
export function conversationFromMessages(
  participantName: string,
  messages: Array<{ fromMe: boolean; text: string; at?: string | null }>,
): string {
  return messages
    .filter((m) => m.text.trim())
    .map((m) => `${m.at?.trim() ? `[${m.at.trim()}] ` : ""}${m.fromMe ? "Me" : participantName.trim() || "Them"}: ${m.text.trim()}`)
    .join("\n");
}

const GENERIC_REASON_PATTERNS = [
  /\bfits? (?:my|our) (?:icp|ideal customer|target)/i,
  /\b(?:expand|grow|build) (?:my|our) (?:professional )?network\b/i,
  /^(?:i )?(?:would|'d) (?:like|love) to connect\b/i,
  /\b(?:same|similar) (?:industry|field|space)\b/i,
  /\bpotential (?:client|customer|lead|partner)\b/i,
  /\bgood fit\b/i,
  /\bconnect with (?:you|like-minded|professionals)\b/i,
  /^(?:networking|sales|prospecting|outreach|n\/a|none|-)$/i,
];

/**
 * li-dm: "the actual reason to reach out now … Not 'they fit my ICP'". Returns a warning when the
 * reason is missing or generic; null when it looks specific. Never used to invent a reason.
 */
export function reasonWarning(reason: string | null | undefined): string | null {
  const value = (reason ?? "").trim();
  if (!value) {
    return "There is no specific reason to message this person today. A message with no reason is what everyone else sends. Add a post they wrote, something their company shipped, a talk they gave, or a mutual connection you really have.";
  }
  if (value.length < 15 || GENERIC_REASON_PATTERNS.some((re) => re.test(value))) {
    return "This reason is generic (it would fit anyone). Name the specific thing: a post they wrote, something their company shipped, a talk they gave, or a real mutual connection.";
  }
  return null;
}

/** Character count shown next to invite notes, e.g. "187/200". */
export function inviteNoteCount(text: string): string {
  return `${text.length}/${INVITE_NOTE_LIMIT}`;
}

const NOISE_REASON_FALLBACK = "Skipped: replying gives a pitch or spam reach.";

export function noiseReason(reason: string | null | undefined): string {
  return reason?.trim() ? reason.trim() : NOISE_REASON_FALLBACK;
}

/**
 * "Worth a like?" for one comment suggestion. Advice only: LinkedIn gives personal apps no way to
 * like a post, so the owner decides and clicks Like on LinkedIn. Follow-ups already say when a like
 * is enough, so they get no hint here.
 */
export interface LikeHint {
  kind: "LIKE_ONLY" | "COMMENT";
  title: string;
  detail: string;
}

export const LIKE_ONLY_AFTER_COMMENTS_THIS_WEEK = 2;

export function likeHint(draft: {
  isFollowUp: boolean;
  skipSuggestion: string | null;
  alreadyThisWeek: number;
  authorName: string | null;
}): LikeHint | null {
  if (draft.isFollowUp) return null;
  if (draft.skipSuggestion?.trim()) {
    return { kind: "LIKE_ONLY", title: "A like is enough here", detail: draft.skipSuggestion.trim() };
  }
  if (draft.alreadyThisWeek >= LIKE_ONLY_AFTER_COMMENTS_THIS_WEEK) {
    const who = draft.authorName?.trim() || "this author";
    return {
      kind: "LIKE_ONLY",
      title: "A like may be enough this time",
      detail: `You already have ${draft.alreadyThisWeek} comments on ${who}'s posts this week. A like keeps you visible without overdoing it.`,
    };
  }
  return {
    kind: "COMMENT",
    title: "Worth a comment",
    detail: "A specific comment does more for you than a like alone. Like the post too if you mean it.",
  };
}
